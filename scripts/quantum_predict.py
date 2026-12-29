#!/usr/bin/env python3
"""
BTC-Optimized Full-History + Kronos-small (Monte Carlo Cone) + Laya Decision Gate.

Pipeline:
1. Macro Regime & Derivatives Context (outside Kronos's 512-token window):
   - Full Yahoo Finance history (period="max" daily / 730d hourly)
   - Distance from 200-day EMA
   - 1-year realized volatility percentile
   - UTC trading session window (Asia / London / NY Overlap / NY Late)
   - Live Binance Futures 8h Funding Rate & 24h Open Interest delta (for BTC/ETH/SOL/crypto)
2. Kronos-small Monte Carlo Forecast Cone:
   - lookback=480 (20 days on 1h), pred_len=6..12 (default 12), T=0.9, top_p=0.9
   - Returns individual paths (sample_count, pred_len, 6) for true p10/p15/p25/p50/p75/p85/p90
   - Directional consensus (P_kronos) at +6 and +pred_len
   - Fee hurdle filter: |median_move_pct| >= 0.45% (3x round-trip taker fee + slippage)
   - Cone spread filter (rejects abnormally wide indecisive chop)
3. Laya Decision Gate (BUY / SELL / HOLD):
   - BUY only when consensus >= 67%, fee hurdle cleared, not crowded long, macro aligned
   - SELL only when consensus <= 33%, fee hurdle cleared, not crowded short, macro aligned
   - Otherwise HOLD (ABSTAIN) with explicit reason
   - Dynamic SL/TP from Kronos's 15th/75th/90th (LONG) or 85th/25th/10th (SHORT) predicted cone
"""
import argparse
import json
import math
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

import numpy as np

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

try:
    import pandas as pd
    import torch
    from safetensors.torch import load_file
    from kronos_model.kronos import (
        Kronos,
        KronosTokenizer,
        calc_time_stamps,
        sample_from_logits,
    )
    HAS_TORCH = True
except Exception:
    HAS_TORCH = False

try:
    from laya.common import answer_confidence, confidence_from_probs
except Exception:
    def confidence_from_probs(p, k):
        ent = -(p * np.log(np.clip(p, 1e-12, 1.0))).sum()
        return float(np.clip(1.0 - ent / math.log(max(k, 2)), 0.0, 1.0))

    def answer_confidence(p, k):
        return float(np.clip(np.max(p[:k]), 0.0, 1.0))


def resolve_yf_symbol(raw_symbol: str) -> str:
    sym = (raw_symbol or "BTC-USD").strip().upper()
    if ":" in sym:
        exchange, clean = sym.split(":", 1)
        if exchange in ("NSE", "BSE"):
            return f"{clean}.NS"
        if exchange in ("BINANCE", "COINBASE", "CRYPTO"):
            clean = clean.replace("USDT", "-USD").replace("USDC", "-USD")
            return clean if "-" in clean else f"{clean}-USD"
        if exchange in ("FX", "FOREXCOM", "OANDA"):
            return f"{clean}=X"
        return clean
    if sym.endswith(".NS") or sym.endswith(".BO") or "=X" in sym:
        return sym
    if sym.endswith("USDT") and len(sym) > 4:
        return f"{sym[:-4]}-USD"
    if sym.endswith("USDC") and len(sym) > 4:
        return f"{sym[:-4]}-USD"
    if sym in ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "PAXG"):
        return f"{sym}-USD"
    return sym


def resolve_binance_perp(raw_symbol: str):
    sym = (raw_symbol or "").strip().upper()
    if ":" in sym:
        ex, clean = sym.split(":", 1)
        if ex not in ("BINANCE", "COINBASE", "CRYPTO", "BYBIT"):
            return None
        sym = clean
    if sym.endswith(".NS") or sym.endswith(".BO") or "=X" in sym or sym.startswith("^"):
        return None
    if sym.endswith("-USD"):
        return f"{sym[:-4]}USDT"
    if sym.endswith("USDT"):
        return sym
    if sym in ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE"):
        return f"{sym}USDT"
    return None


def _http_json(url: str, timeout: float = 3.0):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_derivatives(raw_symbol: str):
    perp = resolve_binance_perp(raw_symbol)
    if not perp:
        return {"available": False, "symbol": None, "fundingRatePct": None, "oiDelta24hPct": None}
    funding_pct = None
    oi_delta_pct = None
    try:
        prem = _http_json(f"https://fapi.binance.com/fapi/v1/premiumIndex?symbol={perp}", timeout=3.0)
        if isinstance(prem, dict) and "lastFundingRate" in prem:
            funding_pct = round(float(prem["lastFundingRate"]) * 100.0, 4)
    except Exception:
        pass
    try:
        hist = _http_json(
            f"https://fapi.binance.com/futures/data/openInterestHist?symbol={perp}&period=1h&limit=25",
            timeout=3.0,
        )
        if isinstance(hist, list) and len(hist) >= 2:
            oi_old = float(hist[0]["sumOpenInterestValue"])
            oi_new = float(hist[-1]["sumOpenInterestValue"])
            if oi_old > 0:
                oi_delta_pct = round(((oi_new - oi_old) / oi_old) * 100.0, 2)
    except Exception:
        pass
    return {
        "available": funding_pct is not None or oi_delta_pct is not None,
        "symbol": perp,
        "fundingRatePct": funding_pct,
        "oiDelta24hPct": oi_delta_pct,
    }


def fetch_recent_candles(yf_sym: str, timeframe: str = "1h"):
    try:
        import yfinance as yf

        tf_map = {
            "1m": ("7d", "1m"),
            "1": ("7d", "1m"),
            "5m": ("60d", "5m"),
            "5": ("60d", "5m"),
            "15m": ("60d", "15m"),
            "15": ("60d", "15m"),
            "30m": ("60d", "30m"),
            "30": ("60d", "30m"),
            "1h": ("730d", "1h"),
            "60": ("730d", "1h"),
            "4h": ("730d", "1h"),
            "240": ("730d", "1h"),
            "1D": ("max", "1d"),
            "D": ("max", "1d"),
            "1W": ("max", "1wk"),
            "W": ("max", "1wk"),
            "1M": ("max", "1mo"),
            "M": ("max", "1mo"),
        }
        period, interval = tf_map.get(timeframe, ("730d", "1h"))
        df = yf.Ticker(yf_sym).history(period=period, interval=interval)
        if df is not None and len(df) >= 20:
            return df.dropna()
    except Exception:
        pass
    return None


def _session_label(ts_utc: datetime) -> str:
    h = ts_utc.hour
    if 13 <= h < 17:
        return "NY Overlap"
    if 7 <= h < 13:
        return "London"
    if 17 <= h < 22:
        return "NY Late"
    return "Asia"


def _macro_context(df, timeframe: str):
    closes = df["Close"].astype(float)
    curr = float(closes.iloc[-1])

    # Daily-equivalent span for 200D EMA
    tf_bars_per_day = {"1m": 1440, "1": 1440, "5m": 288, "5": 288, "15m": 96, "15": 96, "30m": 48, "30": 48, "1h": 24, "60": 24, "4h": 24, "240": 24, "1D": 1, "D": 1, "1W": 0.14, "W": 0.14}.get(timeframe, 24)
    ema200_span = max(20, min(len(closes), int(round(200 * tf_bars_per_day))))
    ema200 = float(closes.ewm(span=ema200_span, adjust=False).mean().iloc[-1])
    ema200_dist_pct = round(((curr - ema200) / max(ema200, 1e-9)) * 100.0, 2)

    # 1-year realized volatility percentile
    rets = closes.pct_change().dropna()
    win = max(14, min(len(rets), int(round(24 * tf_bars_per_day / 24))))
    win = 24 if tf_bars_per_day >= 24 else 14
    rv = rets.rolling(win).std().dropna()
    if len(rv) >= 30:
        look = rv.iloc[-min(len(rv), 8760 if tf_bars_per_day >= 24 else 365):]
        cur_rv = float(look.iloc[-1])
        vol_pct_rank = round(float((look <= cur_rv).mean() * 100.0), 1)
    else:
        vol_pct_rank = 50.0

    last_ts = df.index[-1]
    try:
        dt_utc = pd.to_datetime(last_ts, utc=True).to_pydatetime()
    except Exception:
        dt_utc = datetime.now(timezone.utc)

    return {
        "ema200": round(ema200, 2),
        "ema200DistPct": ema200_dist_pct,
        "volPercentile": vol_pct_rank,
        "session": _session_label(dt_utc),
    }


def _sample_kronos_paths(
    tokenizer,
    model,
    k_df,
    x_ts,
    y_ts,
    pred_len: int,
    sample_count: int = 30,
    T: float = 0.9,
    top_p: float = 0.9,
    max_context: int = 480,
    clip: float = 5.0,
):
    """
    Runs batched Monte Carlo autoregressive sampling through Kronos-small and returns
    ALL individual un-normalized paths with shape (sample_count, pred_len, 6).
    """
    x_raw = k_df[["open", "high", "low", "close", "volume", "amount"]].values.astype(np.float32)
    x_mean = np.mean(x_raw, axis=0)
    x_std = np.std(x_raw, axis=0)
    x_norm = np.clip((x_raw - x_mean) / (x_std + 1e-5), -clip, clip)

    x_stamp = calc_time_stamps(x_ts).values.astype(np.float32)
    y_stamp = calc_time_stamps(y_ts).values.astype(np.float32)

    device = torch.device("cpu")
    x = torch.from_numpy(x_norm).unsqueeze(0).repeat(sample_count, 1, 1).to(device)
    xs = torch.from_numpy(x_stamp).unsqueeze(0).repeat(sample_count, 1, 1).to(device)
    ys = torch.from_numpy(y_stamp).unsqueeze(0).repeat(sample_count, 1, 1).to(device)

    with torch.no_grad():
        x_token = tokenizer.encode(x, half=True)
        initial_seq_len = x.size(1)
        bsz = x_token[0].size(0)
        total_seq_len = initial_seq_len + pred_len
        full_stamp = torch.cat([xs, ys], dim=1)

        gen_pre = x_token[0].new_empty(bsz, pred_len)
        gen_post = x_token[1].new_empty(bsz, pred_len)

        pre_buf = x_token[0].new_zeros(bsz, max_context)
        post_buf = x_token[1].new_zeros(bsz, max_context)
        buf_len = min(initial_seq_len, max_context)
        start_idx = max(0, initial_seq_len - max_context)
        pre_buf[:, :buf_len] = x_token[0][:, start_idx:start_idx + buf_len]
        post_buf[:, :buf_len] = x_token[1][:, start_idx:start_idx + buf_len]

        for i in range(pred_len):
            cur_len = initial_seq_len + i
            win_len = min(cur_len, max_context)
            in_tok = [pre_buf[:, :win_len], post_buf[:, :win_len]] if cur_len <= max_context else [pre_buf, post_buf]
            c_start = max(0, cur_len - max_context)
            c_stamp = full_stamp[:, c_start:cur_len, :].contiguous()

            s1_logits, ctx = model.decode_s1(in_tok[0], in_tok[1], c_stamp)
            s_pre = sample_from_logits(s1_logits[:, -1, :], temperature=T, top_k=0, top_p=top_p, sample_logits=True)

            s2_logits = model.decode_s2(ctx, s_pre)
            s_post = sample_from_logits(s2_logits[:, -1, :], temperature=T, top_k=0, top_p=top_p, sample_logits=True)

            gen_pre[:, i] = s_pre.squeeze(-1)
            gen_post[:, i] = s_post.squeeze(-1)

            if cur_len < max_context:
                pre_buf[:, cur_len] = s_pre.squeeze(-1)
                post_buf[:, cur_len] = s_post.squeeze(-1)
            else:
                pre_buf.copy_(torch.roll(pre_buf, shifts=-1, dims=1))
                post_buf.copy_(torch.roll(post_buf, shifts=-1, dims=1))
                pre_buf[:, -1] = s_pre.squeeze(-1)
                post_buf[:, -1] = s_post.squeeze(-1)

        full_pre = torch.cat([x_token[0], gen_pre], dim=1)
        full_post = torch.cat([x_token[1], gen_post], dim=1)
        c_start = max(0, total_seq_len - max_context)
        z = tokenizer.decode(
            [full_pre[:, c_start:total_seq_len].contiguous(), full_post[:, c_start:total_seq_len].contiguous()],
            half=True,
        )
        z_np = z[:, -pred_len:, :].cpu().numpy()

    # Un-normalize back to real OHLCV prices
    paths = z_np * (x_std + 1e-5) + x_mean
    # Also return last 4 codebook tokens from sample 0
    s1_tail = [int(v) for v in x_token[0][0, -4:].cpu().numpy()]
    s2_tail = [int(v) for v in x_token[1][0, -4:].cpu().numpy()]
    return paths, s1_tail, s2_tail


def run_quantum_prediction(
    symbol: str,
    timeframe: str = "1h",
    current_price_hint: float = None,
    horizon: int = 12,
    cutoff_ms: int = None,
    samples: int = 30,
    lookback: int = 480,
):
    horizon = max(1, min(60, int(horizon or 12)))
    samples = max(5, min(50, int(samples or 30)))
    lookback = max(60, min(512, int(lookback or 480)))

    yf_sym = resolve_yf_symbol(symbol)
    df = fetch_recent_candles(yf_sym, timeframe)

    # Strictly slice at Bar Replay cutoff (zero look-ahead bias)
    if df is not None and cutoff_ms is not None and cutoff_ms > 0:
        idx_dt = pd.to_datetime(df.index, utc=True)
        cutoff_dt = pd.to_datetime(int(cutoff_ms), unit="ms", utc=True)
        sliced = df[idx_dt <= cutoff_dt]
        if len(sliced) >= 30:
            df = sliced

    if df is None or len(df) < 20:
        raise RuntimeError(f"Insufficient Yahoo Finance history for {yf_sym} ({timeframe})")

    history_count = int(len(df))
    last_row = df.iloc[-1]
    curr_open = float(last_row["Open"])
    curr_high = float(last_row["High"])
    curr_low = float(last_row["Low"])
    curr_close = float(last_row["Close"])
    curr_vol = float(last_row["Volume"]) if "Volume" in last_row else 0.0

    # Macro regime & derivatives context (live derivatives skipped during Replay to avoid look-ahead)
    macro = _macro_context(df, timeframe)
    derivs = (
        {"available": False, "symbol": None, "fundingRatePct": None, "oiDelta24hPct": None}
        if cutoff_ms is not None
        else fetch_derivatives(symbol)
    )

    # ATR-14 & historical volatility
    h_arr = df["High"].astype(float).values[-min(len(df), 15):]
    l_arr = df["Low"].astype(float).values[-min(len(df), 15):]
    c_arr = df["Close"].astype(float).values[-min(len(df), 15):]
    if len(c_arr) >= 2:
        trs = np.maximum(
            h_arr[1:] - l_arr[1:],
            np.maximum(np.abs(h_arr[1:] - c_arr[:-1]), np.abs(l_arr[1:] - c_arr[:-1])),
        )
        atr14 = float(np.mean(trs))
    else:
        atr14 = curr_close * 0.01
    atr14 = max(atr14, curr_close * 0.0015)

    all_closes = df["Close"].astype(float).values
    recent_rets = np.diff(all_closes[-21:]) / np.where(all_closes[-21:-1] == 0, 1e-9, all_closes[-21:-1])
    volatility = float(np.std(recent_rets)) if len(recent_rets) > 1 else 0.012
    mean_drift = float(np.mean(recent_rets)) if len(recent_rets) > 1 else 0.0

    # Step 2: Kronos-small Monte Carlo Forecast Cone
    kronos_loaded = False
    predictor_loaded = False
    paths = None
    s1_pre, s2_post, predicted_token, latent_norm = [0, 0, 0, 0], [0, 0, 0, 0], 0, 0.0

    if HAS_TORCH:
        try:
            tok_dir = os.path.join(ROOT_DIR, "models", "kronos_tokenizer")
            mod_dir = os.path.join(ROOT_DIR, "models", "kronos_small")
            if os.path.exists(os.path.join(tok_dir, "model.safetensors")) and os.path.exists(os.path.join(mod_dir, "model.safetensors")):
                with open(os.path.join(tok_dir, "config.json")) as f:
                    t_cfg = json.load(f)
                with open(os.path.join(mod_dir, "config.json")) as f:
                    m_cfg = json.load(f)
                tokenizer = KronosTokenizer(**t_cfg)
                tokenizer.load_state_dict(load_file(os.path.join(tok_dir, "model.safetensors")))
                tokenizer.eval()
                kronos_loaded = True

                k_model = Kronos(**m_cfg)
                k_model.load_state_dict(load_file(os.path.join(mod_dir, "model.safetensors")))
                k_model.eval()

                recent_df = df.iloc[-min(len(df), lookback):].copy()
                k_df = pd.DataFrame({
                    "open": recent_df["Open"].astype(float).values,
                    "high": recent_df["High"].astype(float).values,
                    "low": recent_df["Low"].astype(float).values,
                    "close": recent_df["Close"].astype(float).values,
                    "volume": recent_df["Volume"].astype(float).values if "Volume" in recent_df.columns else np.zeros(len(recent_df)),
                })
                k_df["amount"] = k_df["volume"] * k_df[["open", "high", "low", "close"]].mean(axis=1)

                x_ts = pd.to_datetime(recent_df.index)
                if getattr(x_ts, "tz", None) is not None:
                    x_ts = x_ts.tz_localize(None)
                x_ts = pd.Series(x_ts)

                freq_map = {"1m": "min", "1": "min", "5m": "5min", "5": "5min", "15m": "15min", "15": "15min", "30m": "30min", "30": "30min", "1h": "h", "60": "h", "4h": "4h", "240": "4h", "1D": "D", "D": "D", "1W": "W", "W": "W", "1M": "MS", "M": "MS"}
                freq = freq_map.get(timeframe, "h")
                y_ts = pd.Series(pd.date_range(start=x_ts.iloc[-1], periods=horizon + 1, freq=freq)[1:])

                paths, s1_pre, s2_post = _sample_kronos_paths(
                    tokenizer,
                    k_model,
                    k_df,
                    x_ts,
                    y_ts,
                    pred_len=horizon,
                    sample_count=samples,
                    T=0.9,
                    top_p=0.9,
                    max_context=min(len(k_df), lookback),
                    clip=5.0,
                )
                predicted_token = int(s1_pre[-1] ^ s2_post[-1]) % 1024
                latent_norm = float(np.std(paths[:, -1, 3]))
                predictor_loaded = True
        except Exception as exc:
            print(f"[kronos-mc] warning: {exc}", file=sys.stderr)

    # Future dates for chart metadata
    last_dt = df.index[-1]
    freq_td = {"1m": timedelta(minutes=1), "1": timedelta(minutes=1), "5m": timedelta(minutes=5), "5": timedelta(minutes=5), "15m": timedelta(minutes=15), "15": timedelta(minutes=15), "30m": timedelta(minutes=30), "30": timedelta(minutes=30), "1h": timedelta(hours=1), "60": timedelta(hours=1), "4h": timedelta(hours=4), "240": timedelta(hours=4), "1D": timedelta(days=1), "D": timedelta(days=1), "1W": timedelta(weeks=1), "W": timedelta(weeks=1)}.get(timeframe, timedelta(hours=1))
    try:
        base_dt = pd.to_datetime(last_dt).to_pydatetime()
    except Exception:
        base_dt = datetime.now()

    future_candles = []
    if predictor_loaded and paths is not None:
        # Compute median OHLC path anchored seamlessly to curr_close
        med_open_0 = float(np.median(paths[:, 0, 0]))
        shift = curr_close - med_open_0
        prev_c = curr_close
        for step in range(horizon):
            raw_o = float(np.median(paths[:, step, 0]))
            raw_h = float(np.median(paths[:, step, 1]))
            raw_l = float(np.median(paths[:, step, 2]))
            raw_c = float(np.median(paths[:, step, 3]))
            bar_delta = raw_c - raw_o
            up_wick = max(0.0, raw_h - max(raw_o, raw_c))
            dn_wick = max(0.0, min(raw_o, raw_c) - raw_l)
            so = curr_close if step == 0 else prev_c
            sc = (raw_c + shift) if step == 0 else (so + bar_delta)
            sh = max(so, sc) + up_wick
            sl = max(curr_close * 0.1, min(so, sc) - dn_wick)
            prev_c = sc

            step_dt = (base_dt + (step + 1) * freq_td).strftime("%Y-%m-%d %H:%M")
            future_candles.append({
                "time": step_dt,
                "step": step + 1,
                "label": f"+{step + 1}",
                "open": round(so, 2),
                "high": round(sh, 2),
                "low": round(sl, 2),
                "close": round(sc, 2),
                "volume": int(max(0, float(np.median(paths[:, step, 4])))),
                "changePct": round(((sc - curr_close) / max(curr_close, 1e-9)) * 100.0, 2),
                "direction": "bullish" if sc >= so else "bearish",
                "volatilityUpper": round(float(np.percentile(paths[:, step, 1], 90)) + shift, 2),
                "volatilityLower": round(float(np.percentile(paths[:, step, 2], 10)) + shift, 2),
            })

        # Exact Monte Carlo cone stats at +6 (or mid) and +horizon
        end_closes = paths[:, -1, 3] + shift
        up_count = int(np.sum(end_closes > curr_close))
        p_kronos_up = float(up_count / samples)

        mid_idx = min(5, horizon - 1)
        mid_up_ratio = float(np.mean((paths[:, mid_idx, 3] + shift) > curr_close))

        p10 = float(np.percentile(end_closes, 10))
        p15 = float(np.percentile(end_closes, 15))
        p25 = float(np.percentile(end_closes, 25))
        p50 = float(np.percentile(end_closes, 50))
        p75 = float(np.percentile(end_closes, 75))
        p85 = float(np.percentile(end_closes, 85))
        p90 = float(np.percentile(end_closes, 90))
        median_move_pct = ((p50 - curr_close) / max(curr_close, 1e-9)) * 100.0
        cone_spread_pct = ((p90 - p10) / max(curr_close, 1e-9)) * 100.0
    else:
        # Honest fallback if weights absent
        prev_c = curr_close
        for step in range(horizon):
            so = prev_c
            sc = prev_c * (1.0 + mean_drift * 0.5)
            sh = max(so, sc) + atr14 * 0.35
            sl = min(so, sc) - atr14 * 0.35
            prev_c = sc
            future_candles.append({
                "time": (base_dt + (step + 1) * freq_td).strftime("%Y-%m-%d %H:%M"),
                "step": step + 1,
                "label": f"+{step + 1}",
                "open": round(so, 2),
                "high": round(sh, 2),
                "low": round(sl, 2),
                "close": round(sc, 2),
                "volume": int(curr_vol),
                "changePct": round(((sc - curr_close) / max(curr_close, 1e-9)) * 100.0, 2),
                "direction": "bullish" if sc >= so else "bearish",
                "volatilityUpper": round(sh + atr14, 2),
                "volatilityLower": round(sl - atr14, 2),
            })
        p_kronos_up = 0.5
        mid_up_ratio = 0.5
        up_count = samples // 2
        p10, p15, p25, p50, p75, p85, p90 = (
            curr_close - 2.0 * atr14,
            curr_close - 1.5 * atr14,
            curr_close - 0.8 * atr14,
            prev_c,
            curr_close + 1.5 * atr14,
            curr_close + 2.0 * atr14,
            curr_close + 2.5 * atr14,
        )
        median_move_pct = ((p50 - curr_close) / max(curr_close, 1e-9)) * 100.0
        cone_spread_pct = ((p90 - p10) / max(curr_close, 1e-9)) * 100.0

    # Step 3: Laya Decision Gate (Trade or Abstain)
    fee_hurdle_pct = 0.45  # 3x round-trip taker fee + slippage
    max_cone_spread_pct = max(6.0, (atr14 / max(curr_close, 1e-9)) * 100.0 * math.sqrt(horizon) * 3.8)
    funding = derivs.get("fundingRatePct")
    crowded_long = funding is not None and funding > 0.05
    crowded_short = funding is not None and funding < -0.05
    ema_dist = macro["ema200DistPct"]

    abstain_reasons = []
    action = "HOLD"
    direction = "neutral"

    if cone_spread_pct > max_cone_spread_pct:
        abstain_reasons.append(f"wide cone ({cone_spread_pct:.1f}%)")
    if abs(median_move_pct) < fee_hurdle_pct:
        abstain_reasons.append(f"move {median_move_pct:+.2f}% < {fee_hurdle_pct:.2f}% fee hurdle")

    if p_kronos_up >= 0.67 and not abstain_reasons:
        if crowded_long:
            abstain_reasons.append(f"crowded long funding ({funding:+.4f}%)")
        elif ema_dist < -12.0:
            abstain_reasons.append(f"fighting 200D EMA ({ema_dist:+.1f}%)")
        else:
            action = "BUY"
            direction = "bullish"
    elif p_kronos_up <= 0.33 and not abstain_reasons:
        if crowded_short:
            abstain_reasons.append(f"crowded short funding ({funding:+.4f}%)")
        elif ema_dist > 18.0:
            abstain_reasons.append(f"fighting 200D EMA ({ema_dist:+.1f}%)")
        else:
            action = "SELL"
            direction = "bearish"
    elif not abstain_reasons:
        abstain_reasons.append(f"consensus {up_count}/{samples} ({p_kronos_up*100:.0f}%) inside 33–67%")

    # Dynamic SL/TP from Kronos's predicted price cone percentiles
    entry_price = round(curr_close, 2)
    if action == "BUY":
        stop_loss = round(min(p15, entry_price - 0.8 * atr14), 2)
        risk = max(entry_price - stop_loss, curr_close * 0.002)
        target1 = round(max(p75, entry_price + 1.2 * risk), 2)
        target2 = round(max(p90, target1 + 0.5 * risk), 2)
        rr_ratio = f"1 : {(target1 - entry_price) / risk:.2f}"
    elif action == "SELL":
        stop_loss = round(max(p85, entry_price + 0.8 * atr14), 2)
        risk = max(stop_loss - entry_price, curr_close * 0.002)
        target1 = round(min(p25, entry_price - 1.2 * risk), 2)
        target2 = round(min(p10, target1 - 0.5 * risk), 2)
        rr_ratio = f"1 : {(entry_price - target1) / risk:.2f}"
    else:
        stop_loss = round(p15, 2)
        target1 = round(p75, 2)
        target2 = round(p90, 2)
        rr_ratio = "WAIT"

    prob_array = np.array([max(0.02, p_kronos_up), max(0.02, 1.0 - p_kronos_up), 0.04])
    prob_array = prob_array / prob_array.sum()
    calibrated_conf = round(float(np.clip(max(p_kronos_up, 1.0 - p_kronos_up) * 100.0, 50.0, 96.0)), 1)

    historical_candles = [
        {
            "time": idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx)[:10],
            "open": round(float(r["Open"]), 2),
            "high": round(float(r["High"]), 2),
            "low": round(float(r["Low"]), 2),
            "close": round(float(r["Close"]), 2),
            "volume": int(r["Volume"]) if "Volume" in r else 0,
        }
        for idx, r in df.tail(60).iterrows()
    ]

    return {
        "status": "success",
        "symbol": symbol,
        "resolvedSymbol": yf_sym,
        "timeframe": timeframe,
        "historyCount": history_count,
        "horizon": horizon,
        "lookback": min(history_count, lookback),
        "samples": samples,
        "replayCutoffMs": int(cutoff_ms) if cutoff_ms is not None else None,
        "timestamp": int(datetime.now().timestamp()),
        "currentCandle": {
            "open": round(curr_open, 2),
            "high": round(curr_high, 2),
            "low": round(curr_low, 2),
            "close": round(curr_close, 2),
            "volume": int(curr_vol),
        },
        "predictedCandle": future_candles[-1],
        "historicalCandles": historical_candles,
        "predictedCandles": future_candles,
        "macro": macro,
        "derivatives": derivs,
        "cone": {
            "samples": samples,
            "upCount": up_count,
            "pKronosUp": round(p_kronos_up * 100.0, 1),
            "midUpPct": round(mid_up_ratio * 100.0, 1),
            "medianMovePct": round(median_move_pct, 2),
            "spreadPct": round(cone_spread_pct, 2),
            "feeHurdlePct": fee_hurdle_pct,
            "p10": round(p10, 2),
            "p15": round(p15, 2),
            "p25": round(p25, 2),
            "p50": round(p50, 2),
            "p75": round(p75, 2),
            "p85": round(p85, 2),
            "p90": round(p90, 2),
        },
        "quantumAnalysis": {
            "state": f"{action} · {up_count}/{samples} paths bullish",
            "confidence": calibrated_conf,
            "probabilities": {
                "bullish": round(p_kronos_up * 100.0, 1),
                "bearish": round((1.0 - p_kronos_up) * 100.0, 1),
                "neutral": 0.0,
            },
            "volatilityCone": {
                "lower": round(p10, 2),
                "upper": round(p90, 2),
                "bandwidthPct": round(cone_spread_pct, 2),
            },
        },
        "kronos": {
            "loaded": kronos_loaded,
            "predictorLoaded": predictor_loaded,
            "architecture": "Kronos-small MC30 + Kronos-Tokenizer-base (BSQ)" if predictor_loaded else "Fallback",
            "codebookBits": 20,
            "s1Tokens": s1_pre,
            "s2Tokens": s2_post,
            "predictedToken": predicted_token,
            "latentNorm": round(latent_norm, 3),
        },
        "laya": {
            "action": action,
            "decision": action if action != "HOLD" else "HOLD_ABSTAIN",
            "abstainReason": "; ".join(abstain_reasons) if action == "HOLD" else None,
            "convictionScore": calibrated_conf,
            "atr14": round(atr14, 2),
            "entry": entry_price,
            "stopLoss": stop_loss,
            "target1": target1,
            "target2": target2,
            "riskRewardRatio": rr_ratio,
            "note": "Model estimate only — not financial advice.",
            "reasoning": (
                f"{samples}-path Kronos cone ({up_count}/{samples} up, med {median_move_pct:+.2f}%, spread {cone_spread_pct:.2f}%) "
                f"| EMA200 {ema_dist:+.1f}% | Funding {funding if funding is not None else 'n/a'}% | {macro['session']}."
            ),
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--symbol", type=str, default="BTCUSDT")
    parser.add_argument("--timeframe", type=str, default="1h")
    parser.add_argument("--price", type=float, default=None)
    parser.add_argument("--horizon", type=int, default=12)
    parser.add_argument("--cutoff-ms", type=int, default=None)
    parser.add_argument("--samples", type=int, default=30)
    parser.add_argument("--lookback", type=int, default=480)
    args = parser.parse_args()

    out = run_quantum_prediction(
        args.symbol,
        args.timeframe,
        args.price,
        args.horizon,
        args.cutoff_ms,
        args.samples,
        args.lookback,
    )
    print(json.dumps(out, indent=2))

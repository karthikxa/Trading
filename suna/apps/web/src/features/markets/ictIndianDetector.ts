export interface IctBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export type IctDrawingKind =
  | 'ob_bull'
  | 'ob_bear'
  | 'bsl'
  | 'ssl'
  | 'fvg_bull'
  | 'fvg_bear'
  | 'poi'
  | 'support'
  | 'resistance'
  | 'trendline'
  | 'fib';

export interface IctZoneSpec {
  kind: IctDrawingKind;
  label: string;
  top?: number;
  bottom?: number;
  price?: number;
  startTime?: number;
  endTime?: number;
}

function istParts(ms: number) {
  const d = new Date(ms);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => fmt.find((p) => p.type === t)?.value ?? '0';
  return {
    dayKey: `${get('year')}-${get('month')}-${get('day')}`,
    monthKey: `${get('year')}-${get('month')}`,
    mins: Number(get('hour')) * 60 + Number(get('minute')),
    weekday: new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay(),
  };
}

/**
 * Full ICT / Indian Market Liquidity & PD Array detector.
 * Returns strictly Vela left-toolbar-compatible specs (`orderblock`, `fairvaluegap`,
 * `liquidity`, `trendline`, `fibretracement`, `hline`).
 */
export function detectIndianIctZones(
  bars: IctBar[],
  promptText: string,
  tfMs: number,
  symbol = '',
): IctZoneSpec[] {
  if (bars.length < 15) return [];
  const lower = promptText.toLowerCase();
  const symUp = symbol.toUpperCase();
  const endTime = bars[bars.length - 1].time + 14 * tfMs;
  const lastIdx = bars.length - 1;
  const lookbackStart = Math.max(2, bars.length - 120);
  const curClose = bars[lastIdx].close;
  const avgRange =
    bars.slice(lookbackStart).reduce((s, b) => s + Math.max(0, b.high - b.low), 0) /
    Math.max(1, bars.length - lookbackStart);

  const askAll = /all|everything|full|complete|a\+|setup|mark|draw|highlight|buy|sell|zone|point/.test(lower);
  const askLiq = askAll || /liq|liqud|bsl|ssl|eqh|eql|sweep|pool|stop/.test(lower);
  const askPd = askAll || /pdh|pdl|prev.*day|yesterday/.test(lower);
  const askPw = /pwh|pwl|prev.*week|weekly/.test(lower);
  const askPm = /pmh|pml|prev.*month|monthly/.test(lower);
  const askSession = /session|morning|lunch|9:15|11:30|1:15|ist/.test(lower);
  const askStrike = /strike|option|round|psych|100|500|1000/.test(lower);
  const askFvg = askAll || /fvg|bisi|sibi|ifvg|bpr|irl|ce|imbalance|gap|fair\s*value/.test(lower);
  const askNd = /ndog|nwog|opening\s*gap/.test(lower);
  const askOb = askAll || /ob|order\s*block|mt|mean|breaker|bb|mitigation|mb|rejection|rb|poi|smc/.test(lower);
  const askTrend = askAll || /trend|mss|cisd|bos|choch|shift|structure/.test(lower);
  const askFib = askAll || /fib|ote|premium|discount|equilibrium|0\.5|0\.618|0\.705|0\.786|retrac/.test(lower);

  const zones: IctZoneSpec[] = [];

  // Precompute fractal pivots (N=2)
  const swingHighs: IctBar[] = [];
  const swingLows: IctBar[] = [];
  for (let i = lookbackStart; i <= lastIdx - 2; i++) {
    const b = bars[i];
    if (b.high >= bars[i - 1].high && b.high >= bars[i - 2].high && b.high >= bars[i + 1].high && b.high >= bars[i + 2].high) {
      swingHighs.push(b);
    }
    if (b.low <= bars[i - 1].low && b.low <= bars[i - 2].low && b.low <= bars[i + 1].low && b.low <= bars[i + 2].low) {
      swingLows.push(b);
    }
  }

  // 1. Previous Day High / Low (PDH / PDL) in IST
  if (askPd && tfMs < 86_400_000) {
    const byDay = new Map<string, IctBar[]>();
    for (const b of bars) {
      const k = istParts(b.time).dayKey;
      const arr = byDay.get(k) ?? [];
      arr.push(b);
      byDay.set(k, arr);
    }
    const days = Array.from(byDay.keys()).sort();
    if (days.length >= 2) {
      const prevDay = byDay.get(days[days.length - 2])!;
      const pdh = Math.max(...prevDay.map((b) => b.high));
      const pdl = Math.min(...prevDay.map((b) => b.low));
      zones.push({ kind: 'resistance', label: 'PDH', price: pdh, startTime: prevDay[0].time, endTime });
      zones.push({ kind: 'support', label: 'PDL', price: pdl, startTime: prevDay[0].time, endTime });
    }
  }

  // 2. Previous Week / Month High & Low (PWH/PWL, PMH/PML)
  if (askPw && bars.length >= 10) {
    const weekAgo = bars[bars.length - 1].time - 7 * 86_400_000;
    const prevWk = bars.filter((b) => b.time >= weekAgo - 7 * 86_400_000 && b.time < weekAgo);
    if (prevWk.length) {
      zones.push({ kind: 'resistance', label: 'PWH', price: Math.max(...prevWk.map((b) => b.high)), startTime: prevWk[0].time, endTime });
      zones.push({ kind: 'support', label: 'PWL', price: Math.min(...prevWk.map((b) => b.low)), startTime: prevWk[0].time, endTime });
    }
  }
  if (askPm && bars.length >= 25) {
    const curMonth = istParts(bars[lastIdx].time).monthKey;
    const prevBars = bars.filter((b) => istParts(b.time).monthKey < curMonth);
    if (prevBars.length) {
      const lastPrevMonth = istParts(prevBars[prevBars.length - 1].time).monthKey;
      const pm = prevBars.filter((b) => istParts(b.time).monthKey === lastPrevMonth);
      zones.push({ kind: 'resistance', label: 'PMH', price: Math.max(...pm.map((b) => b.high)), startTime: pm[0].time, endTime });
      zones.push({ kind: 'support', label: 'PML', price: Math.min(...pm.map((b) => b.low)), startTime: pm[0].time, endTime });
    }
  }

  // 3. Indian Session Highs & Lows (Morning 09:15–11:30, Lunch 11:30–13:15 IST)
  if (askSession && tfMs < 3_600_000) {
    const todayKey = istParts(bars[lastIdx].time).dayKey;
    const today = bars.filter((b) => istParts(b.time).dayKey === todayKey);
    const morning = today.filter((b) => { const m = istParts(b.time).mins; return m >= 555 && m < 690; });
    const lunch = today.filter((b) => { const m = istParts(b.time).mins; return m >= 690 && m < 795; });
    if (morning.length) {
      zones.push({ kind: 'bsl', label: 'AM High', price: Math.max(...morning.map((b) => b.high)), startTime: morning[0].time, endTime });
      zones.push({ kind: 'ssl', label: 'AM Low', price: Math.min(...morning.map((b) => b.low)), startTime: morning[0].time, endTime });
    }
    if (lunch.length) {
      zones.push({ kind: 'bsl', label: 'Lunch High', price: Math.max(...lunch.map((b) => b.high)), startTime: lunch[0].time, endTime });
      zones.push({ kind: 'ssl', label: 'Lunch Low', price: Math.min(...lunch.map((b) => b.low)), startTime: lunch[0].time, endTime });
    }
  }

  // 4. Option Chain Strike Liquidity (Psychological round numbers)
  if (askStrike) {
    const step = symUp.includes('BANKNIFTY') ? 500 : symUp.includes('NIFTY') ? 100 : curClose >= 10000 ? 500 : curClose >= 1000 ? 100 : 10;
    const upper = Math.ceil(curClose / step) * step;
    const lowerStk = Math.floor(curClose / step) * step;
    zones.push({ kind: 'bsl', label: `Strike ${upper} CE`, price: upper, startTime: bars[Math.max(0, lastIdx - 20)].time, endTime });
    zones.push({ kind: 'ssl', label: `Strike ${lowerStk} PE`, price: lowerStk, startTime: bars[Math.max(0, lastIdx - 20)].time, endTime });
  }

  // 5. BSL / SSL & EQH / EQL (un-swept fractal pivots)
  if (askLiq) {
    const tol = Math.max(avgRange * 0.25, curClose * 0.0015);
    const hasEq = (arr: IctBar[], t: IctBar, f: 'high' | 'low') =>
      arr.some((o) => o.time !== t.time && Math.abs(o[f] - t[f]) <= tol);

    const unsweptHighs = swingHighs.filter((b) => !bars.slice(bars.indexOf(b) + 1).some((x) => x.high > b.high));
    const unsweptLows = swingLows.filter((b) => !bars.slice(bars.indexOf(b) + 1).some((x) => x.low < b.low));
    const bslPick = unsweptHighs.sort((a, b) => (hasEq(unsweptHighs, b, 'high') ? 1 : 0) - (hasEq(unsweptHighs, a, 'high') ? 1 : 0) || a.high - b.high)[0];
    const sslPick = unsweptLows.sort((a, b) => (hasEq(unsweptLows, b, 'low') ? 1 : 0) - (hasEq(unsweptLows, a, 'low') ? 1 : 0) || b.low - a.low)[0];

    if (bslPick) {
      zones.push({ kind: 'bsl', label: hasEq(unsweptHighs, bslPick, 'high') ? 'EQH · BSL' : 'BSL', price: bslPick.high, startTime: bslPick.time, endTime });
    }
    if (sslPick) {
      zones.push({ kind: 'ssl', label: hasEq(unsweptLows, sslPick, 'low') ? 'EQL · SSL' : 'SSL', price: sslPick.low, startTime: sslPick.time, endTime });
    }
  }

  // 6. NDOG / NWOG (Opening Gaps)
  if (askNd) {
    for (let i = lastIdx; i >= Math.max(1, lookbackStart); i--) {
      const prev = bars[i - 1];
      const cur = bars[i];
      if (istParts(cur.time).dayKey !== istParts(prev.time).dayKey && Math.abs(cur.open - prev.close) >= avgRange * 0.25) {
        const isNwog = istParts(cur.time).weekday === 1 && istParts(prev.time).weekday === 5;
        zones.push({
          kind: cur.open > prev.close ? 'fvg_bull' : 'fvg_bear',
          label: isNwog ? 'NWOG' : 'NDOG',
          top: Math.max(cur.open, prev.close),
          bottom: Math.min(cur.open, prev.close),
          startTime: prev.time,
          endTime,
        });
        break;
      }
    }
  }

  // 7. FVG (BISI / SIBI), IFVG, BPR & CE (50% midpoint)
  if (askFvg) {
    const minGap = avgRange * 0.2;
    let bullFvg: IctZoneSpec | null = null;
    let bearFvg: IctZoneSpec | null = null;
    let ifvg: IctZoneSpec | null = null;
    for (let i = lastIdx; i >= Math.max(3, lookbackStart + 2); i--) {
      const c1 = bars[i - 2];
      const c3 = bars[i];
      if (c3.low > c1.high && c3.low - c1.high >= minGap) {
        const after = bars.slice(i + 1);
        const broken = after.some((x) => x.close < c1.high);
        if (!broken && !bullFvg) {
          const ce = ((c3.low + c1.high) / 2).toFixed(2);
          bullFvg = { kind: 'fvg_bull', label: `BISI · CE ${ce}`, top: c3.low, bottom: c1.high, startTime: c1.time, endTime };
        } else if (broken && !ifvg) {
          ifvg = { kind: 'fvg_bear', label: 'IFVG (SIBI)', top: c3.low, bottom: c1.high, startTime: c1.time, endTime };
        }
      }
      if (c3.high < c1.low && c1.low - c3.high >= minGap) {
        const after = bars.slice(i + 1);
        const broken = after.some((x) => x.close > c1.low);
        if (!broken && !bearFvg) {
          const ce = ((c1.low + c3.high) / 2).toFixed(2);
          bearFvg = { kind: 'fvg_bear', label: `SIBI · CE ${ce}`, top: c1.low, bottom: c3.high, startTime: c1.time, endTime };
        }
      }
      if (bullFvg && bearFvg) break;
    }
    if (bullFvg && bearFvg && Math.max(bullFvg.bottom!, bearFvg.bottom!) < Math.min(bullFvg.top!, bearFvg.top!)) {
      zones.push({
        kind: 'fvg_bull',
        label: 'BPR',
        top: Math.min(bullFvg.top!, bearFvg.top!),
        bottom: Math.max(bullFvg.bottom!, bearFvg.bottom!),
        startTime: Math.min(bullFvg.startTime!, bearFvg.startTime!),
        endTime,
      });
    } else {
      if (bullFvg) zones.push(bullFvg);
      if (bearFvg) zones.push(bearFvg);
    }
    if (ifvg && /ifvg/.test(lower)) zones.push(ifvg);
  }

  // 8. Order Block (OB + MT 50% body), Breaker Block (BB) & Rejection Block (RB)
  if (askOb) {
    for (let i = lastIdx - 2; i >= Math.max(4, lookbackStart); i--) {
      const ob = bars[i];
      const imp1 = bars[i + 1];
      const imp2 = bars[i + 2];
      const impRange = Math.max(imp1.high - imp1.low, Math.abs(imp2.close - imp1.open));
      if (impRange >= avgRange * 1.15) {
        if (ob.close < ob.open && imp1.close > ob.high && imp2.close > imp1.open) {
          const mitigated = bars.slice(i + 2).some((x) => x.close < ob.low);
          const mt = ((ob.open + ob.close) / 2).toFixed(2);
          zones.push({
            kind: mitigated ? 'ob_bear' : 'ob_bull',
            label: mitigated ? 'Breaker Block' : `Bull OB · MT ${mt}`,
            top: Math.max(ob.open, ob.close),
            bottom: ob.low,
            startTime: ob.time,
            endTime,
          });
          break;
        }
        if (ob.close > ob.open && imp1.close < ob.low && imp2.close < imp1.open) {
          const mitigated = bars.slice(i + 2).some((x) => x.close > ob.high);
          const mt = ((ob.open + ob.close) / 2).toFixed(2);
          zones.push({
            kind: mitigated ? 'ob_bull' : 'ob_bear',
            label: mitigated ? 'Breaker Block' : `Bear OB · MT ${mt}`,
            top: ob.high,
            bottom: Math.min(ob.open, ob.close),
            startTime: ob.time,
            endTime,
          });
          break;
        }
      }
    }
    if (/rejection|\brb\b/.test(lower)) {
      const recent = bars.slice(Math.max(0, lastIdx - 20));
      const wickBar = recent.reduce((m, b) => {
        const uw = b.high - Math.max(b.open, b.close);
        const mu = m.high - Math.max(m.open, m.close);
        return uw > mu ? b : m;
      }, recent[0]);
      zones.push({
        kind: 'ob_bear',
        label: 'Rejection Block',
        top: wickBar.high,
        bottom: Math.max(wickBar.open, wickBar.close),
        startTime: wickBar.time,
        endTime,
      });
    }
  }

  // 9. Trendline / MSS / CISD
  if (askTrend && swingHighs.length >= 2) {
    const h1 = swingHighs[swingHighs.length - 2];
    const h2 = swingHighs[swingHighs.length - 1];
    zones.push({
      kind: 'trendline',
      label: h2.high < h1.high ? 'Downtrend · MSS' : 'Uptrend Line',
      top: h1.high,
      bottom: h2.high,
      startTime: h1.time,
      endTime: h2.time,
    });
  }

  // 10. Premium/Discount (50% Eq) & OTE (61.8–78.6% Fib, 70.5% sweet spot)
  if (askFib && bars.length >= 20) {
    const win = bars.slice(Math.max(0, bars.length - 60));
    const hi = win.reduce((m, b) => (b.high > m.high ? b : m), win[0]);
    const lo = win.reduce((m, b) => (b.low < m.low ? b : m), win[0]);
    if (hi.time !== lo.time) {
      const sBar = hi.time < lo.time ? hi : lo;
      const eBar = hi.time < lo.time ? lo : hi;
      zones.push({
        kind: 'fib',
        label: 'OTE · P/D Fib',
        top: sBar === hi ? hi.high : lo.low,
        bottom: eBar === lo ? lo.low : hi.high,
        startTime: sBar.time,
        endTime: eBar.time,
      });
    }
  }

  return zones.slice(0, 6);
}

import { JournalTrade, Direction } from './types';
import { getLocalTrades, uploadChartImage } from './storage';
import { formatSimpleTime } from '@/features/trading/dhanOrdersSync';
import { captureTradeTimeframeSnapshots, isManualChartCaptureLocked } from './chartSnapshot';

/**
 * Calculate Indian Stock Exchange (NSE/BSE) estimated statutory charges
 * - STT: 0.1% on delivery or 0.025% on intraday sell
 * - Exchange turnover charge: ~0.00325%
 * - GST: 18% on exchange charges & brokerage
 * - SEBI charges: ₹10 per crore
 * - Stamp Duty: 0.015% on buy
 */
export function estimateIndianCharges(
  buyPrice: number,
  sellPrice: number,
  qty: number,
  isIntraday = true
): number {
  const buyTurnover = buyPrice * qty;
  const sellTurnover = sellPrice * qty;
  const totalTurnover = buyTurnover + sellTurnover;

  const stt = isIntraday ? sellTurnover * 0.00025 : totalTurnover * 0.001;
  const exchangeTxn = totalTurnover * 0.0000325;
  const gst = exchangeTxn * 0.18;
  const sebiCharges = (totalTurnover / 10000000) * 10;
  const stampDuty = buyTurnover * 0.00015;

  const totalCharges = stt + exchangeTxn + gst + sebiCharges + stampDuty;
  return Number(totalCharges.toFixed(2));
}

/**
 * Format timestamp into Asia/Kolkata (IST) date and time strings
 */
export function formatToKolkataTime(timestamp: string | Date | number): { date: string; time: string } {
  if (typeof timestamp === 'string' && !timestamp.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(timestamp)) {
    // Naive IST timestamp from Dhan without timezone offset
    const clean = timestamp.trim();
    const parts = clean.split(/[T ]+/);
    if (parts[0] && /^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
      return {
        date: parts[0],
        time: (parts[1] || '09:30').slice(0, 5),
      };
    }
  }
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) {
    return { date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), time: '09:30' };
  }
  const dateStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timeStr = d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  return { date: dateStr, time: timeStr };
}

/**
 * Determine the global trading session based on Asia/Kolkata (IST) time:
 * - 9:30 AM – 12:30 PM: Asian (Tokyo & Sydney) Sessions
 * - 12:30 PM – 1:30 PM: Asian (Tokyo Session)
 * - 1:30 PM – 2:30 PM: Tokyo + London Overlap
 * - 2:30 PM – 3:30 PM: London Session
 * - 7:00 PM – 1:30 AM: New York Session
 */
export function getIndianTradingSession(timeStr: string): string {
  if (!timeStr) return 'Asian';
  const parts = timeStr.split(':');
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const totalMins = (isNaN(h) ? 9 : h) * 60 + (isNaN(m) ? 30 : m);

  if (totalMins < 810) {
    return 'Asian';
  }
  if (totalMins >= 810 && totalMins < 1140) {
    return 'London';
  }
  return 'New York';
}

/**
 * Match raw chronological executions into consolidated round-trip trades
 * (Multiple partial fills & scale-in/scale-out orders for one position from open to flat = 1 trade)
 */
export function matchDhanExecutions(
  executions: any[],
  existingTrades: JournalTrade[] = [],
  projectId?: string
): JournalTrade[] {
  const existingMap = new Map<string, JournalTrade>();
  for (const t of existingTrades) {
    existingMap.set(t.id, t);
  }

  // Step 1: Accumulate partial fills sharing the same orderId
  const orderGrouped = new Map<string, any>();
  for (const raw of executions) {
    const orderId = String(raw.orderId || raw.exchangeOrderId || Math.random().toString(36).substring(7));
    const qty = Number(raw.tradedQuantity || raw.quantity || 0);
    const price = Number(raw.tradedPrice || raw.price || 0);
    const statFee = Number(
      (
        (raw.brokerageCharges || 0) +
        (raw.exchangeTransactionCharges || 0) +
        (raw.sebiTax || 0) +
        (raw.serviceTax || 0) +
        (raw.stampDuty || 0) +
        (raw.stt || 0)
      ).toFixed(4)
    );
    if (orderGrouped.has(orderId)) {
      const prev = orderGrouped.get(orderId)!;
      const totalQty = prev.qty + qty;
      prev.price = totalQty > 0 ? (prev.price * prev.qty + price * qty) / totalQty : price;
      prev.qty = totalQty;
      prev.statFee += statFee;
    } else {
      orderGrouped.set(orderId, {
        ...raw,
        orderId,
        qty,
        price,
        statFee,
        time: raw.exchangeTime || raw.createTime || new Date().toISOString(),
      });
    }
  }

  // Sort chronological ascending
  const sorted = [...orderGrouped.values()].sort(
    (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
  );

  // Step 2: Consolidate each full position lifecycle (0 -> open -> 0 flat) per symbol into ONE trade
  interface ActivePosition {
    isLong: boolean;
    netQty: number;
    entryQty: number;
    entryValueSum: number;
    exitQty: number;
    exitValueSum: number;
    totalFees: number;
    firstOrderId: string;
    lastOrderId: string;
    firstTime: string;
    lastTime: string;
    isIntraday: boolean;
    securityId?: string;
    exchangeSegment?: string;
  }

  const activeBySym: Record<string, ActivePosition> = {};
  const completedTrades: JournalTrade[] = [];

  for (const tr of sorted) {
    const rawSym = tr.customSymbol || tr.tradingSymbol || tr.securityId || 'STOCK';
    const sym = rawSym.replace(/^NSE:/, '').replace(/\.NS$/, '');
    const side = (tr.transactionType || 'BUY').toUpperCase(); // BUY or SELL
    let qty = Number(tr.qty || 0);
    if (qty <= 0) continue;
    const price = Number(tr.price || 0);
    const time = tr.time;
    const isIntraday = String(tr.productType || 'INTRADAY').toUpperCase() === 'INTRADAY';
    const feePerUnit = tr.qty > 0 ? tr.statFee / tr.qty : 0;

    while (qty > 0) {
      let pos = activeBySym[sym];
      if (!pos) {
        pos = {
          isLong: side === 'BUY',
          netQty: 0,
          entryQty: 0,
          entryValueSum: 0,
          exitQty: 0,
          exitValueSum: 0,
          totalFees: 0,
          firstOrderId: tr.orderId,
          lastOrderId: tr.orderId,
          firstTime: time,
          lastTime: time,
          isIntraday,
          securityId: tr.securityId ? String(tr.securityId) : undefined,
          exchangeSegment: tr.exchangeSegment || 'NSE_EQ',
        };
        activeBySym[sym] = pos;
      }

      const isSameDirection = (pos.isLong && side === 'BUY') || (!pos.isLong && side === 'SELL');
      if (isSameDirection) {
        pos.netQty += qty;
        pos.entryQty += qty;
        pos.entryValueSum += price * qty;
        pos.totalFees += feePerUnit * qty;
        pos.lastOrderId = tr.orderId;
        pos.lastTime = time;
        qty = 0;
      } else {
        const closeQty = Math.min(pos.netQty, qty);
        pos.netQty -= closeQty;
        pos.exitQty += closeQty;
        pos.exitValueSum += price * closeQty;
        pos.totalFees += feePerUnit * closeQty;
        pos.lastOrderId = tr.orderId;
        pos.lastTime = time;
        qty -= closeQty;

        // Position returned to 0 (flat): emit ONE consolidated round-trip trade!
        if (pos.netQty <= 0) {
          const avgEntry = pos.entryQty > 0 ? pos.entryValueSum / pos.entryQty : 0;
          const avgExit = pos.exitQty > 0 ? pos.exitValueSum / pos.exitQty : 0;
          const totalLots = pos.entryQty;

          const grossPnl = pos.isLong
            ? (avgExit - avgEntry) * totalLots
            : (avgEntry - avgExit) * totalLots;

          const tradeFees =
            pos.totalFees > 0
              ? Number(pos.totalFees.toFixed(2))
              : estimateIndianCharges(
                pos.isLong ? avgEntry : avgExit,
                pos.isLong ? avgExit : avgEntry,
                totalLots,
                pos.isIntraday
              );
          const netPnl = Number((grossPnl - tradeFees).toFixed(2));

          const entryIst = formatToKolkataTime(pos.firstTime || new Date());
          const exitIst = formatToKolkataTime(pos.lastTime || new Date());
          const entryDate = entryIst.date;
          const entryTime = formatSimpleTime(entryIst.time);
          const exitDate = exitIst.date;
          const exitTime = formatSimpleTime(exitIst.time);

          const riskPerShare = Math.max(0.5, avgEntry * 0.01);
          const riskR = Number((riskPerShare * totalLots).toFixed(2));
          const returnR = riskR > 0 ? Number((netPnl / riskR).toFixed(2)) : null;

          const tradeId = `dhan_${pos.firstOrderId}_${pos.lastOrderId}_${totalLots}`;
          const openTradeId = `dhan_open_${sym}_${pos.firstOrderId}`;
          const existing = existingMap.get(tradeId) || existingMap.get(openTradeId);

          completedTrades.push({
            id: tradeId,
            projectId: projectId || existing?.projectId,
            instrument: sym,
            direction: (pos.isLong ? 'Buy' : 'Sell') as Direction,
            lots: totalLots,
            entryPrice: Number(avgEntry.toFixed(2)),
            exitPrice: Number(avgExit.toFixed(2)),
            stopLoss: existing?.stopLoss ?? null,
            takeProfit: existing?.takeProfit ?? null,
            entryDate,
            entryTime,
            exitDate,
            exitTime,
            session: getIndianTradingSession(entryTime),
            pnl: netPnl,
            commission: tradeFees,
            swap: 0,
            riskR: existing?.riskR ?? riskR,
            returnR: existing?.returnR ?? returnR,
            followedPlan: existing?.followedPlan ?? false,
            planName:
              existing?.planName === 'DhanHQ Live Trade' || existing?.planName === 'DhanHQ Execution'
                ? ''
                : existing?.planName || '',
            confluences: existing?.confluences || [],
            mistakes: existing?.mistakes || [],
            notes: existing?.notes && !existing.notes.trim().startsWith('Dhan execution order #') ? existing.notes : '',
            chartHtf: existing?.chartHtf,
            chartMtf: existing?.chartMtf,
            chartLtf: existing?.chartLtf,
            securityId: pos.securityId || existing?.securityId,
            exchangeSegment: pos.exchangeSegment || existing?.exchangeSegment,
            isOpen: false,
            source: 'auto',
            createdAt: existing?.createdAt || pos.firstTime,
            updatedAt: new Date().toISOString(),
          });

          delete activeBySym[sym];
        }
      }
    }
  }

  // Also emit still-open / running positions so live trades are stored in the Journal immediately!
  for (const [sym, pos] of Object.entries(activeBySym)) {
    if (pos.netQty <= 0) continue;
    const avgEntry = pos.entryQty > 0 ? pos.entryValueSum / pos.entryQty : 0;
    const entryIst = formatToKolkataTime(pos.firstTime || new Date());
    const entryDate = entryIst.date;
    const entryTime = formatSimpleTime(entryIst.time);
    const riskPerShare = Math.max(0.5, avgEntry * 0.01);
    const riskR = Number((riskPerShare * pos.netQty).toFixed(2));

    const openTradeId = `dhan_open_${sym}_${pos.firstOrderId}`;
    const existing = existingMap.get(openTradeId);

    completedTrades.push({
      id: openTradeId,
      projectId: projectId || existing?.projectId,
      instrument: sym,
      direction: (pos.isLong ? 'Buy' : 'Sell') as Direction,
      lots: pos.netQty,
      entryPrice: Number(avgEntry.toFixed(2)),
      exitPrice: Number(avgEntry.toFixed(2)),
      stopLoss: existing?.stopLoss ?? null,
      takeProfit: existing?.takeProfit ?? null,
      entryDate,
      entryTime,
      exitDate: entryDate,
      exitTime: entryTime,
      session: getIndianTradingSession(entryTime),
      pnl: existing?.pnl ?? 0,
      commission: Number(pos.totalFees.toFixed(2)),
      swap: 0,
      riskR: existing?.riskR ?? riskR,
      returnR: existing?.returnR ?? null,
      followedPlan: existing?.followedPlan ?? false,
      planName:
        existing?.planName === 'DhanHQ Live Trade' || existing?.planName === 'DhanHQ Execution'
          ? ''
          : existing?.planName || '',
      confluences: existing?.confluences || [],
      mistakes: existing?.mistakes || [],
      notes: existing?.notes || '',
      chartHtf: existing?.chartHtf,
      chartMtf: existing?.chartMtf,
      chartLtf: existing?.chartLtf,
      securityId: pos.securityId || existing?.securityId,
      exchangeSegment: pos.exchangeSegment || existing?.exchangeSegment,
      isOpen: true,
      source: 'auto',
      createdAt: existing?.createdAt || pos.firstTime,
      updatedAt: new Date().toISOString(),
    });
  }

  return completedTrades.reverse();
}

/**
 * Fetch and sync all trades from Dhan account into the Journal
 * Prioritizes Supabase cache to avoid unnecessary calls to Dhan API
 */
let lastBackgroundDhanReconcileAt = 0;
let journalSyncInFlight: Promise<{ syncedCount: number; trades: JournalTrade[] }> | null = null;

function stableTradesChanged(prevRaw: string | null, nextTrades: JournalTrade[]): boolean {
  if (!prevRaw) return true;
  try {
    const nextJson = JSON.stringify(nextTrades);
    return prevRaw !== nextJson;
  } catch {
    return true;
  }
}

async function dataUrlToFile(dataUrl: string, name: string): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], name, { type: blob.type || 'image/webp' });
}

const KNOWN_SECURITY_IDS: Record<string, { securityId: string; exchangeSegment: string }> = {
  CENTRALBK: { securityId: '14894', exchangeSegment: 'NSE_EQ' },
  'CENTRAL BANK OF INDIA': { securityId: '14894', exchangeSegment: 'NSE_EQ' },
  IOB: { securityId: '9348', exchangeSegment: 'NSE_EQ' },
  'INDIAN OVERSEAS BANK': { securityId: '9348', exchangeSegment: 'NSE_EQ' },
  IDEA: { securityId: '14366', exchangeSegment: 'NSE_EQ' },
  'VODAFONE IDEA': { securityId: '14366', exchangeSegment: 'NSE_EQ' },
  YESBANK: { securityId: '11915', exchangeSegment: 'NSE_EQ' },
  UCOBANK: { securityId: '11223', exchangeSegment: 'NSE_EQ' },
  SBIN: { securityId: '3045', exchangeSegment: 'NSE_EQ' },
  RELIANCE: { securityId: '2885', exchangeSegment: 'NSE_EQ' },
  TCS: { securityId: '11536', exchangeSegment: 'NSE_EQ' },
  INFY: { securityId: '1594', exchangeSegment: 'NSE_EQ' },
  HDFCBANK: { securityId: '1333', exchangeSegment: 'NSE_EQ' },
};

export function resolveTradeSecurity(trade: JournalTrade): { securityId?: string; exchangeSegment?: string } {
  if (trade.securityId) {
    return { securityId: trade.securityId, exchangeSegment: trade.exchangeSegment || 'NSE_EQ' };
  }
  const sym = (trade.instrument || '').trim().toUpperCase();
  if (KNOWN_SECURITY_IDS[sym]) return KNOWN_SECURITY_IDS[sym];
  try {
    const rawOrders = localStorage.getItem('kortix_trading_dhan_orders_v1');
    if (rawOrders) {
      const orders = JSON.parse(rawOrders);
      if (Array.isArray(orders)) {
        const match = orders.find(
          (o: any) => String(o?.tradingSymbol || '').trim().toUpperCase() === sym && o?.securityId,
        );
        if (match) {
          return {
            securityId: String(match.securityId),
            exchangeSegment: String(match.exchangeSegment || 'NSE_EQ'),
          };
        }
      }
    }
  } catch { }
  return {};
}

function safePersistTradesToLocalStorage(trades: JournalTrade[]): void {
  const key = 'kortix_trading_journal_trades_v2';
  try {
    localStorage.setItem(key, JSON.stringify(trades));
    return;
  } catch {
    const compact = trades.map((t) => ({ ...t }));
    for (let i = compact.length - 1; i >= 0; i--) {
      const t = compact[i];
      let stripped = false;
      if (typeof t.chartHtf === 'string' && t.chartHtf.startsWith('data:')) {
        t.chartHtf = undefined;
        stripped = true;
      }
      if (typeof t.chartMtf === 'string' && t.chartMtf.startsWith('data:')) {
        t.chartMtf = undefined;
        stripped = true;
      }
      if (typeof t.chartLtf === 'string' && t.chartLtf.startsWith('data:')) {
        t.chartLtf = undefined;
        stripped = true;
      }
      if (stripped) {
        try {
          localStorage.setItem(key, JSON.stringify(compact));
          return;
        } catch {
          // continue stripping older inline blobs
        }
      }
    }
  }
}

/** Capture missing HTF/MTF/LTF charts and upload them as durable journal files. */
async function autoCaptureJournalCharts(trades: JournalTrade[]): Promise<JournalTrade[]> {
  if (typeof window === 'undefined') return trades;
  const SNAPSHOT_THEME_KEY = 'kortix_chart_snapshot_theme_v9_hd';
  const needsWhiteRefresh = localStorage.getItem(SNAPSHOT_THEME_KEY) !== '1';
  const candidates = trades
    .filter((trade) => {
      if (trade.source !== 'auto') return false;
      const resolved = resolveTradeSecurity(trade);
      if (!resolved.securityId) return false;
      trade.securityId = resolved.securityId;
      trade.exchangeSegment = resolved.exchangeSegment;
      if (needsWhiteRefresh) {
        if (!isManualChartCaptureLocked(trade.id, 'htf')) trade.chartHtf = undefined;
        if (!isManualChartCaptureLocked(trade.id, 'mtf')) trade.chartMtf = undefined;
        if (!isManualChartCaptureLocked(trade.id, 'ltf')) trade.chartLtf = undefined;
      }
      const missingHtf = !trade.chartHtf && !isManualChartCaptureLocked(trade.id, 'htf');
      const missingMtf = !trade.chartMtf && !isManualChartCaptureLocked(trade.id, 'mtf');
      const missingLtf = !trade.chartLtf && !isManualChartCaptureLocked(trade.id, 'ltf');
      return missingHtf || missingMtf || missingLtf;
    });
  if (needsWhiteRefresh && candidates.length > 0) {
    localStorage.setItem(SNAPSHOT_THEME_KEY, '1');
  }
  if (candidates.length === 0) return trades;

  let updatedAny = false;
  const safeUpload = async (dataUrl: string | undefined, name: string, timeframe: 'htf' | 'mtf' | 'ltf') => {
    if (!dataUrl) return undefined;
    try {
      const file = await dataUrlToFile(dataUrl, name);
      const uploaded = await uploadChartImage(file, timeframe);
      return uploaded || dataUrl;
    } catch (error) {
      console.warn(`Automatic ${timeframe.toUpperCase()} journal chart upload failed, keeping inline snapshot:`, error);
      return dataUrl;
    }
  };
  for (const trade of candidates) {
    const snapshots = await captureTradeTimeframeSnapshots({
      symbol: trade.instrument,
      securityId: trade.securityId!,
      exchangeSegment: trade.exchangeSegment,
      direction: trade.direction,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      stopLoss: trade.stopLoss,
      takeProfit: trade.takeProfit,
      entryDate: trade.entryDate,
      entryTime: trade.entryTime,
      exitDate: trade.exitDate,
      isOpen: trade.isOpen,
    });

    const uploads: Array<Promise<string | undefined> | null> = [
      !trade.chartHtf && !isManualChartCaptureLocked(trade.id, 'htf') && snapshots.chartHtf
        ? safeUpload(snapshots.chartHtf, `${trade.id}-htf.webp`, 'htf')
        : null,
      !trade.chartMtf && !isManualChartCaptureLocked(trade.id, 'mtf') && snapshots.chartMtf
        ? safeUpload(snapshots.chartMtf, `${trade.id}-mtf.webp`, 'mtf')
        : null,
      !trade.chartLtf && !isManualChartCaptureLocked(trade.id, 'ltf') && snapshots.chartLtf
        ? safeUpload(snapshots.chartLtf, `${trade.id}-ltf.webp`, 'ltf')
        : null,
    ];
    const [htf, mtf, ltf] = await Promise.all(uploads.map((upload) => upload || Promise.resolve(undefined)));
    if (htf || mtf || ltf) {
      trade.chartHtf = trade.chartHtf || htf;
      trade.chartMtf = trade.chartMtf || mtf;
      trade.chartLtf = trade.chartLtf || ltf;
      updatedAny = true;
      if (candidates.indexOf(trade) % 5 === 0 || candidates.indexOf(trade) === candidates.length - 1) {
        const snap = [...trades];
        safePersistTradesToLocalStorage(snap);
        window.dispatchEvent(new CustomEvent('trading-journal-updated', { detail: snap }));
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  if (updatedAny) {
    const latest = [...trades];
    safePersistTradesToLocalStorage(latest);
    window.dispatchEvent(new CustomEvent('trading-journal-updated', { detail: latest }));
    await fetch('/api/journal/supabase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trades: candidates, replaceAuto: false }),
    }).catch(() => { });
  }
  return trades;
}

export function syncDhanTradesToJournal(
  projectId?: string,
  forceRefresh = false
): Promise<{
  syncedCount: number;
  trades: JournalTrade[];
}> {
  if (journalSyncInFlight) return journalSyncInFlight;
  journalSyncInFlight = syncDhanTradesToJournalRemote(projectId, forceRefresh).finally(() => {
    journalSyncInFlight = null;
  });
  return journalSyncInFlight;
}

async function syncDhanTradesToJournalRemote(
  projectId?: string,
  forceRefresh = false
): Promise<{
  syncedCount: number;
  trades: JournalTrade[];
}> {
  try {
    // 1. Check Supabase first (if not force refresh)
    if (!forceRefresh) {
      try {
        const supabaseRes = await fetch('/api/journal/supabase')
          .then((r) => r.json())
          .catch(() => null);

        if (supabaseRes?.ok && Array.isArray(supabaseRes.data) && supabaseRes.data.length > 0) {
          const cachedTrades: JournalTrade[] = supabaseRes.data.map((r: any) => ({
            id: r.id,
            projectId: r.project_id || projectId,
            instrument: r.instrument,
            direction: (r.direction || 'Buy') as Direction,
            lots: Number(r.lots || 1),
            entryPrice: Number(r.entry_price || 0),
            exitPrice: Number(r.exit_price || 0),
            entryDate: String(r.entry_date || '').trim().split(/[T ]+/)[0],
            entryTime: r.entry_time || '09:30',
            exitDate: String(r.exit_date || r.entry_date || '').trim().split(/[T ]+/)[0],
            exitTime: r.exit_time || '15:30',
            pnl: Number(r.pnl || 0),
            commission: Number(r.commission || 0),
            swap: Number(r.swap || 0),
            stopLoss: r.stop_loss,
            takeProfit: r.take_profit,
            riskR: r.risk_r,
            returnR: r.return_r,
            session: r.session || 'Asian (Tokyo & Sydney)',
            followedPlan:
              r.plan_name && r.plan_name !== 'DhanHQ Execution' && r.plan_name !== 'DhanHQ Live Trade'
                ? (r.followed_plan ?? false)
                : false,
            planName:
              r.plan_name === 'DhanHQ Execution' || r.plan_name === 'DhanHQ Live Trade'
                ? ''
                : r.plan_name || '',
            confluences: Array.isArray(r.confluences) ? r.confluences : [],
            mistakes: Array.isArray(r.mistakes) ? r.mistakes : [],
            notes: typeof r.notes === 'string' && !r.notes.trim().startsWith('Dhan execution order #') ? r.notes : '',
            chartHtf: r.chart_htf,
            chartMtf: r.chart_mtf,
            chartLtf: r.chart_ltf,
            source: r.source || 'auto',
          }));

          if (typeof window !== 'undefined') {
            const localTrades = getLocalTrades();
            const localById = new Map(localTrades.map((trade) => [trade.id, trade]));
            for (const trade of cachedTrades) {
              const local = localById.get(trade.id);
              if (local?.securityId) {
                trade.securityId = local.securityId;
                trade.exchangeSegment = local.exchangeSegment;
              }
            }
            const cleanedCache = cachedTrades.filter((t) => !String(t.id || '').includes('_test'));
            const prevRaw = localStorage.getItem('kortix_trading_journal_trades_v2');
            if (stableTradesChanged(prevRaw, cleanedCache)) {
              localStorage.setItem(
                'kortix_trading_journal_trades_v2',
                JSON.stringify(cleanedCache)
              );
              window.dispatchEvent(
                new CustomEvent('trading-journal-updated', { detail: cleanedCache })
              );
            }
            void autoCaptureJournalCharts(cleanedCache);
            // No background auto-reconcile against Dhan API here.
            // The WebSocket handles live order/trade events; Supabase is the source of truth.
            // Auto-reconciling on a timer causes the calendar to blank when the token expires.
          }

          return {
            syncedCount: cachedTrades.filter((t) => !String(t.id || '').includes('_test')).length,
            trades: cachedTrades.filter((t) => !String(t.id || '').includes('_test')),
          };
        }
      } catch (err) {
        console.warn('Failed to load trades from Supabase cache, fallback to Dhan API:', err);
      }
    }

    // 2. Fetch all trades and funds concurrently from Dhan API (authenticated via httpOnly cookie)
    const [allTradesRes, fundsRes] = await Promise.all([
      fetch('/api/dhan?action=all_trades', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch('/api/dhan?action=funds', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ data: {} })),
    ]);

    const executions = Array.isArray(allTradesRes?.data) ? allTradesRes.data : [];

    // If Dhan returned 0 executions (e.g. 24h token expired or disconnected), hydrate from Supabase!
    if (executions.length === 0) {
      const supaFallback = await fetch('/api/journal/supabase', { cache: 'no-store' })
        .then((r) => r.json())
        .catch(() => null);
      if (supaFallback?.ok && Array.isArray(supaFallback.data) && supaFallback.data.length > 0) {
        const hydrated: JournalTrade[] = supaFallback.data
          .filter((r: any) => !String(r.id || '').includes('_test'))
          .map((r: any) => ({
            id: r.id,
            projectId: r.project_id || projectId,
            instrument: r.instrument,
            direction: (r.direction || 'Buy') as Direction,
            lots: Number(r.lots || 1),
            entryPrice: Number(r.entry_price || 0),
            exitPrice: Number(r.exit_price || 0),
            entryDate: String(r.entry_date || '').trim().split(/[T ]+/)[0],
            entryTime: r.entry_time || '09:30',
            exitDate: String(r.exit_date || r.entry_date || '').trim().split(/[T ]+/)[0],
            exitTime: r.exit_time || '15:30',
            pnl: Number(r.pnl || 0),
            commission: Number(r.commission || 0),
            swap: Number(r.swap || 0),
            stopLoss: r.stop_loss,
            takeProfit: r.take_profit,
            riskR: r.risk_r,
            returnR: r.return_r,
            session: r.session || 'Asian (Tokyo & Sydney)',
            followedPlan:
              r.plan_name && r.plan_name !== 'DhanHQ Execution' && r.plan_name !== 'DhanHQ Live Trade'
                ? (r.followed_plan ?? false)
                : false,
            planName:
              r.plan_name === 'DhanHQ Execution' || r.plan_name === 'DhanHQ Live Trade'
                ? ''
                : r.plan_name || '',
            confluences: Array.isArray(r.confluences) ? r.confluences : [],
            mistakes: Array.isArray(r.mistakes) ? r.mistakes : [],
            notes: typeof r.notes === 'string' && !r.notes.trim().startsWith('Dhan execution order #') ? r.notes : '',
            chartHtf: r.chart_htf,
            chartMtf: r.chart_mtf,
            chartLtf: r.chart_ltf,
            source: r.source || 'auto',
          }));
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('kortix_trading_journal_trades_v2', JSON.stringify(hydrated));
          } catch {
            try {
              const slim = hydrated.map(({ chartHtf: _h, chartMtf: _m, chartLtf: _l, ...rest }) => rest);
              localStorage.setItem('kortix_trading_journal_trades_v2', JSON.stringify(slim));
            } catch {
              // Ignore if storage quota is completely exhausted
            }
          }
          window.dispatchEvent(new CustomEvent('trading-journal-updated', { detail: hydrated }));
        }
        return { syncedCount: hydrated.length, trades: hydrated };
      }
    }

    // 3. Fetch existing trades from local storage
    const allLocal = getLocalTrades();
    const currentTrades = allLocal.filter(
      (t) => t.source === 'auto' || t.id.startsWith('dhan_')
    );
    const manualTrades = allLocal.filter(
      (t) => t.source !== 'auto' && !t.id.startsWith('dhan_')
    );

    // 4. Match round-trip trades
    const matchedTrades = matchDhanExecutions(executions, currentTrades, projectId);
    const combinedTrades = [...matchedTrades, ...manualTrades];

    // 5. Save to localStorage and persist to Supabase
    // Guard: never overwrite existing local trades with an empty result — Dhan API
    // returns 0 trades when the token has just expired; that would blank the journal.
    const existingRaw = typeof window !== 'undefined' ? localStorage.getItem('kortix_trading_journal_trades_v2') : null;
    const existingCount = existingRaw ? (() => { try { const p = JSON.parse(existingRaw); return Array.isArray(p) ? p.length : 0; } catch { return 0; } })() : 0;
    const shouldWrite = combinedTrades.length > 0 || existingCount === 0;

    if (typeof window !== 'undefined' && shouldWrite) {
      try {
        localStorage.setItem('kortix_trading_journal_trades_v2', JSON.stringify(combinedTrades));
      } catch {
        // QuotaExceededError: strip inline base64 data URLs and retry so sync never crashes
        try {
          const compactTrades = combinedTrades.map((t) => {
            const copy = { ...t } as Record<string, unknown>;
            for (const key of ['screenshotUrl', 'htfChartUrl', 'mtfChartUrl', 'ltfChartUrl']) {
              if (typeof copy[key] === 'string' && (copy[key] as string).startsWith('data:')) {
                delete copy[key];
              }
            }
            return copy;
          });
          localStorage.setItem('kortix_trading_journal_trades_v2', JSON.stringify(compactTrades));
        } catch {
          // Ignore if storage is still full
        }
      }

      const avail = Number(fundsRes?.data?.availabelBalance || fundsRes?.data?.sodLimit || 0);
      if (avail > 0) {
        try {
          localStorage.setItem('kortix_trading_dhan_funds', JSON.stringify(fundsRes.data));
        } catch {}
      }

      window.dispatchEvent(new CustomEvent('trading-journal-updated', { detail: combinedTrades }));

      // Persist to Supabase database ONLY when we actually have matched Dhan trades
      // (never wipe Supabase auto trades if Dhan returned 0 trades while disconnected)
      if (matchedTrades.length > 0) {
        try {
          fetch('/api/journal/supabase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ trades: matchedTrades, replaceAuto: true, preserveCharts: true }),
          }).catch((err) => console.warn('Supabase journal async persist error:', err));
        } catch { }
      }

      // Background auto-capture of durable 1H (HTF), 15m (MTF), and 1m (LTF)
      // chart files for Dhan trades.
      void autoCaptureJournalCharts(matchedTrades);
    }

    return {
      syncedCount: matchedTrades.length,
      trades: matchedTrades,
    };
  } catch (error) {
    console.error('Error syncing Dhan trades to journal:', error);
    return {
      syncedCount: 0,
      trades: getLocalTrades(),
    };
  }
}

/**
 * Reset old mock trades and start fresh with real Dhan data
 */
export function clearMockTrades(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('kortix_trading_journal_trades_v2');
    window.dispatchEvent(new CustomEvent('trading-journal-updated', { detail: [] }));
  } catch { }
}

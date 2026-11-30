const CANONICAL_INSTRUMENTS: Record<string, string> = {
  CENTRALBK: 'CENTRAL BANK OF INDIA',
  'CENTRAL BANK': 'CENTRAL BANK OF INDIA',
  'CENTRAL BANK OF INDIA': 'CENTRAL BANK OF INDIA',
  IOB: 'INDIAN OVERSEAS BANK',
  'INDIAN OVERSEAS BANK': 'INDIAN OVERSEAS BANK',
  IDEA: 'VODAFONE IDEA',
  'VODAFONE IDEA': 'VODAFONE IDEA',
  UCOBANK: 'UCO BANK',
  'UCO BANK': 'UCO BANK',
  YESBANK: 'YES BANK',
  'YES BANK': 'YES BANK',
  MAHABANK: 'BANK OF MAHARASHTRA',
  'BANK OF MAHARASHTRA': 'BANK OF MAHARASHTRA',
  UNIONBANK: 'UNION BANK OF INDIA',
  'UNION BANK OF INDIA': 'UNION BANK OF INDIA',
  BANKBARODA: 'BANK OF BARODA',
  'BANK OF BARODA': 'BANK OF BARODA',
  CANBK: 'CANARA BANK',
  'CANARA BANK': 'CANARA BANK',
  PNB: 'PUNJAB NATIONAL BANK',
  'PUNJAB NATIONAL BANK': 'PUNJAB NATIONAL BANK',
  SBIN: 'STATE BANK OF INDIA',
  'STATE BANK OF INDIA': 'STATE BANK OF INDIA',
  HDFCBANK: 'HDFC BANK',
  'HDFC BANK': 'HDFC BANK',
  ICICIBANK: 'ICICI BANK',
  'ICICI BANK': 'ICICI BANK',
  AXISBANK: 'AXIS BANK',
  'AXIS BANK': 'AXIS BANK',
};

/**
 * Normalizes exchange tickers and full company names (e.g. CENTRALBK and
 * CENTRAL BANK OF INDIA) into a single canonical instrument label.
 */
export function normalizeInstrumentName(raw?: string): string {
  const cleaned = (raw || '')
    .trim()
    .toUpperCase()
    .replace(/^(NSE|BSE|NFO|MCX):/, '')
    .replace(/-(EQ|BE|BL|SM|BZ)$/, '')
    .replace(/\s+(LIMITED|LTD\.?)$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'UNKNOWN';
  return CANONICAL_INSTRUMENTS[cleaned] ?? cleaned;
}

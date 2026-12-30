import fs from 'node:fs';
import path from 'node:path';

const velaDist = path.resolve(process.cwd(), 'vendor', 'vela', 'dist');
const chunkUi = fs.readFileSync(path.join(velaDist, 'chunk-IUABPQD6.js'), 'utf8');
const chunkModel = fs.readFileSync(path.join(velaDist, 'chunk-Q6NMVJW2.js'), 'utf8');

const chunkFmt = fs.readFileSync(path.join(velaDist, 'chunk-QFAGOXE7.js'), 'utf8');

const checks = [
  ['chunk-IUABPQD6.js', chunkUi, 'Closed lock shackle', 'M11 12.5V9a3 3 0 0 1 6 0v3.5'],
  ['chunk-IUABPQD6.js', chunkUi, 'Dark lock active pill', ".vela-dpop-btn[data-lock='1'][data-active='1']{background:#1f1f1f"],
  ['chunk-IUABPQD6.js', chunkUi, 'Uniform Fib font stack', 'const fibFontFamily ='],
  ['chunk-IUABPQD6.js', chunkUi, 'Fib Trendline canvas painter', 'd instanceof FibLevels && d.showTrendline !== false'],
  ['chunk-IUABPQD6.js', chunkUi, 'Fib Extend multi-checkbox', 'Extend lines left'],
  ['chunk-IUABPQD6.js', chunkUi, 'Coordinates #N (price, bar)', '#${n + 1} (price, bar)'],
  ['chunk-IUABPQD6.js', chunkUi, 'Legend Source code {} button', 'tv-open-pine-editor'],
  ['chunk-IUABPQD6.js', chunkUi, 'TradingView bold major time ticks', 'ctx.font = tick.major ? boldFont : baseFont;'],
  ['chunk-IUABPQD6.js', chunkUi, 'TradingView lightweight-charts candle geometry', 'function optimalTvCandleBodyDev(barSpacing, dpr)'],
  ['chunk-QFAGOXE7.js', chunkFmt, 'TradingView day-number / month tick format', 'if (unit === "day" && day === 1) return month;'],
  ['chunk-Q6NMVJW2.js', chunkModel, 'FibLevels persisted props', 'showTrendline: this.showTrendline'],
];

const missing = checks.filter(([, src, , needle]) => !src.includes(needle));
if (missing.length > 0) {
  console.error('Missing Vela vendor patches:');
  for (const [file, , name] of missing) console.error(`  - [${file}] ${name}`);
  process.exit(1);
}
console.log(`All ${checks.length} Vela vendor patches verified intact.`);

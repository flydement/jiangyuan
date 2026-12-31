import { createGame } from '../src/engine/state';
import { botDay } from './bot';

const seeds = [1, 2, 3, 42, 777, 2026];
const careless = process.argv.includes('--careless');
const grow = process.argv.includes('--grow');
for (const seed of seeds) {
  const s = createGame(seed);
  const cashByMonth: number[] = [];
  let minCash = Infinity;
  while (!s.ending && s.day < 360) {
    botDay(s, { careless, grow });
    minCash = Math.min(minCash, s.cash);
    if (s.day % 30 === 0) cashByMonth.push(Math.round(s.cash / 1000));
  }
  const avg = s.stats.soldQty ? (s.stats.soldStarSum / s.stats.soldQty).toFixed(2) : '-';
  console.log(
    `seed ${seed}: day ${s.day} ending=${s.ending?.title ?? '-'} cash(k)=${cashByMonth.join(',')} min=${Math.round(minCash)} ` +
      `rev=${Math.round(s.stats.revenue)} pressed=${s.stats.pressed} lost=${s.stats.lost} avg★=${avg} rep=${Math.round(s.reputation)} vats=${s.vats.filter((v) => v.status !== 'broken').length} loan=${s.loan}`,
  );
  if (s.reports.length) console.log('  月营收(k):', s.reports.map((r) => Math.round(r.revenue / 1000)).join(','));
}

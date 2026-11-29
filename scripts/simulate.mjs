// Seeded traffic simulator for the report_style experiment.
// Every simulated patient goes through Flagsmith for real: identify, exposure, events.
// IDs are prefixed sim<seed>_ so simulated traffic is easy to filter and to declare.
// Usage: npm run simulate -- --n 600 --seed 42 [--dry]
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createFlagsmithInstance } from '@flagsmith/flagsmith/isomorphic';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const N = Number(arg('n', 600));
const SEED = Number(arg('seed', 42));
const DRY = process.argv.includes('--dry'); // --dry: no network, just shows the planned split
const BATCH = 25;

// Declared ground truth (also written in EXPERIMENT.md and the README).
const P_BOOK = { plain: 0.20, Explained: 0.26 }; // +30% relative lift for Explained
const P_URGENT = 0.08; // same in both arms: the guardrail should stay flat

// mulberry32: tiny seeded random generator, so a run can be repeated exactly.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rand = rng(SEED);

const key = process.env.VITE_FLAGSMITH_ENVIRONMENT_ID;
if (!key && !DRY) { console.error('VITE_FLAGSMITH_ENVIRONMENT_ID is not set in .env'); process.exit(1); }

const ledger = { seed: SEED, n: N, startedAt: new Date().toISOString(), arms: {} };
const bump = (arm, field) => { ledger.arms[arm] ??= { exposures: 0, doctor_booked: 0, urgent_care_opened: 0 }; ledger.arms[arm][field]++; };

async function patient(i) {
  const id = `sim${SEED}_${i}`;
  const rBook = rand(), rUrgent = rand(), rArm = rand(); // draw in a fixed order so runs are reproducible
  if (DRY) {
    const arm = rArm < 0.5 ? 'plain' : 'Explained';
    bump(arm, 'exposures'); if (rBook < P_BOOK[arm]) bump(arm, 'doctor_booked'); if (rUrgent < P_URGENT) bump(arm, 'urgent_care_opened');
    return;
  }
  const fs = createFlagsmithInstance();
  await fs.init({ environmentID: key, identity: id, enableEvents: true, cacheFlags: false });
  const flag = fs.getExperimentFlag('report_style'); // records the exposure
  const arm = flag?.value === 'Explained' ? 'Explained' : 'plain';
  bump(arm, 'exposures');
  if (rBook < P_BOOK[arm]) { fs.trackEvent('doctor_booked'); bump(arm, 'doctor_booked'); }
  if (rUrgent < P_URGENT) { fs.trackEvent('urgent_care_opened'); bump(arm, 'urgent_care_opened'); }
  await fs.flushEvents();
  await fs.close(5000);
}

for (let start = 0; start < N; start += BATCH) {
  const ids = Array.from({ length: Math.min(BATCH, N - start) }, (_, k) => start + k + 1);
  const out = await Promise.allSettled(ids.map(patient));
  const failed = out.filter((o) => o.status === 'rejected');
  if (failed.length) console.warn(`batch ${start + 1}-${start + ids.length}: ${failed.length} failed (${failed[0].reason?.message || failed[0].reason})`);
  process.stdout.write(`\r${Math.min(start + BATCH, N)}/${N} patients`);
}
console.log();

ledger.finishedAt = new Date().toISOString();
mkdirSync('results', { recursive: true });
const file = `results/sim-ledger-${SEED}${DRY ? '-dry' : ''}.json`;
writeFileSync(file, JSON.stringify(ledger, null, 2));

const total = Object.values(ledger.arms).reduce((s, a) => s + a.exposures, 0);
for (const [arm, a] of Object.entries(ledger.arms)) {
  console.log(`${arm.padEnd(10)} exposures ${String(a.exposures).padStart(4)} (${((100 * a.exposures) / total).toFixed(1)}%)  booked ${a.doctor_booked} (${((100 * a.doctor_booked) / a.exposures).toFixed(1)}%)  urgent ${a.urgent_care_opened}`);
}
const share = (ledger.arms.plain?.exposures || 0) / total;
if (share < 0.45 || share > 0.55) console.warn('WARNING: split is outside 45-55%. Possible sample ratio mismatch (SRM).');
console.log(`Ledger written to ${file}`);

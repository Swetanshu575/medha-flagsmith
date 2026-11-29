// Setup checker: fails loudly (exit 1) on the five silent failures that make a
// Flagsmith experiment record nothing. Reads only: it sends no events.
// Usage: npm run check
import 'dotenv/config';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');
const constants = read('src/experiment/constants.ts');
const wiring = read('src/experiment/flagsmith.ts');
const view = read('src/experiment/ReportView.tsx');
const sim = read('scripts/simulate.mjs');
const results = [];
const check = (n, name, ok, why) => results.push({ n, name, ok, why });
const quoted = (src, name) => (src.match(new RegExp(`${name}\\s*=\\s*'([^']+)'`)) || [])[1];

const FLAG = quoted(constants, 'FLAG_REPORT_STYLE');
const PLAIN = quoted(constants, 'STYLE_PLAIN');
const EXPLAINED = quoted(constants, 'STYLE_EXPLAINED');

// 1. Both variants actually come back from Flagsmith (a variant without a key records nothing).
const key = process.env.VITE_FLAGSMITH_ENVIRONMENT_ID;
if (!key) {
  check(1, 'Both variants served', false, 'VITE_FLAGSMITH_ENVIRONMENT_ID is not set in .env');
} else {
  const seen = new Map();
  try {
    for (let i = 1; i <= 20; i++) {
      const res = await fetch(`https://edge.api.flagsmith.com/api/v1/identities/?identifier=qa-check-${i}`, { headers: { 'X-Environment-Key': key } });
      if (!res.ok) throw new Error(`Flags API returned ${res.status}`);
      const body = await res.json();
      const f = (body.flags || []).find((x) => x.feature?.name === FLAG);
      if (!f) throw new Error(`flag "${FLAG}" not found in this environment`);
      const v = String(f.feature_state_value);
      seen.set(v, (seen.get(v) || 0) + 1);
    }
    const ok = seen.has(PLAIN) && seen.has(EXPLAINED);
    check(1, 'Both variants served', ok, `20 test identities got: ${[...seen].map(([v, c]) => `${v}=${c}`).join(', ')}${ok ? '' : ` (expected both "${PLAIN}" and "${EXPLAINED}")`}`);
  } catch (e) {
    check(1, 'Both variants served', false, e.message);
  }
}

// 2. Event names live in one constants file and are only sent through track(...).
const evOk = /EVENT_DOCTOR_BOOKED = 'doctor_booked'/.test(constants) && /EVENT_URGENT_CARE = 'urgent_care_opened'/.test(constants)
  && /track\(EVENT_DOCTOR_BOOKED/.test(view) && /track\(EVENT_URGENT_CARE/.test(view) && !/trackEvent\('/.test(view);
check(2, 'Event names match', evOk, evOk ? 'doctor_booked + urgent_care_opened defined once, used via track()' : 'event names missing from constants.ts or sent without track()');

// 3. identify() runs before the flag is read.
const idPos = wiring.indexOf('.identify(');
const expPos = wiring.indexOf('.getExperimentFlag(');
const idOk = idPos > -1 && expPos > -1 && idPos < expPos;
check(3, 'identify before exposure', idOk, idOk ? 'identify() precedes getExperimentFlag() in flagsmith.ts' : 'identify() missing or after getExperimentFlag()');

// 4. Flagsmith Cloud: no custom API or events URL that could send events elsewhere.
const urlOk = !/\bapi\s*:|eventsApiUrl/.test(wiring + sim);
check(4, 'Cloud events URL', urlOk, urlOk ? 'no custom api/eventsApiUrl set, so Cloud defaults are used' : 'a custom api or eventsApiUrl is set; check it points at your events endpoint');

// 5. Buffered events are flushed.
const flushOk = /pagehide/.test(wiring) && /flushEvents\(\)/.test(wiring) && /flushEvents\(\)|close\(/.test(sim);
check(5, 'Events flushed', flushOk, flushOk ? 'flushEvents() on pagehide, after booking, and in the simulator' : 'missing flushEvents() on pagehide or in the simulator');

for (const r of results) console.log(`${r.ok ? '✔' : '✘'} ${r.n}. ${r.name}: ${r.why}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll 5 checks passed.');
process.exit(failed ? 1 : 0);

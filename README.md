# Medha × Flagsmith: does explaining a medical AI make patients act on it?

**Patients ignore AI health advice they don't trust. Medha, a Hinglish AI health companion, uses Flagsmith Experimentation to test whether showing the AI's reasoning and confidence on a consultation report makes more patients book a doctor, without scaring them away from urgent care.**

Toggle Wars · WeMakeDevs × Flagsmith · November 2026 · **Track 01: Test Something Real**

**Demo video:** https://drive.google.com/file/d/15k4dr59y8QPAsiT171N3HIk6qg2YTIey/view?usp=sharing· **Pre-registration:** [EXPERIMENT.md](EXPERIMENT.md) · **About the app:** [docs/MEDHA.md](docs/MEDHA.md)

> **Ethics line.** We test how the report is shown, never what medical advice anyone gets. Both versions contain the same concerns, risk signals and care plan. Medha gives health guidance, not a diagnosis. Doctor booking in this demo is simulated: no real appointment is made and nothing is stored.

## In 60 seconds

- **The app.** Medha is a Hinglish voice and chat health companion on Gemini. Each voice consultation ends with a report: concerns, risk signals and a care plan.
- **The question.** If the report explains *why* it flagged each risk and *how confident* it is, do patients act on it more?
- **The experiment.** One multivariate flag, `report_style`: `plain` vs `Explained`, split 50/50 by patient identity.
- **The safety twist.** A guardrail metric, `urgent_care_opened`, must not fall. A "winner" that pushes patients away from urgent care doesn't ship.
- **Planned first.** The hypothesis, metrics and decision rule were committed in [EXPERIMENT.md](EXPERIMENT.md) before any traffic was sent.

## The experiment

| | |
| --- | --- |
| Hypothesis | Showing the AI's reasoning and confidence on the consultation report raises the share of users who book a doctor by at least 10%. |
| Flag | `report_style`: `plain` (control) / `Explained` (variant) |
| Unit | Patient identity: a stable `pt_<uuid>` in localStorage |
| Exposure | `getExperimentFlag('report_style')`, fired only when a report is opened, never on page load |
| Primary metric | `doctor_booked`: Occurrence, higher is better |
| Guardrail | `urgent_care_opened`: must not fall |
| Rollout | 100% of identities, 50/50 |
| Decision rule | Ship `Explained` only if chance to win ≥ 95%, no SRM, ≥ 50 identities per arm, and the guardrail is not worse |

**What the `Explained` variant adds:** a "How Dr. AI reached this report" box (number of conversation turns and the specific details captured), and under each risk signal a "Why the AI says this" line plus an "AI confidence (estimate)" badge. The badge reflects how much evidence the AI had (supporting details from the patient's own report, and conversation length), not how serious anything is. No new medical claim is generated.

| Plain | Explained |
| --- | --- |
| ![plain](docs/screenshots/01-report-plain.png) | ![explained](docs/screenshots/02-report-explained.png) |

| Demo booking (no real appointment) | Urgent-care panel (guardrail) |
| --- | --- |
| ![booking](docs/screenshots/03-booking-modal.png) | ![urgent](docs/screenshots/04-urgent-care.png) |

## Results

Simulator ledger (`results/sim-ledger-42.json`), 600 simulated patients:

| Arm | Exposures | Bookings | Booking rate | Urgent-care opens |
| --- | --- | --- | --- | --- |
| plain | 302 (50.3%) | 61 | 20.2% | 21 (7.0%) |
| Explained | 298 (49.7%) | 89 | 29.9% | 19 (6.4%) |

Our own Bayesian check on these counts (Beta(1,1) priors): lift **+48%**, 95% credible interval **+11% to +96%**, chance to win **99.7%**. The split is 50.3 / 49.7, so no sample ratio mismatch. Urgent-care opens are level within noise (6.4% vs 7.0%).

Flagsmith's own results screen:

![Flagsmith results](docs/screenshots/07-results.png)

| Flagsmith Experimentation | plain (control) | Explained |
| --- | --- | --- |
| Exposures | 303 | 298 |
| Booking rate (`doctor_booked`) | 20.5% | 29.9% |
| Lift vs control | baseline | **+46.0%** |
| 95% credible interval | baseline | **+4.7% to +87.2%** |
| Win probability | 1% | **99%** |

601 users enrolled (600 simulated plus one developer test visit), split 303 / 298 (50 / 50), with no SRM warning.

![Exposures](docs/screenshots/07b-exposures.png)

**Verdict under the pre-registered rule: ship `Explained`.** Chance to win 99% (≥ 95% ✔), no SRM ✔, ≥ 50 identities per arm ✔, urgent-care guardrail not worse (6.4% vs 7.0%, within noise) ✔. The experiment is still running in Flagsmith; ending it and serving the winner is a separate, human-approved step.

**Traffic, honestly.** 600 identities were simulated by `scripts/simulate.mjs --seed 42` (IDs `sim42_*`). The simulator's declared ground truth is booking 20% (plain) vs 26% (Explained), a +30% lift, with urgent-care opens at 8% in both arms. The observed +48% is larger than +30% because 600 patients is a small sample: the credible interval is wide and includes +30%. A few further identities came from the developer testing the app in the browser. Every flag evaluation and event went through Flagsmith for real. **This shows the experiment pipeline works end to end. It is not evidence about real patients**, which would need real traffic.

## How Flagsmith is used (take it away and the experiment doesn't exist)

| Feature | Where | What it does here |
| --- | --- | --- |
| Multivariate flag | `report_style` | Picks each patient's report style, with no redeploy |
| Identities | `pt_<uuid>`, `sim42_<n>` | Sticky assignment: a patient always sees the same style |
| Experimentation (beta) | "Explained report vs plain report" | Records exposures; computes Bayesian lift, interval, chance to win and SRM |
| Events | `doctor_booked`, `urgent_care_opened` | Primary metric and guardrail |
| Graceful fallback | `src/experiment/flagsmith.ts` | If Flagsmith is unreachable or the key is missing, patients get the plain report and the app keeps working |

## Quick start

```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY and VITE_FLAGSMITH_ENVIRONMENT_ID
npm run dev            # http://localhost:3000
```

Then open the app and log in (see below).

### Logging in

Medha uses mobile number + OTP. There are no passwords and no other sign-up form.

1. Enter a 10-digit Indian mobile number (or a full `+country` number) and tap **Send code**.
2. Enter the 6-digit code. A new number gets the short onboarding; a returning number opens its saved profile.
3. The login lasts 30 days on that device. **Profile → Log out** ends it.

Where the code comes from:

| Setup | Code is |
| --- | --- |
| Default (`OTP_PROVIDER="dev"`) | Printed in the server terminal. Add `OTP_DEV_SHOW="true"` to also show it on the login screen while testing locally |
| Supabase Phone auth with an SMS provider, `OTP_PROVIDER` removed | Sent by SMS |

Once a number has logged in, its data can only be read with that login's token, so one patient can't open another's profile, chats or reports.

### Saving to Supabase (optional)

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) once in its SQL editor. It creates eight tables (patients, conditions, observations, encounters, adherence, routine charts, profile history, clinical snapshots) with Row Level Security on.
2. Put `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (the `sb_secret_...` key) in `.env`. The secret key stays on the server.
3. Restart. Data is cleaned (units, duplicates, ICD-10 and LOINC codes, contact details removed from chat text) and synced about 20 seconds after each change. **Reports → Sync now** forces it.

Without Supabase, everything still works and is stored locally in `data/medha.db`.

On a deployed server, set the same variables in the host's environment settings, set a long random `OTP_SECRET`, and never set `OTP_DEV_SHOW`.

### Other commands

- `npm run check` runs the silent-failure checks below.
- `npm run simulate -- --n 600 --seed 42` sends simulated traffic. Only run it against your own experiment. Add `--dry` to preview without sending anything.

## Five silent failures we guard against (`npm run check`)

| # | Failure | Our guard |
| --- | --- | --- |
| 1 | A variant without a key records nothing | The checker asks Flagsmith for 20 test identities; both variants must come back |
| 2 | An event-name mismatch is silently ignored | Names live in one constants file and are sent only through `track()` |
| 3 | No identify before the flag read | `identify()` always runs before `getExperimentFlag()` |
| 4 | Events sent to the wrong URL | Cloud defaults; any custom URL is flagged |
| 5 | Buffered events lost when the tab closes | `flushEvents()` on pagehide, right after booking, and in the simulator |

![check](docs/screenshots/08-check-pass.png)

## Repo layout (experiment parts)

| Path | What |
| --- | --- |
| `src/experiment/constants.ts` | Flag, variant and event names, matching Flagsmith exactly |
| `src/experiment/flagsmith.ts` | Patient ID, init, identify, exposure, events, flush |
| `src/experiment/ReportView.tsx` | The two report styles, the demo booking form and the urgent-care panel |
| `src/pages/Reports.tsx` | Where the report is shown |
| `scripts/check-experiment.mjs` | Silent-failure checks |
| `scripts/simulate.mjs` | Seeded traffic simulator |
| `EXPERIMENT.md` | Pre-registration |
| `results/` | Simulator ledgers |
| `docs/MEDHA.md` | The full Medha app documentation |

## Credits

Ideas inspired by public Toggle Wars entries: pre-registration (Preflight), guardrail metrics (ToggleSense) and the silent-failure list (Trial). No code was copied. Built by Swetanshu Prasad for Toggle Wars 2026.

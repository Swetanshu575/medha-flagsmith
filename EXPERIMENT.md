# Experiment pre-registration: Explained report vs plain report

Written and committed **before** any simulated traffic was sent. The git timestamp of this file is the proof.

> **Ethics line.** We test how the report is shown, never what medical advice anyone gets.

| | |
| --- | --- |
| Hypothesis | Showing the AI's reasoning and confidence on the consultation report raises the share of users who book a doctor by at least 10%. |
| Flag | `report_style` (Flagsmith Cloud, project Medical-AI, environment Development) |
| Control | `plain`: the report exactly as before |
| Variant | `Explained`: the same report, plus "Why the AI flagged this" and an estimated confidence badge (Low / Medium / High) for each risk signal |
| What stays identical | Concerns, risk signals, care plan, the Book a doctor button, the urgent-care link and the disclaimer |
| Unit | Patient identity (`pt_<uuid>` in localStorage; `sim42_<n>` for simulated patients) |
| Exposure | `getExperimentFlag('report_style')`, fired once when a consultation report is opened, never on page load |
| Primary metric | `doctor_booked`: Occurrence, higher is better (dummy booking form; no real appointment is made) |
| Guardrail | `urgent_care_opened`: must **not** fall in the variant |
| Rollout | 100% of identities, 50/50 split |

## How "why" and "confidence" are produced

No new medical claims are generated. For each risk signal, the app looks for the patient's own concerns, metrics and lifestyle lines in the same report that share keywords with it. Confidence is **High** with 2 or more supporting lines, **Medium** with 1, **Low** with none. The UI labels it "AI confidence (estimate)".

## Decision rule (fixed in advance)

Ship `Explained` to everyone **only if all four hold**:

1. Chance to win on `doctor_booked` is at least 95%
2. No sample ratio mismatch (SRM) warning
3. At least 50 identities per arm
4. `urgent_care_opened` is not worse in `Explained`

Otherwise keep `plain` and report the result honestly, including "not enough data".

## Traffic

- **Simulated:** `npm run simulate -- --n 600 --seed 42`. IDs `sim42_1` … `sim42_600`. Declared ground truth: booking 20% (plain) vs 26% (Explained), a +30% relative lift; urgent-care opens 8% in both arms. Each simulated patient goes through Flagsmith for real (identify, exposure, events). Counts are saved to `results/sim-ledger-42.json` to compare with Flagsmith's results.
- **Real:** any visitors who open a report, with `pt_` IDs.

The README states how much of the final data was simulated.

## Amendment (29 Nov 2026, after the simulator run)

While taking screenshots we found that every saved report's risk signals are placeholders ("No urgent red-flag symptoms captured"), so the original keyword-matching rule made `Explained` look identical to `plain`. We changed the presentation only:

- `Explained` now also shows a "How Dr. AI reached this report" box: the number of conversation turns and the specific details captured.
- Confidence now counts the supporting details plus conversation length (4+ turns adds 1, 8+ adds 2): High at 3 or more, Medium at 1–2, Low at 0. It describes how much evidence the AI had, not how serious anything is.

Hypothesis, metrics, decision rule and traffic are unchanged. The simulated patients never render the screen, so the results above are not affected. For real patients, this change applies from now on.

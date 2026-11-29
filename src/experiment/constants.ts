// Single source of truth for the Flagsmith experiment.
// These strings must match Flagsmith exactly (case-sensitive).
export const FLAG_REPORT_STYLE = 'report_style';
export const STYLE_PLAIN = 'plain';
export const STYLE_EXPLAINED = 'Explained'; // capital E, as set in Flagsmith. Do not "fix" it.
export const EVENT_DOCTOR_BOOKED = 'doctor_booked'; // primary metric
export const EVENT_URGENT_CARE = 'urgent_care_opened'; // guardrail: must not fall
export type ReportStyle = typeof STYLE_PLAIN | typeof STYLE_EXPLAINED;

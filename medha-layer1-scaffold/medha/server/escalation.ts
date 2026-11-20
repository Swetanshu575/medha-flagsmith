import type { ConsultationReport, Escalation } from '../shared/types';

/**
 * PLACEHOLDER RULES - must be reviewed and replaced by a qualified clinician before real patients use this.
 * Deliberately conservative: when in doubt, tell the person to see a doctor.
 * Only the patient's own words are checked.
 */
const URGENT_RULES: Array<{ reason: string; pattern: RegExp }> = [
  { reason: 'Chest pain or pressure', pattern: /chest (pain|pressure|tightness)|seene (mein|me) dard|heart attack/i },
  { reason: 'Severe breathlessness', pattern: /can'?t breathe|cannot breathe|short(ness)? of breath|saans (nahi|phool)|breathless/i },
  { reason: 'Fainting or loss of consciousness', pattern: /faint|passed out|blacked out|behosh/i },
  { reason: 'Possible stroke signs', pattern: /face (droop|drooping)|slurred speech|one side (is )?(weak|numb)|sudden (weakness|numbness)/i },
  { reason: 'Heavy bleeding or blood in vomit/stool', pattern: /vomit(ing)? blood|blood in (my )?(stool|vomit|urine)|heavy bleeding|khoon (ki ulti|aa raha)/i },
  { reason: 'Thoughts of self-harm', pattern: /kill myself|end my life|suicid|want to die|don'?t want to live|jaan dena/i },
  { reason: 'Very high sugar with symptoms', pattern: /sugar.{0,20}(400|500)|glucose.{0,20}(400|500)/i },
];

export function evaluateEscalation(report: ConsultationReport): Escalation {
  const patientText = report.transcript
    .filter((t) => t.role === 'patient')
    .map((t) => t.text)
    .join(' \n ');
  const reasons = URGENT_RULES.filter((r) => r.pattern.test(patientText)).map((r) => r.reason);
  return reasons.length ? { level: 'urgent', reasons } : { level: 'none', reasons: [] };
}

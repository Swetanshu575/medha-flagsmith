// PLACEHOLDER LIST - the full condition list is still an open question in the spec.
export interface ConditionOption {
  id: string;
  label: string;
  group: 'routine' | 'chronic';
}

export const CONDITIONS: ConditionOption[] = [
  { id: 'thyroid', label: 'Thyroid', group: 'routine' },
  { id: 'diabetes', label: 'Diabetes / blood sugar', group: 'routine' },
  { id: 'fatty-liver', label: 'Fatty liver', group: 'routine' },
  { id: 'cholesterol', label: 'Cholesterol', group: 'routine' },
  { id: 'sleep', label: 'Sleep problems', group: 'routine' },
  { id: 'habits', label: 'Habits I want to quit', group: 'routine' },
  { id: 'blood-pressure', label: 'Blood pressure', group: 'chronic' },
  { id: 'joint-pain', label: 'Joint pain / arthritis', group: 'chronic' },
  { id: 'pcos', label: 'PCOS / hormonal', group: 'chronic' },
];

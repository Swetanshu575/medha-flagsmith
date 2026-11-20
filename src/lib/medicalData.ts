// ─── Disease/Condition Catalog ─────────────────────────

export interface ConditionInfo {
  key: string;
  label: string;
  labelHi: string;
  emoji: string;
  color: string;
  colorLight: string;
  category: 'chronic' | 'lifestyle' | 'mental' | 'pain' | 'other';
  description: string;
}

export const CONDITIONS_CATALOG: ConditionInfo[] = [
  {
    key: 'diabetes',
    label: 'Diabetes',
    labelHi: 'मधुमेह',
    emoji: '🩸',
    color: '#C53D3D',
    colorLight: '#FDEAEA',
    category: 'chronic',
    description: 'Blood sugar management & pancreatic health',
  },
  {
    key: 'thyroid',
    label: 'Thyroid',
    labelHi: 'थायराइड',
    emoji: '🦋',
    color: '#5B8FB9',
    colorLight: '#EBF3FA',
    category: 'chronic',
    description: 'Thyroid hormone imbalance — hypo or hyper',
  },
  {
    key: 'fatty_liver',
    label: 'Fatty Liver',
    labelHi: 'फैटी लिवर',
    emoji: '💛',
    color: '#C9A227',
    colorLight: '#FFF8E1',
    category: 'chronic',
    description: 'Liver fat accumulation & hepatic health',
  },
  {
    key: 'cholesterol',
    label: 'Cholesterol',
    labelHi: 'कोलेस्ट्रॉल',
    emoji: '❤️‍🩹',
    color: '#E06C75',
    colorLight: '#FFF0F0',
    category: 'chronic',
    description: 'High LDL, triglycerides & heart health',
  },
  {
    key: 'sleep',
    label: 'Sleep Disorder',
    labelHi: 'नींद की समस्या',
    emoji: '😴',
    color: '#6C5B8E',
    colorLight: '#F3F0FA',
    category: 'lifestyle',
    description: 'Insomnia, irregular sleep patterns',
  },
  {
    key: 'stress',
    label: 'Stress / Anxiety',
    labelHi: 'तनाव / चिंता',
    emoji: '💆',
    color: '#3D8B84',
    colorLight: '#E8F6F5',
    category: 'mental',
    description: 'Mental health, anxiety & stress management',
  },
  {
    key: 'weight',
    label: 'Weight Management',
    labelHi: 'वज़न प्रबंधन',
    emoji: '⚖️',
    color: '#D4762C',
    colorLight: '#FFF3E8',
    category: 'lifestyle',
    description: 'Weight loss, obesity, BMI management',
  },
  {
    key: 'digestion',
    label: 'Digestive Issues',
    labelHi: 'पाचन समस्या',
    emoji: '🫃',
    color: '#8B7355',
    colorLight: '#F5F0E8',
    category: 'lifestyle',
    description: 'Bloating, acidity, gas, IBS',
  },
  {
    key: 'breathing',
    label: 'Breathing Issues',
    labelHi: 'साँस की समस्या',
    emoji: '🫁',
    color: '#6BA3D6',
    colorLight: '#EBF5FF',
    category: 'chronic',
    description: 'Asthma, shortness of breath, respiratory',
  },
  {
    key: 'joint_pain',
    label: 'Joint Pain',
    labelHi: 'जोड़ों का दर्द',
    emoji: '🦴',
    color: '#8B6F47',
    colorLight: '#F5EDE0',
    category: 'pain',
    description: 'Arthritis, knee pain, body aches',
  },
  {
    key: 'skin',
    label: 'Skin Problems',
    labelHi: 'त्वचा समस्या',
    emoji: '🧴',
    color: '#D4A07A',
    colorLight: '#FFF5ED',
    category: 'other',
    description: 'Eczema, acne, skin allergies',
  },
  {
    key: 'habitual',
    label: 'Habitual Issues',
    labelHi: 'आदत संबंधी',
    emoji: '🔄',
    color: '#7A6E65',
    colorLight: '#F0ECE8',
    category: 'lifestyle',
    description: 'Addictions, bad habits, lifestyle corrections',
  },
  {
    key: 'other',
    label: 'Other',
    labelHi: 'अन्य समस्या',
    emoji: '➕',
    color: '#888888',
    colorLight: '#F5F5F5',
    category: 'other',
    description: 'Tell Medha about your specific concern',
  },
];

// ─── Treatment Track Labels ─────────────────────────────

export const TREATMENT_TRACKS = {
  ayurveda: {
    key: 'ayurveda',
    label: 'Ayurveda & Yoga',
    labelHi: 'आयुर्वेद और योग',
    emoji: '🧘',
    description: 'Natural healing through herbs, diet, yoga & lifestyle',
    color: '#8CB369',
  },
  allopathy: {
    key: 'allopathy',
    label: 'Modern Medicine',
    labelHi: 'आधुनिक चिकित्सा',
    emoji: '💊',
    description: 'Evidence-based pharmaceutical treatment',
    color: '#5B8FB9',
  },
  both: {
    key: 'both',
    label: 'Combined Approach',
    labelHi: 'दोनों तरीके',
    emoji: '🌿💊',
    description: 'Best of both — natural healing + modern science',
    color: '#C9B97A',
  },
} as const;

// ─── Time Slot Labels ─────────────────────────────────

export const TIME_SLOTS = [
  { key: 'early_morning', label: 'Early Morning', labelHi: 'सुबह-सुबह', time: '5:00–7:00', emoji: '🌅' },
  { key: 'morning', label: 'Morning', labelHi: 'सुबह', time: '7:00–9:00', emoji: '☀️' },
  { key: 'mid_morning', label: 'Mid Morning', labelHi: 'दोपहर से पहले', time: '9:00–12:00', emoji: '🌤️' },
  { key: 'afternoon', label: 'Afternoon', labelHi: 'दोपहर', time: '12:00–3:00', emoji: '🌞' },
  { key: 'evening', label: 'Evening', labelHi: 'शाम', time: '3:00–6:00', emoji: '🌇' },
  { key: 'night', label: 'Night', labelHi: 'रात', time: '6:00–10:00', emoji: '🌙' },
  { key: 'bedtime', label: 'Bedtime', labelHi: 'सोने से पहले', time: '10:00+', emoji: '😴' },
];

export type ChatRole = 'patient' | 'doctor';
export type ReportStatus = 'active' | 'ready';
export type Language = 'hinglish' | 'english' | 'hindi';
export type EscalationLevel = 'none' | 'urgent';

export interface Profile {
  name: string;
  age: number;
  language: Language;
}

export interface TranscriptEntry {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: string;
  final: boolean;
}

export interface Escalation {
  level: EscalationLevel;
  reasons: string[];
}

export interface TrackPlan {
  overview: string;
  diet: string[];
  routine: string[];
  exercise: string[];
  cautions: string[];
}

export interface Plan {
  summary: string;
  mechanism: string;
  reassurance: string;
  ayurveda: TrackPlan;
  allopathy: TrackPlan;
}

export interface ConsultationReport {
  id: string;
  title: string;
  status: ReportStatus;
  startedAt: string;
  endedAt?: string;
  profile: Profile;
  condition: string;
  summary: string;
  transcript: TranscriptEntry[];
  escalation: Escalation;
  plan?: Plan;
}

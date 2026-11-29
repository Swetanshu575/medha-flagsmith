-- Medha clinical data store. Paste into Supabase → SQL Editor → Run.
-- The app server writes with the service-role key. Row Level Security is ON
-- with read-own-data policies, so a logged-in patient can only ever see their own rows.

create table if not exists public.patients (
  patient_id text primary key,
  auth_uid uuid,
  phone_e164 text,
  full_name text,
  age int,
  age_band text,
  gender text check (gender in ('male','female','other','unknown')),
  language text,
  care_mode text check (care_mode in ('medical','ayurveda')),
  treatment_preference text,
  prakriti text,
  dominant_doshas text[] default '{}',
  medicines text[] default '{}',
  onboarding_complete boolean default false,
  created_at timestamptz,
  updated_at timestamptz,
  synced_at timestamptz default now()
);
create index if not exists patients_phone_idx on public.patients(phone_e164);
create index if not exists patients_auth_idx on public.patients(auth_uid);

create table if not exists public.patient_conditions (
  patient_id text references public.patients(patient_id) on delete cascade,
  condition_key text,
  label text,
  icd10_code text,
  icd10_text text,
  verification text default 'self_reported',
  primary key (patient_id, condition_key)
);

create table if not exists public.observations (
  id text primary key,
  patient_id text references public.patients(patient_id) on delete cascade,
  metric text not null,
  loinc text,
  label text,
  value numeric not null,
  unit text,
  target_low numeric,
  target_high numeric,
  status text,
  flag text check (flag in ('normal','abnormal','critical')),
  observed_at timestamptz not null,
  source text default 'self_report'
);
create index if not exists observations_patient_time on public.observations(patient_id, metric, observed_at);

create table if not exists public.encounters (
  id text primary key,
  patient_id text references public.patients(patient_id) on delete cascade,
  channel text check (channel in ('chat','voice')),
  care_mode text,
  started_at timestamptz,
  ended_at timestamptz,
  message_count int,
  chief_complaint text,
  symptoms text[] default '{}',
  agents text[] default '{}',
  triage text,
  clinical_summary text,
  transcript jsonb default '[]'
);
create index if not exists encounters_patient_time on public.encounters(patient_id, started_at);

create table if not exists public.daily_adherence (
  patient_id text references public.patients(patient_id) on delete cascade,
  day date,
  plan_items_done int default 0,
  exercises_done int default 0,
  exercise_minutes int default 0,
  primary key (patient_id, day)
);

create table if not exists public.routine_charts (
  id text primary key,
  patient_id text references public.patients(patient_id) on delete cascade,
  care_mode text,
  title text,
  focus text,
  created_at timestamptz,
  rows jsonb,
  chart jsonb
);

create table if not exists public.profile_history (
  id text primary key,
  patient_id text references public.patients(patient_id) on delete cascade,
  care_mode text,
  changed_fields text[] default '{}',
  snapshot jsonb,
  recorded_at timestamptz
);

-- append-only: one row per sync, so the clinical picture is kept over time
create table if not exists public.clinical_snapshots (
  id bigint generated always as identity primary key,
  patient_id text references public.patients(patient_id) on delete cascade,
  generated_at timestamptz,
  care_mode text,
  problem_list text[] default '{}',
  latest_vitals jsonb,
  trends jsonb,
  risk_flags text[] default '{}',
  active_days_30d int,
  exercise_minutes_30d int,
  encounters_total int,
  recurring_symptoms jsonb,
  data_quality jsonb
);
create index if not exists snapshots_patient_time on public.clinical_snapshots(patient_id, generated_at);

-- ─── Row Level Security ─────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['patients','patient_conditions','observations','encounters','daily_adherence','routine_charts','profile_history','clinical_snapshots'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists "own patient row" on public.patients;
create policy "own patient row" on public.patients for select using (auth_uid = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['patient_conditions','observations','encounters','daily_adherence','routine_charts','profile_history','clinical_snapshots'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for select using (patient_id in (select patient_id from public.patients where auth_uid = auth.uid()))', t);
  end loop;
end $$;

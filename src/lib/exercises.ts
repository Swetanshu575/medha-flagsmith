// ─── Animated exercise library ──────────────────────────────────────────
// Every exercise is mapped to the conditions it helps, so the daily plan,
// the AI Yoga Guru and the goals all draw from the same source of truth.

import { FLOOR as F, type Frame, type Limb } from './pose';

export type ExerciseCategory = 'yoga' | 'breathing' | 'cardio' | 'strength' | 'relax';

export type Prop =
  | { type: 'mat' }
  | { type: 'chair'; x: number; w: number; seatY: number }
  | { type: 'wall'; x: number };

export interface Exercise {
  id: string;
  name: string;
  nameHi: string;
  sanskrit?: string;
  category: ExerciseCategory;
  level: 'easy' | 'moderate';
  /** recommended practice time in minutes */
  minutes: number;
  /** rounds to complete (if omitted, the timer decides) */
  reps?: number;
  /** condition keys this exercise supports, strongest first */
  conditions: string[];
  /** why this helps, per condition */
  benefits: Record<string, string>;
  /** general benefit shown to everyone */
  summary: string;
  steps: string[];
  caution: string;
  /** steady instruction for very fast rhythms (e.g. Kapalbhati) */
  tempo?: string;
  props: Prop[];
  frames: Frame[];
}

// ─── Pose helpers ──────────────────────────────────────────────────────

const A = (a: number, b: number): Limb => ({ a, b });
const T = (x: number, y: number, bend?: 1 | -1): Limb => ({ to: [x, y], bend });

type P = Partial<Frame>;

const stand = (o: P = {}): Frame => ({
  x: 100, y: 108, torso: 180, head: 180,
  arm1: A(8, 4), arm2: A(-6, -4),
  leg1: T(104, F), leg2: T(97, F),
  d: 1, ...o,
});

const kneel = (x = 92, o: P = {}): Frame => ({
  x, y: 166, torso: 180, head: 180,
  arm1: T(x + 22, 160, -1), arm2: T(x + 19, 161, -1),
  leg1: A(80, -90), leg2: A(84, -90), foot1: -90, foot2: -90,
  d: 1, ...o,
});

const supine = (x = 124, o: P = {}): Frame => ({
  x, y: F, torso: -90, head: -110,
  arm1: A(96, 92), arm2: A(94, 91),
  leg1: A(90, 90), leg2: A(90, 90), foot1: 180, foot2: 178,
  d: 1, ...o,
});

const prone = (o: P = {}): Frame => ({
  x: 84, y: F, torso: 90, head: 100,
  arm1: T(116, F, -1), arm2: T(113, F, -1),
  leg1: A(-90, -90), leg2: A(-88, -90), foot1: -90, foot2: -90,
  d: 1, ...o,
});

const seated = (o: P = {}): Frame => ({
  x: 98, y: 140, torso: 180, head: 180,
  arm1: T(110, 141, -1), arm2: T(108, 142, -1),
  leg1: A(90, 0), leg2: A(88, 0), foot1: 90, foot2: 90,
  d: 1, ...o,
});

const walkFwd = A(35, 125);
const walkBack = A(-35, 50);
const walkMid = A(0, 90);

// ─── Catalog ───────────────────────────────────────────────────────────

export const EXERCISES: Exercise[] = [
  {
    id: 'brisk_walk',
    name: 'Brisk Walk',
    nameHi: 'तेज़ चाल',
    category: 'cardio',
    level: 'easy',
    minutes: 30,
    conditions: ['diabetes', 'fatty_liver', 'cholesterol', 'weight', 'stress', 'sleep', 'other'],
    summary: 'The single most powerful daily habit for metabolic health.',
    benefits: {
      diabetes: 'Working muscles pull sugar out of the blood without extra insulin — a walk can lower post-meal sugar noticeably.',
      fatty_liver: '150 minutes a week helps the liver burn stored fat, even before weight changes.',
      cholesterol: 'Raises good HDL and helps lower triglycerides.',
      weight: 'Burns roughly 120–150 kcal per 30 minutes and protects muscle.',
      stress: 'Rhythmic walking lowers cortisol and clears the mind.',
      sleep: 'Daytime movement builds healthy sleep pressure for the night.',
    },
    steps: [
      'Stand tall, shoulders relaxed, eyes ahead.',
      'Walk at a pace where you can talk but not sing.',
      'Swing your arms bent at 90° to keep the pace up.',
      'Land on the heel, roll through to the toes.',
      'Aim for 30 minutes — two 15-minute walks also count.',
    ],
    caution: 'Stop if you feel chest pain, dizziness or unusual breathlessness. Wear proper footwear if you have diabetes.',
    props: [],
    frames: [
      { x: 100, y: 111, torso: 176, head: 178, arm1: walkBack, arm2: walkFwd, leg1: T(117, F), leg2: T(84, 168), foot1: 110, foot2: 50, d: 0.32, say: 'Brisk pace — swing your arms' },
      { x: 100, y: 107, torso: 176, head: 178, arm1: walkMid, arm2: walkMid, leg1: T(101, F), leg2: T(96, 154), foot1: 90, foot2: 70, d: 0.32, say: 'Brisk pace — swing your arms' },
      { x: 100, y: 111, torso: 176, head: 178, arm1: walkFwd, arm2: walkBack, leg1: T(84, 168), leg2: T(117, F), foot1: 50, foot2: 110, d: 0.32, say: 'Brisk pace — swing your arms' },
      { x: 100, y: 107, torso: 176, head: 178, arm1: walkMid, arm2: walkMid, leg1: T(96, 154), leg2: T(101, F), foot1: 70, foot2: 90, d: 0.32, say: 'Brisk pace — swing your arms' },
    ],
  },
  {
    id: 'tadasana',
    name: 'Palm Tree Stretch',
    nameHi: 'ताड़ासन',
    sanskrit: 'Tadasana',
    category: 'yoga',
    level: 'easy',
    minutes: 3,
    reps: 6,
    conditions: ['weight', 'joint_pain', 'stress', 'breathing', 'other'],
    summary: 'Lengthens the whole spine, improves posture and balance.',
    benefits: {
      weight: 'Gentle full-body activation — a great warm-up before walking.',
      joint_pain: 'Strengthens ankles and calves, improves balance to protect knees.',
      stress: 'The slow inhale-stretch-exhale rhythm calms the nervous system.',
      breathing: 'Opens the rib cage so the lungs can fill more completely.',
    },
    steps: [
      'Stand with feet together, arms by your sides.',
      'Inhale and raise both arms overhead.',
      'Rise onto your toes and stretch upward — hold 3 seconds.',
      'Exhale, lower the heels, then the arms.',
    ],
    caution: 'Skip rising onto toes if you have poor balance — hold a wall or chair.',
    props: [{ type: 'mat' }],
    frames: [
      stand({ d: 0.8, hold: 0.8, breath: 'none', say: 'Stand tall, feet together' }),
      stand({ arm1: A(180, 180), arm2: A(176, 178), d: 2.5, hold: 0.4, breath: 'in', say: 'Inhale — raise arms overhead' }),
      stand({ y: 102, arm1: A(180, 180), arm2: A(176, 178), leg1: T(104, 166), leg2: T(97, 166), foot1: 40, foot2: 40, d: 1.5, hold: 3, breath: 'hold', say: 'Rise on toes — stretch up' }),
      stand({ arm1: A(180, 180), arm2: A(176, 178), d: 1.5, hold: 0.3, breath: 'out', say: 'Heels down slowly' }),
      stand({ d: 2.5, hold: 0.5, breath: 'out', say: 'Exhale — lower the arms' }),
    ],
  },
  {
    id: 'chair_squat',
    name: 'Chair Squat',
    nameHi: 'कुर्सी स्क्वाट',
    sanskrit: 'Utkatasana (modified)',
    category: 'strength',
    level: 'moderate',
    minutes: 4,
    reps: 10,
    conditions: ['diabetes', 'weight', 'fatty_liver', 'joint_pain', 'cholesterol'],
    summary: 'Builds the big leg muscles — your body’s largest sugar sponge.',
    benefits: {
      diabetes: 'Thigh muscles are the biggest glucose consumers; stronger legs mean better insulin sensitivity.',
      weight: 'More muscle raises the calories you burn even at rest.',
      fatty_liver: 'Resistance training reduces liver fat independently of weight loss.',
      joint_pain: 'Strong quadriceps take load off the knee joint (keep it shallow).',
      cholesterol: 'Strength work improves the overall lipid profile.',
    },
    steps: [
      'Stand in front of a chair, feet hip-width apart.',
      'Inhale, push hips back and lower as if to sit — arms forward.',
      'Lightly touch the chair, keep knees behind the toes.',
      'Exhale, press through the heels and stand up.',
    ],
    caution: 'With knee pain, go only halfway down. Keep your back straight.',
    props: [{ type: 'chair', x: 46, w: 44, seatY: 147 }],
    frames: [
      stand({ d: 0.6, hold: 0.6, breath: 'none', say: 'Feet hip-width, chair behind you' }),
      { x: 80, y: 138, torso: 148, head: 165, arm1: A(92, 90), arm2: A(88, 88), leg1: T(104, F), leg2: T(97, F), d: 2.2, hold: 0.6, breath: 'in', say: 'Inhale — sit back slowly' },
      stand({ arm1: A(20, 14), arm2: A(10, 6), d: 1.8, hold: 0.3, breath: 'out', say: 'Exhale — press heels, stand up' }),
    ],
  },
  {
    id: 'bhujangasana',
    name: 'Cobra Pose',
    nameHi: 'भुजंगासन',
    sanskrit: 'Bhujangasana',
    category: 'yoga',
    level: 'easy',
    minutes: 3,
    reps: 5,
    conditions: ['digestion', 'thyroid', 'stress', 'weight', 'breathing'],
    summary: 'Opens the chest and massages the abdominal organs.',
    benefits: {
      digestion: 'Gentle pressure on the abdomen stimulates digestion and relieves gas.',
      thyroid: 'Stretches the front of the neck where the thyroid gland sits, improving circulation.',
      stress: 'Chest opening counters the hunched “stress posture”.',
      weight: 'Tones the back and abdominal muscles.',
      breathing: 'Expands the chest for deeper breaths.',
    },
    steps: [
      'Lie on your belly, palms under your shoulders.',
      'Inhale and slowly lift your head and chest.',
      'Keep elbows slightly bent and hips on the floor — hold 3 breaths.',
      'Exhale and lower down gently.',
    ],
    caution: 'Avoid with recent abdominal surgery, hernia or pregnancy. Never force the back bend.',
    props: [{ type: 'mat' }],
    frames: [
      prone({ torso: 146, head: 168, d: 2.5, hold: 3, breath: 'in', say: 'Inhale — lift your chest gently' }),
      prone({ d: 2.5, hold: 1.2, breath: 'out', say: 'Exhale — lower down slowly' }),
    ],
  },
  {
    id: 'mandukasana',
    name: 'Frog Pose',
    nameHi: 'मण्डूकासन',
    sanskrit: 'Mandukasana',
    category: 'yoga',
    level: 'moderate',
    minutes: 3,
    reps: 5,
    conditions: ['diabetes', 'digestion', 'weight'],
    summary: 'A classic yoga pose for the pancreas and digestion.',
    benefits: {
      diabetes: 'Fists pressing on the abdomen massage the pancreas area; traditionally used to support sugar control.',
      digestion: 'Compresses and releases the abdomen, easing gas and constipation.',
      weight: 'Engages the core and reduces belly bloating.',
    },
    steps: [
      'Sit on your heels (Vajrasana).',
      'Make fists and place them on either side of your navel.',
      'Exhale and bend forward, pressing the fists into the belly.',
      'Hold for 3–5 seconds, inhale and come back up.',
    ],
    caution: 'Practice on an empty stomach. Avoid with ulcers, recent surgery, back injury or pregnancy.',
    props: [{ type: 'mat' }],
    frames: [
      kneel(92, { arm1: T(100, 147, -1), arm2: T(98, 149, -1), d: 2.5, hold: 1, breath: 'in', say: 'Inhale — sit tall, fists at navel' }),
      kneel(92, { torso: 125, head: 115, arm1: T(110, 160, -1), arm2: T(108, 161, -1), d: 3, hold: 3, breath: 'out', say: 'Exhale — fold forward, press belly' }),
    ],
  },
  {
    id: 'vajrasana',
    name: 'Thunderbolt Pose',
    nameHi: 'वज्रासन',
    sanskrit: 'Vajrasana',
    category: 'relax',
    level: 'easy',
    minutes: 5,
    conditions: ['digestion', 'diabetes', 'stress', 'weight'],
    summary: 'The only pose recommended right after meals — aids digestion.',
    benefits: {
      digestion: 'Directs blood flow to the stomach after meals, reducing acidity and bloating.',
      diabetes: 'A calm 5 minutes after meals helps steady post-meal sugar.',
      stress: 'A stable, upright seat for calm breathing.',
      weight: 'Better digestion reduces bloating and cravings.',
    },
    steps: [
      'Kneel and sit back on your heels, big toes touching.',
      'Rest your hands on your thighs, spine straight.',
      'Breathe slowly through the nose for 5 minutes.',
    ],
    caution: 'Place a cushion under the ankles or knees if they hurt. Skip with severe knee pain.',
    props: [{ type: 'mat' }],
    frames: [
      kneel(92, { y: 165, d: 4, breath: 'in', say: 'Breathe in slowly' }),
      kneel(92, { d: 4, breath: 'out', say: 'Breathe out — let digestion settle' }),
    ],
  },
  {
    id: 'anulom_vilom',
    name: 'Alternate Nostril Breathing',
    nameHi: 'अनुलोम-विलोम',
    sanskrit: 'Nadi Shodhana',
    category: 'breathing',
    level: 'easy',
    minutes: 8,
    reps: 8,
    conditions: ['stress', 'sleep', 'breathing', 'cholesterol', 'thyroid', 'diabetes', 'skin', 'habitual', 'other'],
    summary: 'Balances the nervous system; one of the best daily stress relievers.',
    benefits: {
      stress: 'Activates the calming parasympathetic system within minutes.',
      sleep: 'Practised before bed, it quiets racing thoughts.',
      breathing: 'Trains slow, controlled breathing and lung capacity.',
      cholesterol: 'Regular practice helps lower blood pressure and heart rate.',
      thyroid: 'Reduces the stress load that worsens hormonal imbalance.',
      diabetes: 'Lower stress hormones mean steadier blood sugar.',
      skin: 'Stress reduction calms stress-triggered skin flare-ups.',
      habitual: 'A 2-minute round is a powerful way to ride out a craving.',
    },
    steps: [
      'Sit comfortably with a straight spine.',
      'Close the right nostril with the thumb, inhale through the left (4 counts).',
      'Close the left nostril, exhale through the right (4 counts).',
      'Inhale through the right, then close it and exhale through the left.',
      'That is one round. Do 8 rounds.',
    ],
    caution: 'Breathe gently — never strain or hold the breath if you have high BP or heart disease.',
    props: [{ type: 'mat' }],
    frames: [
      kneel(92, { arm1: T(100, 104, -1), d: 4, breath: 'in', say: 'Close right — inhale through left' }),
      kneel(92, { arm1: T(101, 102, -1), d: 4, breath: 'out', say: 'Close left — exhale through right' }),
      kneel(92, { arm1: T(101, 102, -1), d: 4, breath: 'in', say: 'Inhale through right' }),
      kneel(92, { arm1: T(100, 104, -1), d: 4, breath: 'out', say: 'Close right — exhale through left' }),
    ],
  },
  {
    id: 'bhramari',
    name: 'Humming Bee Breath',
    nameHi: 'भ्रामरी',
    sanskrit: 'Bhramari',
    category: 'breathing',
    level: 'easy',
    minutes: 4,
    reps: 6,
    conditions: ['stress', 'sleep', 'thyroid', 'cholesterol', 'habitual'],
    summary: 'The humming vibration instantly soothes an anxious mind.',
    benefits: {
      stress: 'The long humming exhale slows the heart and calms anxiety.',
      sleep: 'A few rounds at bedtime make it easier to fall asleep.',
      thyroid: 'The gentle vibration in the throat region is traditionally used for thyroid health.',
      cholesterol: 'Helps lower blood pressure through deep relaxation.',
      habitual: 'Breaks the stress loop that drives habits.',
    },
    steps: [
      'Sit comfortably, eyes closed.',
      'Place your thumbs on the ear flaps, fingers gently over the eyes.',
      'Inhale deeply through the nose.',
      'Exhale slowly while humming “mmmm” like a bee.',
    ],
    caution: 'Avoid with an active ear infection. Keep the hum soft and comfortable.',
    props: [{ type: 'mat' }],
    frames: [
      kneel(92, { arm1: T(96, 100, -1), arm2: T(95, 101, -1), d: 3, breath: 'in', say: 'Thumbs on ears — inhale deeply' }),
      kneel(92, { arm1: T(96, 100, -1), arm2: T(95, 101, -1), d: 6, breath: 'out', fx: 'hum', say: 'Hum “mmmm” as you exhale' }),
    ],
  },
  {
    id: 'kapalbhati',
    name: 'Skull-Shining Breath',
    nameHi: 'कपालभाति',
    sanskrit: 'Kapalbhati',
    category: 'breathing',
    level: 'moderate',
    minutes: 5,
    reps: 30,
    conditions: ['diabetes', 'weight', 'fatty_liver', 'digestion'],
    summary: 'Active belly-pumping breath that energises and tones the abdomen.',
    benefits: {
      diabetes: 'Strong abdominal contractions stimulate the digestive organs; many practitioners use it for sugar control.',
      weight: 'Engages the core muscles and boosts energy.',
      fatty_liver: 'Massages the liver region and improves abdominal circulation.',
      digestion: 'Relieves constipation and sluggish digestion.',
    },
    tempo: 'Sharp exhale through the nose — pull belly in — about 1 per second',
    steps: [
      'Sit tall with hands on your knees.',
      'Exhale sharply through the nose by snapping the belly in.',
      'Let the inhale happen on its own.',
      'Do 30 pumps, then rest with normal breathing. Repeat 2–3 rounds.',
    ],
    caution: 'Avoid with high BP, heart disease, hernia, recent surgery, pregnancy or during periods. Stop if dizzy.',
    props: [{ type: 'mat' }],
    frames: [
      kneel(92, { y: 167, torso: 177, arm1: T(114, 162, -1), arm2: T(111, 163, -1), d: 0.2, breath: 'out', say: 'Sharp exhale' }),
      kneel(92, { arm1: T(114, 162, -1), arm2: T(111, 163, -1), d: 0.55, breath: 'in', say: 'Passive inhale' }),
    ],
  },
  {
    id: 'setu_bandhasana',
    name: 'Bridge Pose',
    nameHi: 'सेतुबंधासन',
    sanskrit: 'Setu Bandhasana',
    category: 'yoga',
    level: 'easy',
    minutes: 3,
    reps: 6,
    conditions: ['thyroid', 'stress', 'joint_pain', 'digestion', 'weight'],
    summary: 'Strengthens the back and hips; a top pose for thyroid health.',
    benefits: {
      thyroid: 'The chin-to-chest lock gently stimulates the thyroid region and improves blood flow.',
      stress: 'Opens the chest and calms the brain.',
      joint_pain: 'Strengthens glutes and hamstrings to support the knees and lower back.',
      digestion: 'Stretches the abdomen and improves digestion.',
      weight: 'Tones the hips, thighs and core.',
    },
    steps: [
      'Lie on your back, knees bent, feet flat hip-width apart.',
      'Arms by your sides, palms down.',
      'Inhale and lift your hips, pressing feet and arms into the floor.',
      'Hold for 3 breaths, exhale and roll the spine down slowly.',
    ],
    caution: 'Avoid with neck injury. Keep the head still — don’t turn it while lifted.',
    props: [{ type: 'mat' }],
    frames: [
      supine(118, { leg1: T(160, F), leg2: T(156, F), foot1: 90, foot2: 90, d: 2.5, hold: 1, breath: 'out', say: 'Knees bent, feet flat — exhale' }),
      { x: 116, y: 148, torso: -66, head: -100, arm1: T(118, F, 1), arm2: T(116, F, 1), leg1: T(160, F), leg2: T(156, F), foot1: 90, foot2: 90, d: 2.5, hold: 3, breath: 'in', say: 'Inhale — lift your hips' },
    ],
  },
  {
    id: 'viparita_karani',
    name: 'Legs Up the Wall',
    nameHi: 'विपरीत करणी',
    sanskrit: 'Viparita Karani',
    category: 'relax',
    level: 'easy',
    minutes: 5,
    conditions: ['thyroid', 'sleep', 'stress', 'joint_pain'],
    summary: 'A deeply restorative inversion — safe alternative to shoulder stand.',
    benefits: {
      thyroid: 'Gentle inversion improves circulation toward the neck and thyroid without strain.',
      sleep: 'Five minutes before bed signals the body to switch off.',
      stress: 'Lowers heart rate and relaxes the whole nervous system.',
      joint_pain: 'Relieves tired, swollen legs and feet.',
    },
    steps: [
      'Sit sideways next to a wall, then swing your legs up as you lie back.',
      'Rest your arms by your sides, palms up.',
      'Close your eyes and breathe slowly for 5 minutes.',
      'To come out, bend the knees and roll to one side.',
    ],
    caution: 'Avoid with glaucoma, uncontrolled high BP or during periods.',
    props: [{ type: 'mat' }, { type: 'wall', x: 180 }],
    frames: [
      supine(170, { leg1: A(180, 180), leg2: A(178, 179), foot1: 270, foot2: 268, d: 4, breath: 'in', say: 'Breathe in — legs resting on the wall' }),
      supine(170, { leg1: A(180, 180), leg2: A(178, 179), foot1: 240, foot2: 238, d: 4, breath: 'out', say: 'Breathe out — let the legs feel heavy' }),
    ],
  },
  {
    id: 'pawanmuktasana',
    name: 'Knees-to-Chest',
    nameHi: 'पवनमुक्तासन',
    sanskrit: 'Pawanmuktasana',
    category: 'yoga',
    level: 'easy',
    minutes: 3,
    reps: 5,
    conditions: ['digestion', 'joint_pain', 'weight', 'stress'],
    summary: 'The “wind-relieving” pose — releases gas and lower-back tension.',
    benefits: {
      digestion: 'Compresses the abdomen to release trapped gas and ease constipation.',
      joint_pain: 'Gently mobilises the hips and relieves lower-back stiffness.',
      weight: 'Engages the core and reduces bloating.',
      stress: 'Curling in is naturally soothing.',
    },
    steps: [
      'Lie on your back, legs straight.',
      'Bend both knees and bring them toward your chest.',
      'Hug the knees, exhale and lift your head toward the knees.',
      'Hold 3 breaths, release slowly.',
    ],
    caution: 'Skip lifting the head if you have neck pain. Avoid after abdominal surgery.',
    props: [{ type: 'mat' }],
    frames: [
      supine(124, { d: 2, hold: 0.6, breath: 'in', say: 'Lie flat — inhale' }),
      supine(124, { leg1: T(162, F), leg2: T(158, F), foot1: 90, foot2: 90, d: 1.6, breath: 'in', say: 'Bend your knees' }),
      supine(124, { head: -140, leg1: A(215, 120), leg2: A(212, 118), foot1: 210, foot2: 208, arm1: T(108, 142, -1), arm2: T(106, 144, -1), d: 2, hold: 3, breath: 'out', say: 'Exhale — hug knees to chest' }),
      supine(124, { leg1: T(162, F), leg2: T(158, F), foot1: 90, foot2: 90, d: 2, breath: 'in', say: 'Release — feet back down' }),
    ],
  },
  {
    id: 'knee_extension',
    name: 'Seated Knee Extension',
    nameHi: 'घुटना मज़बूती',
    category: 'strength',
    level: 'easy',
    minutes: 4,
    reps: 10,
    conditions: ['joint_pain', 'weight', 'diabetes'],
    summary: 'Strengthens the thigh muscles that protect painful knees.',
    benefits: {
      joint_pain: 'Strong quadriceps absorb shock and reduce knee pain — safe even with arthritis.',
      weight: 'Easy chair exercise to start moving when walking is hard.',
      diabetes: 'Leg-muscle work helps clear sugar from the blood.',
    },
    steps: [
      'Sit tall on a chair, hold the seat edge.',
      'Slowly straighten one leg until it is level, toes pulled up.',
      'Hold for 3 seconds, tightening the thigh.',
      'Lower slowly. Do 10 per leg.',
    ],
    caution: 'Move slowly and without jerks. Stop if the pain sharpens.',
    props: [{ type: 'chair', x: 74, w: 46, seatY: 147 }],
    frames: [
      seated({ d: 2, hold: 0.6, breath: 'in', say: 'Lower slowly — sit tall' }),
      seated({ leg1: A(90, 90), foot1: 180, d: 2, hold: 3, breath: 'out', say: 'Straighten the leg — toes up, hold' }),
    ],
  },
  {
    id: 'arm_circles',
    name: 'Shoulder Arm Circles',
    nameHi: 'कंधा घुमाना',
    category: 'cardio',
    level: 'easy',
    minutes: 2,
    reps: 10,
    conditions: ['joint_pain', 'stress', 'breathing', 'other'],
    summary: 'Loosens stiff shoulders and upper back — great desk break.',
    benefits: {
      joint_pain: 'Mobilises the shoulder joint and eases stiffness.',
      stress: 'Releases the tension we hold in the neck and shoulders.',
      breathing: 'Opens the chest for easier breathing.',
    },
    steps: [
      'Stand tall, feet hip-width apart.',
      'Raise your arms and draw big, slow circles.',
      'Do 10 circles, then reverse direction.',
    ],
    caution: 'Keep circles small if you have a shoulder injury.',
    props: [],
    frames: [
      stand({ arm1: A(0, 0), arm2: A(-4, -4), d: 0 }),
      stand({ arm1: A(90, 90), arm2: A(86, 86), d: 0.7, say: 'Big slow circles' }),
      stand({ arm1: A(180, 180), arm2: A(176, 176), d: 0.7, breath: 'in', say: 'Big slow circles' }),
      stand({ arm1: A(270, 270), arm2: A(266, 266), d: 0.7, say: 'Shoulders relaxed' }),
      stand({ arm1: A(360, 360), arm2: A(356, 356), d: 0.7, breath: 'out', say: 'Shoulders relaxed' }),
    ],
  },
  {
    id: 'balasana',
    name: 'Child’s Pose',
    nameHi: 'बालासन',
    sanskrit: 'Balasana',
    category: 'relax',
    level: 'easy',
    minutes: 3,
    reps: 4,
    conditions: ['stress', 'sleep', 'digestion', 'joint_pain'],
    summary: 'A resting pose that releases the back and calms the mind.',
    benefits: {
      stress: 'Forehead-to-floor position soothes the brain and slows breathing.',
      sleep: 'Releases the day’s tension before bed.',
      digestion: 'Gently compresses the abdomen, easing bloating.',
      joint_pain: 'Stretches the lower back and hips.',
    },
    steps: [
      'Kneel and sit on your heels, arms up.',
      'Exhale and fold forward, forehead to the floor.',
      'Stretch your arms ahead and breathe into the back.',
      'Stay for 5 breaths, then rise slowly.',
    ],
    caution: 'Use a pillow under the hips or knees if needed. Avoid with knee injury.',
    props: [{ type: 'mat' }],
    frames: [
      kneel(80, { arm1: A(176, 178), arm2: A(172, 175), d: 2.5, hold: 0.8, breath: 'in', say: 'Inhale — sit tall, arms up' }),
      kneel(80, { torso: 96, head: 70, arm1: T(176, F), arm2: T(172, F), d: 3, hold: 4, breath: 'out', say: 'Exhale — fold forward and rest' }),
    ],
  },
];

export const EXERCISE_MAP: Record<string, Exercise> = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

export const CATEGORY_META: Record<ExerciseCategory, { label: string; labelHi: string; color: string; soft: string }> = {
  yoga: { label: 'Yoga', labelHi: 'योग', color: '#E07A2E', soft: '#FFF0E2' },
  breathing: { label: 'Breathing', labelHi: 'प्राणायाम', color: '#3F7FD6', soft: '#E7F0FC' },
  cardio: { label: 'Cardio', labelHi: 'कार्डियो', color: '#1F8A70', soft: '#E2F4EE' },
  strength: { label: 'Strength', labelHi: 'ताकत', color: '#B5432F', soft: '#FBE9E5' },
  relax: { label: 'Relax', labelHi: 'आराम', color: '#7A5FC2', soft: '#EFEAFB' },
};

/** Rank exercises by how many of the patient's conditions they support. */
export function exercisesFor(conditions: string[], opts: { exclude?: ExerciseCategory[] } = {}): Exercise[] {
  const set = new Set(conditions);
  return EXERCISES
    .filter(e => !opts.exclude?.includes(e.category))
    .map(e => {
      const matches = e.conditions.filter(c => set.has(c));
      // earlier position in an exercise's list = stronger fit
      const strength = matches.reduce((s, c) => s + (10 - Math.min(9, e.conditions.indexOf(c))), 0);
      return { e, score: matches.length * 100 + strength };
    })
    .filter(x => x.score > 0 || set.size === 0)
    .sort((a, b) => b.score - a.score)
    .map(x => x.e);
}

/** A short morning yoga sequence tailored to the patient's conditions. */
export function morningSession(conditions: string[]): string[] {
  const picks = exercisesFor(conditions, { exclude: ['breathing', 'cardio'] }).slice(0, 3).map(e => e.id);
  const fallback = ['tadasana', 'bhujangasana', 'setu_bandhasana'];
  const ids = picks.length >= 2 ? picks : fallback;
  return ['tadasana', ...ids.filter(id => id !== 'tadasana')].slice(0, 4);
}

/** Evening breathing / wind-down session. */
export function eveningBreathSession(conditions: string[]): string[] {
  const set = new Set(conditions);
  const ids = ['anulom_vilom'];
  if (set.has('stress') || set.has('sleep') || set.has('thyroid')) ids.push('bhramari');
  return ids;
}

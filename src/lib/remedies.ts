// ─── Ayurveda & Yoga healing knowledge base ────────────────────────────
// Home remedies (gharelu nuskhe), per-condition healing guides and a short
// Prakriti (body-type) self-assessment. Shared by the browser (Heal section,
// chat cards) and the server (AI agent prompts + offline fallbacks).
//
// Safety principles baked into every entry:
//  • a remedy supports treatment — it never replaces a prescribed medicine
//  • known herb–medicine interactions are spelled out
//  • strong herbs are marked `doctorOk` (only with the doctor's OK)

import type { HabitTag } from './carePlan';

export type Dosha = 'vata' | 'pitta' | 'kapha';
export type RemedyKind = 'drink' | 'food' | 'herb' | 'external' | 'steam';

export interface Remedy {
  id: string;
  name: string;
  nameHi: string;
  emoji: string;
  kind: RemedyKind;
  /** condition keys this helps, strongest first */
  conditions: string[];
  ingredients: string[];
  prepare: string[];
  /** when and how much, in plain words */
  when: string;
  /** suggested plan time (24h HH:MM) when added to the daily plan */
  time: string;
  /** how it works in the body — the "why" behind the remedy */
  why: string;
  caution: string;
  /** medicines it can interact with */
  interactions?: string;
  /** strong herb: take only with the doctor's OK */
  doctorOk?: boolean;
  evidence: 'traditional' | 'some' | 'good';
  balances: Dosha[];
  /** the habit goal this remedy moves when done */
  tag: HabitTag;
  /** extra words used to recognise the remedy in a voice transcript */
  aliases?: string[];
}

export const REMEDY_KIND_META: Record<RemedyKind, { label: string; labelHi: string; color: string; soft: string }> = {
  drink: { label: 'Drink', labelHi: 'पेय', color: '#2E8B57', soft: '#E3F4EA' },
  food: { label: 'Food', labelHi: 'आहार', color: '#C26A1B', soft: '#FFF0E2' },
  herb: { label: 'Herb', labelHi: 'जड़ी-बूटी', color: '#6B7F2A', soft: '#F1F5E1' },
  external: { label: 'Massage', labelHi: 'मालिश', color: '#8B5E3C', soft: '#F6ECE2' },
  steam: { label: 'Steam', labelHi: 'भाप', color: '#3F7FD6', soft: '#E7F0FC' },
};

export const EVIDENCE_LABEL: Record<Remedy['evidence'], string> = {
  good: 'Backed by good studies',
  some: 'Some research support',
  traditional: 'Traditional use',
};

export const REMEDIES: Remedy[] = [
  {
    id: 'methi_water', name: 'Soaked methi water', nameHi: 'भीगी मेथी का पानी', emoji: '🌱', kind: 'drink',
    conditions: ['diabetes', 'cholesterol', 'digestion'],
    ingredients: ['1 tsp methi (fenugreek) seeds', '1 glass water'],
    prepare: ['Soak the seeds in water overnight.', 'In the morning drink the water and chew the soft seeds.'],
    when: 'Empty stomach, morning, once a day', time: '07:10',
    why: 'Methi is rich in soluble fibre that forms a gel in the gut and slows how fast sugar enters the blood after meals.',
    caution: 'May cause gas for the first few days. Avoid in pregnancy.',
    interactions: 'Adds to the effect of sugar medicines and insulin — watch for low sugar. Can also add to blood thinners.',
    evidence: 'some', balances: ['kapha', 'vata'], tag: 'diet', aliases: ['methi', 'fenugreek'],
  },
  {
    id: 'dalchini', name: 'Cinnamon pinch in food', nameHi: 'दालचीनी', emoji: '🪵', kind: 'food',
    conditions: ['diabetes', 'weight', 'cholesterol'],
    ingredients: ['A pinch (¼–½ tsp) of dalchini powder'],
    prepare: ['Add to oats, dalia, warm milk or tea instead of sugar.'],
    when: 'With breakfast, a pinch only', time: '08:05',
    why: 'Cinnamon may help cells respond better to insulin and adds sweetness without sugar.',
    caution: 'Keep to a pinch — common cassia cinnamon contains coumarin, which strains the liver in large amounts. Avoid large doses with liver disease.',
    interactions: 'Can add to the effect of sugar medicines.',
    evidence: 'some', balances: ['kapha', 'vata'], tag: 'diet', aliases: ['cinnamon', 'dalchini'],
  },
  {
    id: 'jamun_seed', name: 'Jamun seed powder', nameHi: 'जामुन की गुठली का चूर्ण', emoji: '🫐', kind: 'herb',
    conditions: ['diabetes'],
    ingredients: ['½ tsp dried jamun seed powder', '1 glass lukewarm water'],
    prepare: ['Mix the powder in lukewarm water and drink.'],
    when: 'Once a day, 30 min before lunch', time: '12:45',
    why: 'Jamun has long been used in Ayurveda for Madhumeha (diabetes) to support steadier sugar after meals.',
    caution: 'Start with a small amount. Can cause constipation in some people.',
    interactions: 'Can add to the effect of sugar medicines — check your readings.',
    evidence: 'traditional', balances: ['kapha', 'pitta'], tag: 'diet', aliases: ['jamun'],
  },
  {
    id: 'karela_juice', name: 'Karela (bitter gourd) sabzi or juice', nameHi: 'करेला', emoji: '🥒', kind: 'food',
    conditions: ['diabetes', 'skin'],
    ingredients: ['1 small karela', 'Lemon, pinch of salt'],
    prepare: ['Best as a cooked sabzi 2–3 times a week.', 'Or blend half a karela with water and lemon, strain and drink 30 ml.'],
    when: 'Juice: 30 ml in the morning, a few times a week', time: '07:20',
    why: 'Karela contains plant compounds that act a little like insulin and help lower sugar.',
    caution: 'Do not drink large amounts of juice. Avoid in pregnancy.',
    interactions: 'Strongly adds to sugar medicines and insulin — can cause low sugar. Tell your doctor if you use it daily.',
    evidence: 'some', balances: ['kapha', 'pitta'], tag: 'diet', aliases: ['karela', 'bitter gourd'],
  },
  {
    id: 'amla', name: 'Fresh amla or amla juice', nameHi: 'आँवला', emoji: '🟢', kind: 'food',
    conditions: ['fatty_liver', 'cholesterol', 'diabetes', 'skin'],
    ingredients: ['1 fresh amla, or 20 ml amla juice', 'Half glass water'],
    prepare: ['Eat a fresh amla with a pinch of salt, or dilute the juice in water.'],
    when: 'Mid-morning, once a day', time: '10:30',
    why: 'Amla is one of the richest sources of vitamin C and antioxidants, which protect liver cells and blood vessels from damage.',
    caution: 'Can cause acidity on an empty stomach for some people — take after a light snack if so.',
    interactions: 'May add to blood thinners and sugar medicines in large amounts.',
    evidence: 'some', balances: ['pitta', 'vata', 'kapha'], tag: 'diet', aliases: ['amla', 'gooseberry', 'aamla'],
  },
  {
    id: 'haldi_doodh', name: 'Haldi doodh (golden milk)', nameHi: 'हल्दी वाला दूध', emoji: '🥛', kind: 'drink',
    conditions: ['joint_pain', 'sleep', 'breathing', 'skin'],
    ingredients: ['1 cup milk (or plant milk)', '½ tsp haldi', 'A pinch of black pepper'],
    prepare: ['Warm the milk with haldi and pepper for 2–3 minutes.', 'Skip sugar; a little jaggery only if you are not diabetic.'],
    when: 'At night, 30–60 min before bed', time: '21:00',
    why: 'Curcumin in haldi calms inflammation in joints, and black pepper helps the body absorb it many times better.',
    caution: 'Avoid high doses with gallstones or acidity.',
    interactions: 'Large amounts of haldi can add to blood thinners (warfarin, aspirin) — kitchen amounts are fine.',
    evidence: 'some', balances: ['kapha', 'vata'], tag: 'sleep', aliases: ['haldi', 'turmeric', 'golden milk', 'haldi doodh'],
  },
  {
    id: 'jeera_ajwain_saunf', name: 'Jeera–ajwain–saunf water', nameHi: 'जीरा-अजवाइन-सौंफ पानी', emoji: '🫖', kind: 'drink',
    conditions: ['digestion', 'weight'],
    ingredients: ['½ tsp jeera (cumin)', '¼ tsp ajwain (carom)', '½ tsp saunf (fennel)', '1½ cups water'],
    prepare: ['Boil everything for 5 minutes until the water reduces to 1 cup.', 'Strain and sip warm.'],
    when: 'After lunch or dinner', time: '13:40',
    why: 'These three seeds relax the gut muscles and release gas — in Ayurveda they kindle agni (digestive fire).',
    caution: 'Ajwain in large amounts can worsen acidity in some people.',
    evidence: 'traditional', balances: ['vata', 'kapha'], tag: 'postmeal', aliases: ['jeera', 'ajwain', 'saunf', 'cumin', 'fennel'],
  },
  {
    id: 'ginger_before_meal', name: 'Ginger slice before meals', nameHi: 'खाने से पहले अदरक', emoji: '🫚', kind: 'food',
    conditions: ['digestion', 'breathing'],
    ingredients: ['A thin slice of fresh ginger', 'A few drops of lemon, pinch of rock salt'],
    prepare: ['Sprinkle lemon and salt on the ginger slice and chew it slowly.'],
    when: '10–15 min before lunch', time: '13:00',
    why: 'Ginger increases saliva and digestive juices and helps the stomach empty on time — less heaviness and nausea.',
    caution: 'Skip if you have active acidity or ulcers.',
    interactions: 'Large amounts can add to blood thinners.',
    evidence: 'some', balances: ['vata', 'kapha'], tag: 'diet', aliases: ['ginger', 'adrak'],
  },
  {
    id: 'triphala', name: 'Triphala at night', nameHi: 'त्रिफला', emoji: '🌿', kind: 'herb',
    conditions: ['digestion', 'weight', 'skin'],
    ingredients: ['½–1 tsp triphala churna', '1 cup warm water'],
    prepare: ['Stir into warm water and drink.'],
    when: 'At bedtime, 2 hours after dinner', time: '21:30',
    why: 'Triphala (amla, haritaki, bibhitaki) gently supports regular bowel movement and gut lining.',
    caution: 'Avoid in pregnancy and during loose motions. Start with ½ tsp.',
    interactions: 'Take medicines at least 2 hours apart, as it can change how they are absorbed.',
    evidence: 'traditional', balances: ['vata', 'pitta', 'kapha'], tag: 'diet', aliases: ['triphala'],
  },
  {
    id: 'isabgol', name: 'Isabgol (psyllium husk)', nameHi: 'इसबगोल', emoji: '🌾', kind: 'food',
    conditions: ['digestion', 'cholesterol', 'diabetes'],
    ingredients: ['1–2 tsp isabgol', '1 glass water or buttermilk'],
    prepare: ['Stir into water and drink immediately, then drink one more glass of water.'],
    when: 'At night or before a meal', time: '21:20',
    why: 'Psyllium is soluble fibre — it softens stool, and it binds cholesterol in the gut so less is absorbed.',
    caution: 'Always take with plenty of water. Avoid if you have difficulty swallowing.',
    interactions: 'Take medicines 2 hours apart — fibre can reduce their absorption.',
    evidence: 'good', balances: ['vata', 'pitta'], tag: 'diet', aliases: ['isabgol', 'psyllium'],
  },
  {
    id: 'chaas', name: 'Jeera chaas (buttermilk)', nameHi: 'जीरा छाछ', emoji: '🥤', kind: 'drink',
    conditions: ['digestion', 'weight', 'fatty_liver', 'diabetes'],
    ingredients: ['½ cup curd', '1 cup water', 'Roasted jeera powder, mint, pinch of salt'],
    prepare: ['Whisk curd with water, add jeera and mint.'],
    when: 'With or after lunch — a great swap for cold drinks', time: '13:35',
    why: 'Chaas brings friendly gut bacteria and replaces sugary drinks — fewer empty calories reaching the liver.',
    caution: 'Keep salt low if you have high BP. Avoid at night if it causes congestion.',
    evidence: 'traditional', balances: ['vata', 'kapha'], tag: 'diet', aliases: ['chaas', 'buttermilk', 'chhachh'],
  },
  {
    id: 'lemon_warm_water', name: 'Warm lemon water', nameHi: 'गुनगुना नींबू पानी', emoji: '🍋', kind: 'drink',
    conditions: ['weight', 'digestion', 'skin'],
    ingredients: ['1 glass warm water', 'Juice of ½ lemon'],
    prepare: ['Mix and sip slowly. No sugar; a tsp of honey only if not diabetic.'],
    when: 'Morning, on waking', time: '06:05',
    why: 'Warm water first thing wakes up the gut, and lemon makes it easier to drink more water through the day.',
    caution: 'Rinse your mouth afterwards to protect teeth. Skip if it causes acidity.',
    evidence: 'traditional', balances: ['kapha'], tag: 'hydration', aliases: ['lemon water', 'nimbu pani', 'nimbu'],
  },
  {
    id: 'dhaniya_water', name: 'Dhaniya (coriander seed) water', nameHi: 'धनिया पानी', emoji: '🌰', kind: 'drink',
    conditions: ['thyroid', 'digestion', 'skin'],
    ingredients: ['1 tsp coriander seeds', '1½ cups water'],
    prepare: ['Boil the seeds for 5 minutes, strain and drink warm.'],
    when: 'Mid-morning — at least 1 hour after your thyroid tablet', time: '09:30',
    why: 'A cooling, gentle digestive drink traditionally used for thyroid balance and water retention.',
    caution: 'Generally safe. Never take it instead of thyroid medicine.',
    interactions: 'Keep a gap of at least 1 hour after thyroxine so absorption is not affected.',
    evidence: 'traditional', balances: ['pitta', 'kapha'], tag: 'hydration', aliases: ['dhaniya', 'coriander'],
  },
  {
    id: 'garlic', name: 'Garlic clove with meals', nameHi: 'लहसुन', emoji: '🧄', kind: 'food',
    conditions: ['cholesterol', 'breathing'],
    ingredients: ['1–2 fresh garlic cloves'],
    prepare: ['Crush and wait 10 minutes (this activates allicin), then add to dal or sabzi, or swallow with water after food.'],
    when: 'With lunch, daily', time: '13:10',
    why: 'Allicin from crushed garlic can modestly lower cholesterol and blood pressure.',
    caution: 'Can cause acidity or bad breath. Stop 1 week before surgery.',
    interactions: 'Adds to blood thinners (warfarin, aspirin, clopidogrel) — tell your doctor.',
    evidence: 'some', balances: ['kapha', 'vata'], tag: 'diet', aliases: ['garlic', 'lahsun'],
  },
  {
    id: 'flaxseed', name: 'Roasted alsi (flaxseed)', nameHi: 'भुनी अलसी', emoji: '🟤', kind: 'food',
    conditions: ['cholesterol', 'digestion', 'weight', 'joint_pain'],
    ingredients: ['1 tbsp roasted, ground flaxseed'],
    prepare: ['Sprinkle over roti dough, curd, dal or salad. Grind fresh each week.'],
    when: 'Once a day with any meal', time: '08:10',
    why: 'Flax gives omega-3 fats and fibre that lower LDL cholesterol and calm inflammation.',
    caution: 'Drink enough water. Start with 1 tsp if you are not used to fibre.',
    interactions: 'Take medicines 1–2 hours apart. Can add to blood thinners.',
    evidence: 'some', balances: ['vata'], tag: 'diet', aliases: ['flax', 'alsi', 'flaxseed'],
  },
  {
    id: 'soaked_nuts', name: 'Soaked almonds & walnuts', nameHi: 'भीगे बादाम और अखरोट', emoji: '🥜', kind: 'food',
    conditions: ['cholesterol', 'stress', 'sleep', 'diabetes'],
    ingredients: ['5 almonds', '2 walnut halves'],
    prepare: ['Soak overnight, peel the almonds and eat in the morning.'],
    when: 'Morning, with breakfast', time: '07:45',
    why: 'Healthy fats, magnesium and vitamin E support heart health, steady sugar and a calmer nervous system.',
    caution: 'Skip if you have a nut allergy. Keep to a small handful if watching weight.',
    evidence: 'good', balances: ['vata', 'pitta'], tag: 'diet', aliases: ['almond', 'badam', 'walnut', 'akhrot'],
  },
  {
    id: 'tulsi_tea', name: 'Tulsi–ginger tea', nameHi: 'तुलसी-अदरक चाय', emoji: '🍵', kind: 'drink',
    conditions: ['stress', 'breathing', 'diabetes'],
    ingredients: ['6–8 tulsi leaves', 'A small piece of ginger', '1½ cups water'],
    prepare: ['Boil for 5 minutes, strain. No sugar.'],
    when: 'Evening, instead of regular tea', time: '16:30',
    why: 'Tulsi is an adaptogen — it helps the body handle stress and soothes the throat and airways.',
    caution: 'Avoid in pregnancy or if trying to conceive.',
    interactions: 'May add to blood thinners and sugar medicines.',
    evidence: 'some', balances: ['kapha', 'vata'], tag: 'breath', aliases: ['tulsi', 'holy basil'],
  },
  {
    id: 'ajwain_steam', name: 'Ajwain steam inhalation', nameHi: 'अजवाइन की भाप', emoji: '♨️', kind: 'steam',
    conditions: ['breathing'],
    ingredients: ['1 tsp ajwain', 'A bowl of hot (not boiling) water', 'A towel'],
    prepare: ['Add ajwain to the hot water.', 'Cover your head with a towel and breathe the steam slowly for 5 minutes, eyes closed.'],
    when: 'Evening, when the nose or chest feels blocked', time: '20:30',
    why: 'Warm, moist air loosens mucus, and ajwain’s thymol opens the nasal passages.',
    caution: 'Keep a safe distance to avoid burns; supervise children. Not a treatment for an asthma attack — use your inhaler.',
    evidence: 'traditional', balances: ['kapha', 'vata'], tag: 'breath', aliases: ['steam', 'bhaap', 'bhap'],
  },
  {
    id: 'kadha', name: 'Haldi–ginger–tulsi kadha', nameHi: 'काढ़ा', emoji: '🫗', kind: 'drink',
    conditions: ['breathing', 'joint_pain'],
    ingredients: ['5 tulsi leaves', 'Small piece of ginger', '¼ tsp haldi', '2 black peppercorns', '1 clove', '2 cups water'],
    prepare: ['Boil until it reduces to 1 cup. Strain and sip warm.'],
    when: 'Once a day during cough, cold or stiffness', time: '17:00',
    why: 'Warming spices thin mucus and soothe the throat; haldi and ginger calm inflammation.',
    caution: 'Can feel too heating in summer or with acidity — make it milder. Diabetics: no honey or jaggery.',
    interactions: 'Daily strong kadha can add to blood thinners.',
    evidence: 'traditional', balances: ['kapha', 'vata'], tag: 'breath', aliases: ['kadha', 'kaadha'],
  },
  {
    id: 'jaiphal_milk', name: 'Pinch of jaiphal in warm milk', nameHi: 'जायफल वाला दूध', emoji: '🌙', kind: 'drink',
    conditions: ['sleep', 'stress'],
    ingredients: ['1 cup warm milk', 'A tiny pinch of grated jaiphal (nutmeg)'],
    prepare: ['Grate a very small pinch into warm milk and sip slowly.'],
    when: 'At bedtime', time: '21:40',
    why: 'Warm milk and a little nutmeg are a classic Ayurvedic calmer for Vata — the body learns this as a “sleep signal”.',
    caution: 'Only a pinch — large amounts of nutmeg are toxic. Not for children or in pregnancy.',
    interactions: 'May add to sleeping pills or anxiety medicines.',
    evidence: 'traditional', balances: ['vata', 'pitta'], tag: 'sleep', aliases: ['jaiphal', 'nutmeg'],
  },
  {
    id: 'pad_abhyanga', name: 'Foot oil massage (pad abhyanga)', nameHi: 'पैरों की तेल मालिश', emoji: '🦶', kind: 'external',
    conditions: ['sleep', 'stress', 'joint_pain'],
    ingredients: ['1 tsp warm sesame (til) or coconut oil'],
    prepare: ['Massage the soles, heels and ankles for 3–5 minutes each foot.', 'Wear cotton socks or wipe the feet before walking.'],
    when: 'Just before bed', time: '21:50',
    why: 'Slow touch on the feet relaxes the nervous system and calms Vata, making it easier to fall asleep.',
    caution: 'Walk carefully afterwards — oiled feet can slip. Avoid on cuts or infections.',
    evidence: 'traditional', balances: ['vata', 'pitta'], tag: 'sleep', aliases: ['foot massage', 'pair ki malish', 'abhyanga'],
  },
  {
    id: 'til_oil_massage', name: 'Warm sesame oil joint massage', nameHi: 'तिल तेल मालिश', emoji: '🫒', kind: 'external',
    conditions: ['joint_pain'],
    ingredients: ['2 tsp sesame (til) or mahanarayan oil, warmed'],
    prepare: ['Massage gently in circles around the joint for 5–10 minutes.', 'Follow with a warm towel compress.'],
    when: 'Evening, before exercise or a bath', time: '18:00',
    why: 'Warm oil and massage improve blood flow, ease stiffness and soothe Vata, which Ayurveda links with joint pain.',
    caution: 'Do not massage a joint that is red, hot or very swollen — ask a doctor first.',
    evidence: 'traditional', balances: ['vata'], tag: 'yoga', aliases: ['sesame oil', 'til oil', 'mahanarayan', 'malish'],
  },
  {
    id: 'saunf_chew', name: 'Saunf to chew for cravings', nameHi: 'सौंफ चबाएँ', emoji: '🌼', kind: 'food',
    conditions: ['habitual', 'digestion'],
    ingredients: ['½ tsp saunf (fennel), lightly roasted'],
    prepare: ['Keep a small box with you. Chew slowly when a craving hits.'],
    when: 'Whenever the urge for tobacco or sweets comes', time: '15:30',
    why: 'Chewing gives the mouth a replacement ritual while the craving wave passes, and saunf freshens breath and digestion.',
    caution: 'Generally safe in food amounts.',
    evidence: 'traditional', balances: ['pitta', 'vata'], tag: 'breath', aliases: ['saunf', 'fennel'],
  },
  {
    id: 'aloe_neem', name: 'Aloe vera & neem skin pack', nameHi: 'एलोवेरा-नीम लेप', emoji: '🪴', kind: 'external',
    conditions: ['skin'],
    ingredients: ['1 tbsp fresh aloe vera gel', '½ tsp neem powder or a few crushed neem leaves'],
    prepare: ['Mix into a paste and apply on the affected area for 15 minutes.', 'Rinse with plain water.'],
    when: '3–4 times a week, evening', time: '19:00',
    why: 'Aloe soothes and hydrates the skin barrier, and neem has natural antibacterial properties.',
    caution: 'Patch-test on the inner arm first. Do not apply on open wounds.',
    evidence: 'some', balances: ['pitta', 'kapha'], tag: 'hydration', aliases: ['aloe', 'neem'],
  },
  {
    id: 'ashwagandha', name: 'Ashwagandha (only with doctor’s OK)', nameHi: 'अश्वगंधा', emoji: '🌾', kind: 'herb',
    conditions: ['stress', 'sleep', 'thyroid'],
    ingredients: ['As advised by your doctor or vaidya — often ½ tsp churna in warm milk'],
    prepare: ['Take only the dose your doctor or registered vaidya recommends.'],
    when: 'At night, as advised', time: '21:45',
    why: 'An adaptogen that can lower stress hormones and improve sleep quality in some people.',
    caution: 'Avoid in pregnancy, with autoimmune disease or liver problems unless your doctor agrees.',
    interactions: 'Can change thyroid hormone levels (important if you take thyroxine) and adds to sleeping pills and BP medicines.',
    doctorOk: true, evidence: 'some', balances: ['vata', 'kapha'], tag: 'sleep', aliases: ['ashwagandha'],
  },
  {
    id: 'arjuna', name: 'Arjuna bark tea (only with doctor’s OK)', nameHi: 'अर्जुन की छाल', emoji: '🌳', kind: 'herb',
    conditions: ['cholesterol'],
    ingredients: ['As advised — often 1 tsp arjuna bark powder boiled in milk and water'],
    prepare: ['Boil, reduce to half, strain and drink, only as your doctor advises.'],
    when: 'Morning, as advised', time: '07:30',
    why: 'Arjuna has a long Ayurvedic tradition as a heart tonic and may support healthy cholesterol and BP.',
    caution: 'Not a replacement for heart medicine.',
    interactions: 'Can add to BP and heart medicines — take only with your doctor’s OK.',
    doctorOk: true, evidence: 'traditional', balances: ['kapha', 'pitta'], tag: 'diet', aliases: ['arjuna', 'arjun'],
  },
];

export const REMEDY_MAP: Record<string, Remedy> = Object.fromEntries(REMEDIES.map(r => [r.id, r]));

/** Rank remedies by fit to the patient's conditions (gentle remedies first). */
export function remediesFor(conditions: string[], opts: { includeDoctorOk?: boolean } = {}): Remedy[] {
  const set = new Set(conditions);
  return REMEDIES
    .filter(r => opts.includeDoctorOk || !r.doctorOk)
    .map(r => {
      const matches = r.conditions.filter(c => set.has(c));
      const strength = matches.reduce((s, c) => s + (10 - Math.min(9, r.conditions.indexOf(c))), 0);
      return { r, score: matches.length * 100 + strength + (r.evidence === 'good' ? 3 : r.evidence === 'some' ? 2 : 0) };
    })
    .filter(x => x.score > 3 || set.size === 0)
    .sort((a, b) => b.score - a.score)
    .map(x => x.r);
}

/** One remedy that changes daily, picked for the patient's conditions. */
export function remedyOfTheDay(conditions: string[], date = new Date()): Remedy {
  // a daily featured pick should be gentle: skip strong medicine interactions
  const list = remediesFor(conditions).filter(r => !/strongly/i.test(r.interactions || ''));
  const pool = list.length ? list.slice(0, 6) : REMEDIES.filter(r => !r.doctorOk);
  const day = Math.floor(date.getTime() / 86_400_000);
  return pool[day % pool.length];
}

// ─── Per-condition healing guide (Ayurveda view + how the body heals) ───

export interface HealGuide {
  /** classical Ayurvedic name / view */
  ayurvedaName: string;
  dosha: Dosha[];
  /** plain-words mechanism of the condition in the body */
  mechanism: string;
  /** what Ayurveda focuses on */
  approach: string;
  /** daily routine (dinacharya) suggestions */
  dinacharya: string[];
  /** hopeful, honest line */
  hope: string;
}

export const HEAL_GUIDES: Record<string, HealGuide> = {
  diabetes: {
    ayurvedaName: 'Madhumeha (a type of Prameha)', dosha: ['kapha', 'vata'],
    mechanism: 'Food becomes glucose in the blood. Insulin is the key that lets glucose into muscle cells. When muscles and liver stop responding well to insulin, sugar stays in the blood and the pancreas has to work harder and harder.',
    approach: 'Reduce Kapha (heavy, sweet, sedentary living), strengthen agni and build muscle so cells respond to insulin again.',
    dinacharya: ['Wake before 6 AM and move within 30 minutes', 'Eat the biggest meal at lunch, a light dinner by 7:30 PM', 'Walk 10 minutes after every meal', 'Bitter and astringent tastes: methi, karela, jamun, leafy greens'],
    hope: 'Many people bring their sugar into a healthy range with daily movement and food changes — every walk after a meal counts.',
  },
  thyroid: {
    ayurvedaName: 'Galaganda / dhatvagni imbalance', dosha: ['kapha', 'vata'],
    mechanism: 'The thyroid gland in the neck makes hormones that set the speed of your metabolism. TSH is the brain’s signal asking the thyroid to work — a high TSH means the gland is underworking (hypothyroid).',
    approach: 'Steady routine, warm cooked food, stress reduction and neck-opening yoga — always alongside your thyroid medicine.',
    dinacharya: ['Take your thyroid tablet at the same time daily, empty stomach', 'Keep a 1-hour gap before tea, coffee or herbs', 'Neck-opening yoga: bridge pose and legs-up-the-wall', 'Sleep by 10:30 PM — hormones reset at night'],
    hope: 'With the right dose and a calm routine, most people feel their energy and mood come back steadily.',
  },
  fatty_liver: {
    ayurvedaName: 'Yakrit vikara with Meda (fat tissue) build-up', dosha: ['kapha', 'pitta'],
    mechanism: 'When we eat more sugar, maida and fried food than we burn, the liver stores the extra as fat inside its own cells. Over time this fat irritates the liver.',
    approach: 'Lighten Kapha and Meda: less sugar and fried food, more bitter greens, daily brisk walking and early dinners.',
    dinacharya: ['No sugary drinks or packaged juices', 'Brisk walk 30 minutes, 5 days a week', 'Amla and haldi daily in food', 'Dinner at least 3 hours before sleep'],
    hope: 'The liver is the body’s best healer — losing even 5–7% of weight can reverse much of the fat.',
  },
  cholesterol: {
    ayurvedaName: 'Medo dhatu imbalance', dosha: ['kapha'],
    mechanism: 'LDL cholesterol carries fat into artery walls, where it can build up as plaque. HDL carries it back out. Fibre, movement and healthy fats tilt the balance toward clean arteries.',
    approach: 'Reduce Kapha with light, fibre-rich food, garlic and spices, daily cardio and stress control.',
    dinacharya: ['Oats, dal, flaxseed and vegetables for soluble fibre', 'A handful of soaked nuts each morning', 'Brisk walk or cycling 30 minutes', 'Anulom vilom 10 minutes to lower stress and BP'],
    hope: 'Food and movement alone can lower LDL by 10–20% in many people within three months.',
  },
  sleep: {
    ayurvedaName: 'Anidra', dosha: ['vata', 'pitta'],
    mechanism: 'Sleep is controlled by your body clock and the hormone melatonin, which rises in darkness. Screens, late meals, caffeine and worry keep the brain in “day mode”.',
    approach: 'Calm Vata with a fixed routine, warmth, oil massage and slow breathing in the evening.',
    dinacharya: ['Same bedtime and wake time every day', 'No tea or coffee after 3 PM', 'Screens off 45 minutes before bed', 'Foot oil massage and bhramari before sleep'],
    hope: 'Sleep is a skill the body relearns — most people sleep noticeably better within two weeks of a steady routine.',
  },
  stress: {
    ayurvedaName: 'Chittodvega (disturbed mind)', dosha: ['vata', 'pitta'],
    mechanism: 'Stress switches on the “fight or flight” system — cortisol and adrenaline raise heart rate, BP and sugar. Slow breathing switches on the opposite “rest and heal” system.',
    approach: 'Ground Vata with routine, warm food, pranayama, gentle yoga and time in nature.',
    dinacharya: ['10 minutes of anulom vilom in the morning', 'Regular meal times — never skip breakfast', 'A 10-minute walk outdoors daily', 'Bhramari and legs-up-the-wall before bed'],
    hope: 'Your nervous system can be retrained — each slow breath literally signals safety to the body.',
  },
  weight: {
    ayurvedaName: 'Sthaulya (Medoroga)', dosha: ['kapha'],
    mechanism: 'Weight builds when the body stores more energy than it uses. Late meals, poor sleep and stress hormones push the body to store fat, especially around the belly.',
    approach: 'Light, warm, early meals, daily movement, enough sleep and no grazing between meals.',
    dinacharya: ['Warm water on waking', 'Protein at every meal; half plate sabzi', 'Brisk walk 30 minutes + strength 2–3 days', 'Dinner by 7:30 PM, nothing after'],
    hope: 'A steady 0.5 kg a week is safe and lasting — small daily wins beat strict diets every time.',
  },
  digestion: {
    ayurvedaName: 'Agnimandya / Amlapitta', dosha: ['pitta', 'vata'],
    mechanism: 'Digestion depends on stomach acid, enzymes and the gut moving food along on time. Eating late, eating fast or under stress weakens this rhythm and causes gas, acidity and bloating.',
    approach: 'Kindle agni: regular meal times, warm cooked food, digestive spices, vajrasana after meals.',
    dinacharya: ['Eat slowly and sit for meals', 'Vajrasana 5 minutes after lunch and dinner', 'Jeera–ajwain–saunf water after heavy meals', 'Curd at lunch, not at night'],
    hope: 'The gut responds quickly — most people feel lighter within a week of fixing meal timing.',
  },
  breathing: {
    ayurvedaName: 'Shwasa / Kasa', dosha: ['kapha', 'vata'],
    mechanism: 'Breathlessness comes from narrowed or irritated airways, weak breathing muscles or mucus. Regular breathing practice trains the diaphragm and makes each breath more efficient.',
    approach: 'Reduce Kapha (mucus) with warm fluids, steam and spices; strengthen the lungs with pranayama.',
    dinacharya: ['Warm water through the day', 'Anulom vilom 10 minutes daily', 'Steam inhalation when congested', 'Avoid cold drinks and dust; keep your inhaler handy if prescribed'],
    hope: 'Breathing muscles get stronger with practice just like any other muscle.',
  },
  joint_pain: {
    ayurvedaName: 'Sandhivata', dosha: ['vata'],
    mechanism: 'Joints are cushioned by cartilage and supported by muscles. When muscles weaken or inflammation rises, more load falls on the joint and it hurts. Strengthening takes that load off.',
    approach: 'Pacify Vata with warmth, oil massage, anti-inflammatory spices and gentle strengthening.',
    dinacharya: ['Warm sesame oil massage before bathing', 'Knee-strengthening exercises 5 days a week', 'Haldi with black pepper in food daily', 'Keep joints warm; avoid cold, dry food'],
    hope: 'Gentle, regular strengthening reduces knee pain in most people — your muscles are your best support.',
  },
  skin: {
    ayurvedaName: 'Kushtha / Rakta dushti', dosha: ['pitta', 'kapha'],
    mechanism: 'Skin reflects the gut, hormones, sleep and stress. Inflammation, dehydration or allergies show up as acne, rashes or dryness.',
    approach: 'Cool Pitta and purify Rakta (blood): hydration, bitter greens, less sugar and fried food, gentle herbal packs.',
    dinacharya: ['8 glasses of water', 'Seasonal fruits and leafy greens', 'Aloe–neem pack 3 times a week', 'Sleep 7–8 hours for skin repair'],
    hope: 'Skin renews itself every few weeks — consistent care shows results sooner than you might expect.',
  },
  habitual: {
    ayurvedaName: 'Manas (mind) & Vata imbalance', dosha: ['vata'],
    mechanism: 'A habit is a loop: trigger → urge → action → reward. The urge peaks in about 10–15 minutes and then fades if you ride it out.',
    approach: 'Replace the ritual (saunf, water, breath), calm Vata with routine, and build new rewards.',
    dinacharya: ['Note your trigger times', '2-minute breath break when the urge hits', 'Keep saunf or roasted chana handy', 'Celebrate every urge you ride out'],
    hope: 'Every time you pause, the new path in your brain gets stronger — change is very possible.',
  },
  other: {
    ayurvedaName: 'Swasthavritta (healthy living)', dosha: ['vata', 'pitta', 'kapha'],
    mechanism: 'The body heals best with regular sleep, movement, wholesome food and a calm mind — these four pillars support every system.',
    approach: 'A balanced daily routine (dinacharya) adapted to your body type.',
    dinacharya: ['Warm water on waking', 'Yoga or a walk every morning', 'Home-cooked meals at regular times', 'Lights out by 10:30 PM'],
    hope: 'Your body has a deep capacity to heal — small steady steps add up.',
  },
};

// ─── Prakriti (body type) self-assessment ─────────────────────────────

export interface PrakritiQuestion {
  id: string;
  q: string;
  qHi: string;
  options: Record<Dosha, string>;
}

export const PRAKRITI_QUIZ: PrakritiQuestion[] = [
  { id: 'frame', q: 'My body frame is…', qHi: 'मेरा शरीर…', options: { vata: 'Thin, light, I find it hard to gain weight', pitta: 'Medium, athletic', kapha: 'Broad, sturdy, I gain weight easily' } },
  { id: 'skin', q: 'My skin is usually…', qHi: 'मेरी त्वचा…', options: { vata: 'Dry, rough', pitta: 'Warm, oily, gets rashes or acne', kapha: 'Smooth, soft, cool' } },
  { id: 'appetite', q: 'My appetite is…', qHi: 'मेरी भूख…', options: { vata: 'Irregular — sometimes I forget to eat', pitta: 'Strong — I get irritable if I miss a meal', kapha: 'Steady but slow; I can skip meals easily' } },
  { id: 'digestion', q: 'My digestion tends toward…', qHi: 'मेरा पाचन…', options: { vata: 'Gas, bloating, constipation', pitta: 'Acidity, loose motions', kapha: 'Heaviness, slow digestion' } },
  { id: 'sleep', q: 'My sleep is…', qHi: 'मेरी नींद…', options: { vata: 'Light, I wake up easily', pitta: 'Moderate, I may wake up hot', kapha: 'Deep and long, hard to wake up' } },
  { id: 'weather', q: 'I feel uncomfortable in…', qHi: 'मुझे परेशानी होती है…', options: { vata: 'Cold, dry, windy weather', pitta: 'Hot weather and sun', kapha: 'Cold, damp, rainy weather' } },
  { id: 'mind', q: 'Under stress I become…', qHi: 'तनाव में मैं…', options: { vata: 'Anxious and worried', pitta: 'Irritable or angry', kapha: 'Withdrawn, I go quiet' } },
  { id: 'energy', q: 'My energy and pace is…', qHi: 'मेरी ऊर्जा…', options: { vata: 'Quick bursts, then I tire', pitta: 'Focused and driven', kapha: 'Slow to start but steady stamina' } },
];

export interface PrakritiResult {
  vata: number;
  pitta: number;
  kapha: number;
  dominant: Dosha[];
  takenAt: string;
}

export function scorePrakriti(answers: Record<string, Dosha>): PrakritiResult {
  const count = { vata: 0, pitta: 0, kapha: 0 } as Record<Dosha, number>;
  Object.values(answers).forEach(d => { count[d]++; });
  const total = Math.max(1, Object.values(count).reduce((a, b) => a + b, 0));
  const pct = (d: Dosha) => Math.round((count[d] / total) * 100);
  const ranked = (Object.keys(count) as Dosha[]).sort((a, b) => count[b] - count[a]);
  // dual type when the top two are within one answer of each other
  const dominant = count[ranked[0]] - count[ranked[1]] <= 1 && count[ranked[1]] > 0 ? [ranked[0], ranked[1]] : [ranked[0]];
  return { vata: pct('vata'), pitta: pct('pitta'), kapha: pct('kapha'), dominant, takenAt: new Date().toISOString() };
}

export const DOSHA_META: Record<Dosha, {
  name: string; nameHi: string; emoji: string; color: string; soft: string;
  elements: string; nature: string; balance: string[]; foods: string; yoga: string;
}> = {
  vata: {
    name: 'Vata', nameHi: 'वात', emoji: '🍃', color: '#6C7FD8', soft: '#ECEFFB', elements: 'Air + Space',
    nature: 'Creative, quick and lively — but prone to worry, dryness, gas and light sleep when out of balance.',
    balance: ['Fixed daily routine — same meal and sleep times', 'Warm, cooked, slightly oily food; avoid cold and raw', 'Oil massage (abhyanga) and keeping warm', 'Slow, grounding yoga and long exhales'],
    foods: 'Warm soups, khichdi, ghee in moderation, cooked vegetables, soaked nuts',
    yoga: 'Slow grounding poses: vajrasana, balasana, legs-up-the-wall, anulom vilom',
  },
  pitta: {
    name: 'Pitta', nameHi: 'पित्त', emoji: '🔥', color: '#E0703A', soft: '#FDEEE5', elements: 'Fire + Water',
    nature: 'Sharp, focused and warm — but prone to acidity, irritability, rashes and overheating when out of balance.',
    balance: ['Cooling foods and drinks; avoid very spicy, sour and fried food', 'Never skip meals', 'Avoid midday sun and overworking', 'Calming, non-competitive exercise'],
    foods: 'Cucumber, coconut water, chaas, leafy greens, sweet fruits, coriander',
    yoga: 'Cooling, calming practice: bhramari, gentle twists, child’s pose, moonlight walks',
  },
  kapha: {
    name: 'Kapha', nameHi: 'कफ', emoji: '🌊', color: '#2E9C7E', soft: '#E3F4EE', elements: 'Earth + Water',
    nature: 'Calm, loving and steady — but prone to weight gain, sluggishness, congestion and high sugar when out of balance.',
    balance: ['Wake early and move vigorously every day', 'Light, warm, spiced food; less sweet, oily and heavy', 'No daytime naps', 'Variety and stimulation'],
    foods: 'Millets, barley, moong dal, bitter greens, ginger, black pepper, honey (if not diabetic)',
    yoga: 'Energising practice: surya namaskar, brisk walking, kapalbhati (if safe for you)',
  },
};

export function describePrakriti(p?: PrakritiResult | null) {
  if (!p) return '';
  return `${p.dominant.map(d => DOSHA_META[d].name).join('-')} (Vata ${p.vata}%, Pitta ${p.pitta}%, Kapha ${p.kapha}%)`;
}

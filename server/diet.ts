// ─── Dietitian knowledge: one plan per mode (medical vs Ayurveda) ──────
// Deterministic so it works even when the AI models are busy. The AI
// agents personalise the wording; these tables keep the advice consistent.

export type Mode = 'medical' | 'ayurveda';
export type Dosha = 'vata' | 'pitta' | 'kapha';

export interface MealSlot { time: string; meal: string; options: string[] }

export interface DietPlan {
  mode: Mode;
  title: string;
  conditions: string[];
  prakriti?: string;
  principles: string[];
  meals: MealSlot[];
  favour: string[];
  limit: string[];
  /** medical: targets (kcal, carbs…); ayurveda: tastes, agni, spices */
  targets: string[];
  notes: string[];
}

const MEDICAL: Record<string, { principles: string[]; favour: string[]; limit: string[]; targets: string[] }> = {
  diabetes: {
    principles: [
      'Plate method at lunch and dinner: half non-starchy vegetables, a quarter protein, a quarter whole grain',
      'Keep carbohydrate steady at each meal (about 45 to 60 g, 3 to 4 small rotis or 1 katori rice) instead of one heavy meal',
      'Eat protein or fibre first and the carbohydrate last; it blunts the post-meal sugar rise',
      'Walk 10 to 15 minutes after each main meal',
      'Never skip meals if you take insulin or sulfonylurea tablets (risk of low sugar)',
    ],
    favour: ['Dal, chana, rajma, moong sprouts', 'Paneer, curd, eggs, fish, chicken (grilled or curry, not fried)', 'Methi, palak, lauki, tinda, bhindi, karela, cabbage, cauliflower', 'Whole jowar, bajra, ragi, oats, brown or parboiled rice in small portions', 'Guava, apple, papaya, jamun, orange (one portion at a time)', 'Nuts and seeds: almonds, walnuts, flax, chia (a small handful)'],
    limit: ['Sugar, jaggery, honey, sweets, mithai', 'Maida: white bread, biscuits, naan, pastries', 'Fruit juice, soft drinks, sweetened tea or coffee', 'Fried snacks: samosa, pakora, namkeen', 'Mango, chikoo, banana, grapes in large amounts', 'White rice in large portions, potato-heavy meals'],
    targets: ['Energy roughly 25 to 30 kcal per kg of ideal body weight', 'Carbohydrate 45 to 55 percent of energy, mostly from whole grains and dal', 'Protein 1 to 1.2 g per kg unless your doctor has restricted it (kidney disease)', 'Fibre 25 to 40 g a day', 'Fasting sugar target 80 to 130 mg/dL; 2-hour post-meal under 180 mg/dL (ADA); HbA1c under 7 percent for most adults'],
  },
  thyroid: {
    principles: ['Take levothyroxine on an empty stomach, 30 to 60 minutes before breakfast and tea', 'Keep calcium, iron supplements and soy at least 4 hours away from the tablet', 'Iodised salt in normal amounts; no need to avoid cooked cabbage or cauliflower', 'Regular meal timings help energy and weight'],
    favour: ['Eggs, fish, dal, paneer for protein', 'Brazil nuts or sunflower seeds (selenium), pumpkin seeds (zinc)', 'Whole grains, fruits and cooked vegetables', 'Curd and buttermilk'],
    limit: ['Soy milk or tofu close to the tablet time', 'Raw goitrogen juices in large amounts (raw cabbage or kale juice)', 'Highly processed and very salty snacks', 'Coffee within an hour of the tablet'],
    targets: ['TSH in the range your doctor sets (often 0.5 to 4.5 mIU/L)', 'Protein at every meal to protect muscle', 'Recheck TSH 6 to 8 weeks after any dose change'],
  },
  fatty_liver: {
    principles: ['Lose 7 to 10 percent of body weight slowly; it reduces liver fat substantially', 'Cut added sugar and fructose drinks first, then refined flour', 'No alcohol', 'Early, light dinner at least 3 hours before sleep'],
    favour: ['Vegetables at every meal', 'Dal, sprouts, fish, eggs, low-fat curd', 'Whole grains in measured portions', 'Black coffee (1 to 2 cups, no sugar) if you already drink coffee', 'Olive, mustard or groundnut oil in small amounts'],
    limit: ['Soft drinks, packaged juice, sweets', 'Fried and bakery food', 'Alcohol in any amount', 'Red and processed meats'],
    targets: ['Calorie deficit of about 500 kcal a day if overweight', '150 to 300 minutes of brisk walking a week', 'Recheck liver enzymes and ultrasound as your doctor advises'],
  },
  cholesterol: {
    principles: ['Replace saturated fat (ghee, butter, vanaspati, fried food) with unsaturated oils in small amounts', 'Add soluble fibre: oats, isabgol, barley, beans', 'Two servings of nuts or seeds a day', 'Keep salt under 5 g a day'],
    favour: ['Oats, barley, dal, rajma', 'Almonds, walnuts, flax seeds', 'Fish twice a week if non-vegetarian', 'Fruits and vegetables, 5 servings a day', 'Mustard, groundnut or rice bran oil, rotated'],
    limit: ['Vanaspati, dalda, bakery shortening (trans fats)', 'Butter, cream, full-fat paneer in large amounts', 'Organ meats, processed meats', 'Fried snacks and sweets'],
    targets: ['LDL under 100 mg/dL for most adults; under 70 if you have diabetes with other risks (as your doctor decides)', 'Saturated fat under 7 to 10 percent of energy', 'Soluble fibre 10 to 25 g a day'],
  },
  weight: {
    principles: ['A steady deficit of 300 to 500 kcal a day', 'Protein at every meal keeps you full and protects muscle', 'Half the plate vegetables', 'Plan snacks instead of grazing; stop eating 3 hours before bed'],
    favour: ['Dal, chana, eggs, paneer, curd, chicken, fish', 'Salads and cooked vegetables', 'Roasted chana, sprouts, fruit as snacks', 'Water, buttermilk, unsweetened lemon water'],
    limit: ['Sugary drinks and sweets', 'Fried snacks, bakery items', 'Large portions of rice or roti at dinner', 'Late-night eating'],
    targets: ['Aim for 0.5 kg loss a week', 'Protein about 1.2 g per kg of ideal weight', '7,000 to 10,000 steps a day'],
  },
  digestion: {
    principles: ['Regular meal times, chew slowly', 'Smaller, more frequent meals if you feel bloated', 'Enough water and fibre for regular bowels', 'Note trigger foods in a symptom diary'],
    favour: ['Curd, buttermilk (probiotics)', 'Cooked vegetables, khichdi, dalia', 'Banana, papaya', 'Ginger, jeera, ajwain in cooking'],
    limit: ['Very spicy, oily food', 'Carbonated drinks', 'Large late dinners', 'Excess tea or coffee on an empty stomach'],
    targets: ['Fibre 25 to 30 g a day, increased slowly', 'Water 2 to 3 litres unless restricted'],
  },
  general: {
    principles: ['Balanced plate: vegetables, protein, whole grains', 'Regular meal timings', 'Limit sugar, refined flour and fried food', 'Drink enough water'],
    favour: ['Seasonal vegetables and fruits', 'Dal, legumes, curd, eggs or lean meat', 'Whole grains', 'Nuts and seeds in small amounts'],
    limit: ['Sweets and sugary drinks', 'Fried and packaged snacks', 'Excess salt'],
    targets: ['Salt under 5 g a day', 'Fruits and vegetables 5 servings a day'],
  },
};

const MEDICAL_MEALS: Record<string, MealSlot[]> = {
  diabetes: [
    { time: '07:30', meal: 'Breakfast', options: ['2 besan or moong dal chilla with mint chutney', 'Vegetable oats upma with a boiled egg', '2 multigrain roti with paneer bhurji'] },
    { time: '10:30', meal: 'Mid-morning', options: ['1 guava or apple', 'Buttermilk with roasted jeera', 'A handful of roasted chana'] },
    { time: '13:00', meal: 'Lunch', options: ['2 jowar or multigrain roti, dal, sabzi, salad, curd', '1 katori brown rice, rajma, cucumber salad', 'Grilled fish or chicken curry, 2 roti, sabzi'] },
    { time: '16:30', meal: 'Evening snack', options: ['Sprouts chaat', 'Unsweetened tea with 5 almonds', 'Roasted makhana'] },
    { time: '19:30', meal: 'Dinner', options: ['Vegetable soup, 1 to 2 roti, lauki or tinda sabzi', 'Moong dal khichdi (more dal than rice) with curd', 'Paneer tikka with sauteed vegetables'] },
  ],
};

const DEFAULT_MEDICAL_MEALS: MealSlot[] = [
  { time: '07:30', meal: 'Breakfast', options: ['Vegetable poha or upma with peanuts', 'Oats with milk and nuts (no sugar)', '2 roti with sabzi and curd'] },
  { time: '10:30', meal: 'Mid-morning', options: ['Seasonal fruit', 'Buttermilk', 'Roasted chana'] },
  { time: '13:00', meal: 'Lunch', options: ['2 roti, dal, sabzi, salad, curd', 'Rice, sambar, vegetable poriyal', 'Rajma or chole with 1 katori rice and salad'] },
  { time: '16:30', meal: 'Evening snack', options: ['Sprouts', 'Tea with a few nuts', 'Fruit'] },
  { time: '19:30', meal: 'Dinner', options: ['Light dal, sabzi, 1 to 2 roti', 'Vegetable khichdi with curd', 'Soup and grilled paneer or fish'] },
];

// ─── Ayurveda ─────────────────────────────────────────────────────────

const DOSHA_DIET: Record<Dosha, { principles: string[]; favour: string[]; limit: string[]; tastes: string }> = {
  vata: {
    principles: ['Warm, moist, freshly cooked, slightly oily food', 'Fixed meal times; never skip meals', 'Sip warm water through the day'],
    favour: ['Ghee in small amounts, sesame oil', 'Cooked root vegetables, moong dal, rice, wheat', 'Soaked almonds, dates (if sugar allows)', 'Ginger, jeera, hing, ajwain'],
    limit: ['Cold, dry, raw food and salads at night', 'Too much rajma, chana without spices', 'Fasting and irregular meals', 'Excess tea or coffee'],
    tastes: 'Favour sweet, sour and salty tastes in moderation; reduce bitter, pungent and astringent excess',
  },
  pitta: {
    principles: ['Cooling, not icy; fresh and mildly spiced', 'Do not skip lunch; pitta needs food on time', 'Avoid eating when angry or rushed'],
    favour: ['Coriander, saunf, mint, cumin', 'Lauki, tinda, cucumber, leafy greens', 'Moong dal, rice, barley, wheat', 'Amla, pomegranate, coconut water'],
    limit: ['Very spicy, sour, fermented and fried food', 'Excess salt, pickles, vinegar', 'Alcohol', 'Too much tomato, raw onion and garlic'],
    tastes: 'Favour sweet, bitter and astringent tastes; reduce pungent, sour and salty',
  },
  kapha: {
    principles: ['Light, warm, dry and well spiced food', 'Biggest meal at lunch, small early dinner', 'No daytime sleep after meals'],
    favour: ['Barley, millets (jowar, bajra, ragi), old rice', 'Karela, methi, leafy greens, radish', 'Moong, masoor, kulthi dal', 'Ginger, black pepper, trikatu, turmeric, honey in small amounts (if sugar allows)'],
    limit: ['Sweets, dairy-heavy and fried food', 'Cold drinks and ice cream', 'Heavy dinners and late eating', 'Excess salt and wheat-heavy meals'],
    tastes: 'Favour pungent, bitter and astringent tastes; reduce sweet, sour and salty',
  },
};

const AYUR_CONDITION: Record<string, { dosha: Dosha[]; principles: string[]; favour: string[]; limit: string[] }> = {
  diabetes: {
    dosha: ['kapha', 'vata'],
    principles: ['Madhumeha is managed by reducing Kapha and Meda and strengthening agni', 'Bitter (tikta) and astringent (kashaya) tastes daily', 'Old grains (purana dhanya) such as barley and millets over new rice and maida', 'Walk 100 steps (shatapavali) after every meal'],
    favour: ['Yava (barley) roti or dalia, jowar, bajra, ragi', 'Karela, methi, sahjan (drumstick), lauki, jamun', 'Soaked methi seed water in the morning', 'Haldi with amla, dalchini in cooking'],
    limit: ['Guda, sugar, sweets, new rice, maida', 'Curd at night, excess dairy', 'Daytime sleep', 'Heavy, oily and cold food'],
  },
  thyroid: { dosha: ['kapha', 'vata'], principles: ['Support dhatvagni with warm cooked food and regular timing', 'Keep the thyroid tablet and herbs at least an hour apart'], favour: ['Moong dal, cooked vegetables, coconut in moderation', 'Dhaniya, jeera, ginger'], limit: ['Cold, heavy, stale food', 'Excess raw cabbage family vegetables'] },
  fatty_liver: { dosha: ['kapha', 'pitta'], principles: ['Lighten Meda and Kapha, cool Pitta of the yakrit', 'Bitter greens and amla daily'], favour: ['Amla, bhumi amla (only with practitioner advice), giloy as advised', 'Lauki, punarnava saag, karela', 'Barley water'], limit: ['Fried, sour, fermented food', 'Alcohol, sweets', 'Late dinners'] },
  cholesterol: { dosha: ['kapha'], principles: ['Reduce Kapha and Meda with light, warm meals', 'Garlic, ginger and dalchini in cooking'], favour: ['Barley, oats, moong', 'Garlic, methi, flax', 'Warm water with lemon (if Pitta allows)'], limit: ['Ghee and butter in excess, fried food', 'Cold desserts, heavy dairy'] },
  weight: { dosha: ['kapha'], principles: ['Langhana (lightening) diet: smaller dinners, light breakfasts', 'Warm water sips through the day'], favour: ['Millets, barley, moong', 'Trikatu or ginger before meals', 'Buttermilk with jeera at lunch'], limit: ['Sweets, curd at night, fried food', 'Snacking between meals', 'Daytime sleep'] },
  digestion: { dosha: ['vata', 'pitta'], principles: ['Strengthen agni: eat only when hungry, at fixed times', 'A thin slice of ginger with rock salt 15 minutes before lunch'], favour: ['Moong dal khichdi, takra (buttermilk)', 'Jeera-ajwain-saunf water', 'Cooked vegetables'], limit: ['Incompatible foods (fruit with milk, fish with milk)', 'Cold water with meals', 'Overeating'] },
};

const AYUR_MEALS: MealSlot[] = [
  { time: '06:15', meal: 'On waking (ushapan)', options: ['1 to 2 glasses of warm water', 'Soaked methi seed water (if sugar is high)', 'Warm water with a pinch of haldi'] },
  { time: '08:00', meal: 'Breakfast (light)', options: ['Moong dal chilla with coriander chutney', 'Jowar or ragi dalia with vegetables', 'Vegetable poha with curry leaves'] },
  { time: '12:30', meal: 'Lunch (main meal, agni is strongest)', options: ['Barley or jowar roti, moong dal, lauki or karela sabzi, buttermilk with jeera', 'Old rice (small), sambar with drumstick, cooked greens', 'Millet khichdi with ghee (a teaspoon) and seasonal sabzi'] },
  { time: '16:30', meal: 'Afternoon', options: ['Herbal tea: ginger, tulsi, dalchini (no sugar)', 'Roasted makhana or chana', 'Seasonal fruit (not with milk)'] },
  { time: '19:00', meal: 'Dinner (light, before sunset where possible)', options: ['Moong soup or vegetable soup', 'Light khichdi', 'Steamed vegetables with 1 roti'] },
  { time: '21:30', meal: 'Before bed', options: ['Warm turmeric milk if sugar and digestion allow', 'Triphala with warm water (only if your vaidya advises)'] },
];

export function doshasFromPrakriti(prakriti?: string): Dosha[] {
  if (!prakriti) return [];
  const t = prakriti.toLowerCase();
  const pct = (d: Dosha) => Number(t.match(new RegExp(`${d}\\s*(\\d+)`))?.[1] ?? NaN);
  const named = (['vata', 'pitta', 'kapha'] as Dosha[]).filter(d => t.includes(d));
  if (named.every(d => Number.isFinite(pct(d)))) return named.sort((a, b) => pct(b) - pct(a)).slice(0, 2);
  return named.slice(0, 2);
}

const uniq = (xs: string[]) => [...new Set(xs)];

export function buildDietPlan(opts: { mode: Mode; conditions: string[]; prakriti?: string; condition?: string; vegetarian?: boolean }): DietPlan {
  const conds = opts.condition ? [opts.condition, ...opts.conditions.filter(c => c !== opts.condition)] : opts.conditions;
  if (opts.mode === 'medical') {
    const keys = conds.filter(c => MEDICAL[c]);
    const use = keys.length ? keys.slice(0, 3) : ['general'];
    const meals = MEDICAL_MEALS[use[0]] || DEFAULT_MEDICAL_MEALS;
    return {
      mode: 'medical',
      title: `Clinical diet plan${keys.length ? ` for ${use.map(label).join(', ')}` : ''}`,
      conditions: use,
      principles: uniq(use.flatMap(k => MEDICAL[k].principles)),
      meals: opts.vegetarian ? meals.map(m => ({ ...m, options: m.options.filter(o => !/fish|chicken|egg/i.test(o)) })) : meals,
      favour: uniq(use.flatMap(k => MEDICAL[k].favour)),
      limit: uniq(use.flatMap(k => MEDICAL[k].limit)),
      targets: uniq(use.flatMap(k => MEDICAL[k].targets)),
      notes: ['Portions depend on your weight, activity and medicines. A registered dietitian can fine-tune the numbers.', 'If you take insulin or sulfonylureas, keep meal timings fixed and carry a glucose source.'],
    };
  }
  const condKeys = conds.filter(c => AYUR_CONDITION[c]).slice(0, 3);
  const doshas = doshasFromPrakriti(opts.prakriti);
  const fromConditions = condKeys.flatMap(k => AYUR_CONDITION[k].dosha);
  const balance = uniq([...doshas, ...fromConditions]).slice(0, 2) as Dosha[];
  const dRules = balance.length ? balance : (['kapha'] as Dosha[]);
  return {
    mode: 'ayurveda',
    title: `Ayurvedic ahara plan${opts.prakriti ? ` (${opts.prakriti.split('(')[0].trim()})` : ''}`,
    conditions: condKeys,
    prakriti: opts.prakriti,
    principles: uniq([
      ...condKeys.flatMap(k => AYUR_CONDITION[k].principles),
      ...dRules.flatMap(d => DOSHA_DIET[d].principles),
      'Eat in a calm place, without screens, and stop at three quarters full',
    ]),
    meals: AYUR_MEALS,
    favour: uniq([...condKeys.flatMap(k => AYUR_CONDITION[k].favour), ...dRules.flatMap(d => DOSHA_DIET[d].favour)]),
    limit: uniq([...condKeys.flatMap(k => AYUR_CONDITION[k].limit), ...dRules.flatMap(d => DOSHA_DIET[d].limit)]),
    targets: dRules.map(d => `${d[0].toUpperCase()}${d.slice(1)}: ${DOSHA_DIET[d].tastes}`),
    notes: [
      opts.prakriti ? `Balanced for your prakriti: ${opts.prakriti}.` : 'Take the prakriti quiz in the Heal section so this plan matches your body type.',
      'Herbs can interact with medicines (for example methi, karela and giloy can lower sugar further). Keep your doctor informed and never stop prescribed medicine.',
    ],
  };
}

export const CONDITION_LABEL: Record<string, string> = {
  diabetes: 'Diabetes', thyroid: 'Thyroid', fatty_liver: 'Fatty liver', cholesterol: 'Cholesterol', sleep: 'Sleep',
  stress: 'Stress', weight: 'Weight', digestion: 'Digestion', breathing: 'Breathing', joint_pain: 'Joint pain',
  skin: 'Skin', habitual: 'Habits', other: 'Other', general: 'General health',
};

export function label(c: string) {
  return CONDITION_LABEL[c] || c.replace(/_/g, ' ');
}

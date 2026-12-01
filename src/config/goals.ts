import type { CropRegionId } from './cropRegions';

export type GoalType = 'step' | 'progress';

export type GoalId = 'clear-skin' | 'tan-contour' | 'white-teeth' | 'grow-brows' | 'grow-lashes' | 'grow-hair';

export interface GoalDefinition {
  id: GoalId;
  name: string;
  type: GoalType;
  /** Position in the step path (steps only, 1-based). */
  order?: number;
  /** Which part of the face the progress photo is cropped to. */
  cropRegion: CropRegionId;
  /** One line shown under the name. */
  summary: string;
  /** What to do when taking the photo, shown on the camera screen. */
  photoHint: string;
  /** Short, practical and safe tips. */
  tips: string[];
  /** Default photo reminder interval, in days (0 = off). */
  defaultReminderDays: number;
}

export const GOALS: GoalDefinition[] = [
  {
    id: 'clear-skin',
    name: 'Clear skin',
    type: 'step',
    order: 1,
    cropRegion: 'face',
    summary: 'Calm, even, breakout-free skin.',
    photoHint: 'No makeup, neutral face, same light each time',
    defaultReminderDays: 7,
    tips: [
      'Wash twice a day with a gentle, fragrance-free cleanser.',
      'Moisturise daily and wear SPF 30+ every morning.',
      'Add one active at a time (e.g. salicylic acid or adapalene), and patch-test it first.',
      'Don’t pick or squeeze spots. It leads to marks and scars.',
      'Change your pillowcase weekly and keep phone screens clean.',
      'See a dermatologist or doctor for painful or persistent acne.',
    ],
  },
  {
    id: 'tan-contour',
    name: 'Tan skin with contour',
    type: 'step',
    order: 2,
    cropRegion: 'faceContour',
    summary: 'A natural glow with defined cheekbones and jaw.',
    photoHint: 'Face straight on, chin level, jaw relaxed',
    defaultReminderDays: 7,
    tips: [
      'Use self-tanner or tanning drops. Skip sunbeds and UV tanning.',
      'Patch-test a new tanner on a small area 24 hours before using it on your face.',
      'Exfoliate the day before, then apply on clean, moisturised skin.',
      'Build colour gradually and blend into your hairline, ears and neck.',
      'Contour with a matte shade 1–2 tones darker under the cheekbones and along the jaw.',
      'Self-tan is not sun protection, so keep wearing SPF.',
    ],
  },
  {
    id: 'white-teeth',
    name: 'White teeth',
    type: 'step',
    order: 3,
    cropRegion: 'mouth',
    summary: 'A brighter, healthier smile.',
    photoHint: 'Smile wide so your teeth show, same smile each time',
    defaultReminderDays: 7,
    tips: [
      'Brush for 2 minutes twice a day with fluoride toothpaste, and floss daily.',
      'Use whitening toothpaste or dentist-approved strips exactly as the pack says.',
      'Stop whitening if your teeth or gums get sensitive.',
      'Cut back on coffee, tea, red wine and smoking, and rinse with water after.',
      'Avoid DIY hacks like lemon juice or charcoal scrubs. They wear down enamel.',
      'Get a professional clean and ask your dentist before stronger bleaching.',
    ],
  },
  {
    id: 'grow-brows',
    name: 'Grow brows',
    type: 'progress',
    cropRegion: 'brows',
    summary: 'Fuller, fluffier brows.',
    photoHint: 'Look straight ahead and relax your forehead',
    defaultReminderDays: 7,
    tips: [
      'Stop plucking and let them grow for 8–12 weeks before shaping.',
      'Brush them up daily with a clean spoolie.',
      'If you try a brow serum or castor oil, patch-test first and keep it out of your eyes.',
      'Eat enough protein, iron and zinc.',
      'When they’ve grown in, trim strays instead of over-plucking.',
    ],
  },
  {
    id: 'grow-lashes',
    name: 'Grow lashes',
    type: 'progress',
    cropRegion: 'eyes',
    summary: 'Longer, healthier lashes.',
    photoHint: 'Eyes wide open, looking at the camera',
    defaultReminderDays: 7,
    tips: [
      'Remove eye makeup gently every night and don’t rub your eyes.',
      'Take a break from lash curlers, strip lashes and extensions.',
      'Patch-test any lash serum, apply only along the lash line, and stop if it irritates.',
      'Prescription lash treatments need a doctor’s advice.',
      'Replace mascara every 3 months to avoid eye infections.',
    ],
  },
  {
    id: 'grow-hair',
    name: 'Grow hair',
    type: 'progress',
    cropRegion: 'hair',
    summary: 'Longer, thicker hair and a stronger hairline.',
    photoHint: 'Hair styled the same way, top of your head in frame',
    defaultReminderDays: 14,
    tips: [
      'Be patient: hair grows about 1 cm (½ inch) a month.',
      'Trim split ends every 8–12 weeks.',
      'Use a gentle shampoo, condition, and keep heat styling low.',
      'Avoid tight hairstyles that pull at your hairline.',
      'Eat enough protein. If you’re shedding, ask a doctor to check iron and vitamin D.',
      'For thinning, talk to a doctor about proven options before buying supplements.',
    ],
  },
];

export const GOALS_BY_ID: Record<GoalId, GoalDefinition> = Object.fromEntries(
  GOALS.map((goal) => [goal.id, goal]),
) as Record<GoalId, GoalDefinition>;

export const STEP_GOALS = GOALS.filter((goal) => goal.type === 'step').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const PROGRESS_GOALS = GOALS.filter((goal) => goal.type === 'progress');

export function isGoalId(value: string | undefined): value is GoalId {
  return value !== undefined && value in GOALS_BY_ID;
}

import type { RankTier } from './types.ts';

export const AMAZON_RANKS: readonly RankTier[] = [
  {
    tier: 1,
    id: 'ant',
    name: 'Leafcutter Ant',
    shortName: 'Ant',
    minXp: 0,
    accentHex: '#F43F5E',
    badgeBgHex: '#4C0519',
    difficultyLabel: 'Foundations · Tier I',
    habitatNote: 'Forest Floor Forager — nimble, tireless, and sharp on fundamentals.',
    imageUrl: '/src/assets/images/badge_leafcutter_ant_1795843048488.jpg',
  },
  {
    tier: 2,
    id: 'frog',
    name: 'Poison Dart Frog',
    shortName: 'Dart Frog',
    minXp: 1000,
    accentHex: '#22D3EE',
    badgeBgHex: '#083344',
    difficultyLabel: 'Apprentice · Tier II',
    habitatNote: 'Understory Striker — vibrant speed with precise elemental strikes.',
  },
  {
    tier: 3,
    id: 'boa',
    name: 'Emerald Tree Boa',
    shortName: 'Tree Boa',
    minXp: 2500,
    accentHex: '#22C55E',
    badgeBgHex: '#052E16',
    difficultyLabel: 'Adept · Tier III',
    habitatNote: 'Mid-Canopy Tactician — patient combos that coil around tough problems.',
  },
  {
    tier: 4,
    id: 'toucan',
    name: 'Toco Toucan',
    shortName: 'Toucan',
    minXp: 5000,
    accentHex: '#F5B82E',
    badgeBgHex: '#451A03',
    difficultyLabel: 'Scholar · Tier IV',
    habitatNote: 'High-Branch Scout — keen eye across multi-step math and world history.',
  },
  {
    tier: 5,
    id: 'otter',
    name: 'Giant River Otter',
    shortName: 'River Otter',
    minXp: 8500,
    accentHex: '#38BDF8',
    badgeBgHex: '#0C4A6E',
    difficultyLabel: 'Veteran · Tier V',
    habitatNote: 'Tributary Commander — thrives in synchronized 2v2 river teamwork.',
  },
  {
    tier: 6,
    id: 'capybara',
    name: 'Capybara Guardian',
    shortName: 'Capybara',
    minXp: 13000,
    accentHex: '#FB923C',
    badgeBgHex: '#431407',
    difficultyLabel: 'Master · Tier VI',
    habitatNote: 'Floodplain Bastion — unshakeable poise under high-tier trivia pressure.',
  },
  {
    tier: 7,
    id: 'eagle',
    name: 'Harpy Eagle',
    shortName: 'Harpy Eagle',
    minXp: 19000,
    accentHex: '#E2E8F0',
    badgeBgHex: '#1E293B',
    difficultyLabel: 'Grandmaster · Tier VII',
    habitatNote: 'Emergent Sovereign — commands the upper canopy with razor precision.',
  },
  {
    tier: 8,
    id: 'jaguar',
    name: 'Apex Jaguar',
    shortName: 'Jaguar',
    minXp: 27000,
    accentHex: '#FBBF24',
    badgeBgHex: '#422006',
    difficultyLabel: 'Apex Legend · Tier VIII',
    habitatNote: 'Ruler of the Amazon — masters Tier VIII problems across all disciplines.',
    imageUrl: '/src/assets/images/badge_jaguar_apex_1795843048437.jpg',
  },
] as const;

export function getRankByXp(xp: number): RankTier {
  let current = AMAZON_RANKS[0];
  for (const rank of AMAZON_RANKS) {
    if (xp >= rank.minXp) {
      current = rank;
    }
  }
  return current;
}

export function getNextRank(tier: number): RankTier | null {
  return AMAZON_RANKS.find((r) => r.tier === tier + 1) ?? null;
}

export function getRankProgress(xp: number): {
  current: RankTier;
  next: RankTier | null;
  percent: number;
  xpIntoRank: number;
  xpNeededForNext: number;
} {
  const current = getRankByXp(xp);
  const next = getNextRank(current.tier);
  if (!next) {
    return {
      current,
      next: null,
      percent: 100,
      xpIntoRank: xp - current.minXp,
      xpNeededForNext: 0,
    };
  }
  const span = next.minXp - current.minXp;
  const into = Math.max(0, xp - current.minXp);
  const percent = Math.min(100, Math.round((into / span) * 100));
  return {
    current,
    next,
    percent,
    xpIntoRank: into,
    xpNeededForNext: Math.max(0, next.minXp - xp),
  };
}

import { Rank, StatKey, Stats } from './types';

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function xpForNextLevel(level: number): number {
  return Math.floor(100 * Math.pow(level, 1.5));
}

export function getRank(level: number): Rank {
  if (level >= 50) return 'S';
  if (level >= 35) return 'A';
  if (level >= 20) return 'B';
  if (level >= 10) return 'C';
  if (level >= 5) return 'D';
  return 'E';
}

export function applyXp(
  currentLevel: number,
  currentXp: number,
  currentStats: Stats,
  stat: StatKey,
  amount: number
): { level: number; xp: number; stats: Stats; leveledUp: boolean } {
  if (amount <= 0) {
    return { level: currentLevel, xp: currentXp, stats: currentStats, leveledUp: false };
  }

  let level = currentLevel;
  let xp = currentXp + amount;
  let leveledUp = false;
  const stats: Stats = { ...currentStats };

  stats[stat] += Math.max(1, Math.round(amount / 15));

  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
    leveledUp = true;
    // Small all-stat boost on level up
    stats.STR += 1;
    stats.AGI += 1;
    stats.VIT += 1;
    stats.INT += 1;
    stats.WIL += 1;
  }

  return { level, xp, stats, leveledUp };
}
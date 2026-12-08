export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export type StatKey = 'STR' | 'AGI' | 'VIT' | 'INT' | 'WIL';

export type Stats = Record<StatKey, number>;

export interface StudySubject {
  id: string;
  name: string;
  dailyTargetMins: number;
  todayMins: number;
}

export interface WorkoutSet {
  weightKg: number;
  reps: number;
}

export interface WorkoutEntry {
  id: string;
  exercise: string;
  sets: WorkoutSet[];
  totalVolume: number;
  date: string;
  xpEarned: number;
  isPr: boolean;
}

export interface AppState {
  hunterName: string;
  level: number;
  xp: number;
  stats: Stats;
  lastDate: string;

  waterMl: number;
  waterTargetMl: number;
  waterXpAwarded: number;

  steps: number;
  stepsTarget: number;
  stepsXpAwarded: number;

  calories: number;
  caloriesTarget: number;
  proteinG: number;
  proteinTargetG: number;
  dietClaimedToday: boolean;

  subjects: StudySubject[];
  workouts: WorkoutEntry[];
}
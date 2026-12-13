import type { GameData, PlayerProgress } from '../types/game';

const STORAGE_KEY = 'grammar-quest.progress.v1';

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dailyTaskId(data: GameData, dateKey: string): string {
  const seed = [...dateKey].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return data.tasks[seed % data.tasks.length].id;
}

export function createInitialProgress(data: GameData): PlayerProgress {
  const today = localDateKey();
  return {
    playerName: 'Исследователь',
    xp: 0,
    streak: 0,
    bestStreak: 0,
    unlockedLevel: 1,
    completedTaskIds: [],
    levelStats: {},
    topicStats: {},
    mistakes: [],
    achievements: [],
    vocabulary: {},
    participleBest: {},
    participlePracticeBest: {},
    gerundBest: {},
    gerundPracticeBest: {},
    adverbBest: {},
    adverbPracticeBest: {},
    serviceWordsBest: {},
    serviceWordsPracticeBest: {},
    daily: { date: today, completed: 0, target: 3, taskId: dailyTaskId(data, today) },
    settings: { sound: true, animations: true, highContrast: false, teacherMode: false },
    lastPlayedAt: new Date().toISOString(),
  };
}

function refreshDaily(progress: PlayerProgress, data: GameData): PlayerProgress {
  const today = localDateKey();
  if (progress.daily?.date === today) return progress;
  return {
    ...progress,
    daily: { date: today, completed: 0, target: 3, taskId: dailyTaskId(data, today) },
  };
}

export function loadProgress(data: GameData): PlayerProgress {
  const fallback = createInitialProgress(data);
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved) as Partial<PlayerProgress>;
    return refreshDaily(
      {
        ...fallback,
        ...parsed,
        settings: { ...fallback.settings, ...parsed.settings },
        daily: { ...fallback.daily, ...parsed.daily },
        levelStats: parsed.levelStats ?? {},
        topicStats: parsed.topicStats ?? {},
        mistakes: parsed.mistakes ?? [],
        achievements: parsed.achievements ?? [],
        vocabulary: parsed.vocabulary ?? {},
        participleBest: parsed.participleBest ?? {},
        participlePracticeBest: parsed.participlePracticeBest ?? {},
        gerundBest: parsed.gerundBest ?? {},
        gerundPracticeBest: parsed.gerundPracticeBest ?? {},
        adverbBest: parsed.adverbBest ?? {},
        adverbPracticeBest: parsed.adverbPracticeBest ?? {},
        serviceWordsBest: parsed.serviceWordsBest ?? {},
        serviceWordsPracticeBest: parsed.serviceWordsPracticeBest ?? {},
        completedTaskIds: parsed.completedTaskIds ?? [],
      },
      data,
    );
  } catch {
    return fallback;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

export function clearProgress(): void {
  localStorage.removeItem(STORAGE_KEY);
}

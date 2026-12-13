import type {
  AchievementDefinition,
  AnswerResult,
  GameData,
  Level,
  PlayerProgress,
  Task,
} from '../types/game';

export type TaskAnswer = number[] | string | Record<string, string>;

function normalize(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('ru-RU')
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1');
}

function sameNumbers(left: number[], right: number[]): boolean {
  if (left.length !== right.length) return false;
  const a = [...left].sort((x, y) => x - y);
  const b = [...right].sort((x, y) => x - y);
  return a.every((item, index) => item === b[index]);
}

export function checkTaskAnswer(task: Pick<Task, 'type' | 'payload'>, answer: TaskAnswer): boolean {
  if (task.type === 'choice') {
    return Array.isArray(answer) && sameNumbers(answer, (task.payload as { correct: number[] }).correct);
  }

  if (task.type === 'gap' || task.type === 'edit') {
    const answers = (task.payload as { answers: string[] }).answers;
    return typeof answer === 'string' && answers.some((value) => normalize(value) === normalize(answer));
  }

  if (task.type === 'classify') {
    if (Array.isArray(answer) || typeof answer === 'string') return false;
    const items = (task.payload as { items: Array<{ id: string; category: string }> }).items;
    return items.every((item) => answer[item.id] === item.category);
  }

  if (task.type === 'match') {
    if (Array.isArray(answer) || typeof answer === 'string') return false;
    const pairs = (task.payload as { pairs: Array<{ left: string; right: string }> }).pairs;
    return pairs.every((pair) => answer[pair.left] === pair.right);
  }

  return false;
}

function achievementReached(
  achievement: AchievementDefinition,
  progress: PlayerProgress,
): boolean {
  const { kind, value } = achievement.condition;
  if (kind === 'xp') return progress.xp >= value;
  if (kind === 'streak') return progress.bestStreak >= value;
  if (kind === 'tasks') return progress.completedTaskIds.length >= value;
  if (kind === 'levels') {
    return Object.values(progress.levelStats).filter((stat) => stat.completed).length >= value;
  }
  return false;
}

export function awardAchievements(progress: PlayerProgress, data: GameData): PlayerProgress {
  const newlyEarned = data.achievements
    .filter((achievement) => achievementReached(achievement, progress))
    .map((achievement) => achievement.id);
  return { ...progress, achievements: [...new Set([...progress.achievements, ...newlyEarned])] };
}

export function applyAnswer(
  progress: PlayerProgress,
  task: Task,
  correct: boolean,
  hintUsed: boolean,
  data: GameData,
): { progress: PlayerProgress; result: AnswerResult } {
  const nextStreak = correct ? progress.streak + 1 : 0;
  const streakBonus = correct ? Math.min(Math.max(nextStreak - 1, 0) * 2, 10) : 0;
  const earnedXp = correct ? Math.max(task.xp - (hintUsed ? 5 : 0), 5) + streakBonus : 0;
  const previousTopic = progress.topicStats[task.topicId] ?? { correct: 0, total: 0 };
  const existingMistake = progress.mistakes.find((mistake) => mistake.taskId === task.id);
  const mistakes = correct
    ? progress.mistakes.filter((mistake) => mistake.taskId !== task.id)
    : [
        ...progress.mistakes.filter((mistake) => mistake.taskId !== task.id),
        {
          taskId: task.id,
          attempts: (existingMistake?.attempts ?? 0) + 1,
          lastAttemptAt: new Date().toISOString(),
        },
      ];

  let updated: PlayerProgress = {
    ...progress,
    xp: progress.xp + earnedXp,
    streak: nextStreak,
    bestStreak: Math.max(progress.bestStreak, nextStreak),
    completedTaskIds: correct
      ? [...new Set([...progress.completedTaskIds, task.id])]
      : progress.completedTaskIds,
    topicStats: {
      ...progress.topicStats,
      [task.topicId]: {
        correct: previousTopic.correct + (correct ? 1 : 0),
        total: previousTopic.total + 1,
      },
    },
    mistakes,
    daily: {
      ...progress.daily,
      completed: correct ? Math.min(progress.daily.completed + 1, progress.daily.target) : progress.daily.completed,
    },
    lastPlayedAt: new Date().toISOString(),
  };
  updated = awardAchievements(updated, data);
  return { progress: updated, result: { correct, earnedXp, streakBonus } };
}

export function completeLevel(
  progress: PlayerProgress,
  level: Level,
  correctCount: number,
  totalCount: number,
  data: GameData,
): { progress: PlayerProgress; accuracy: number; passed: boolean; rewardXp: number } {
  const accuracy = totalCount === 0 ? 0 : Math.round((correctCount / totalCount) * 100);
  const passed = accuracy >= level.requiredAccuracy;
  const previous = progress.levelStats[String(level.id)];
  const firstPass = passed && !previous?.completed;
  const unlockedLevel = passed ? Math.min(level.id + 1, data.levels.length) : progress.unlockedLevel;
  const rewardXp = firstPass ? level.rewardXp : 0;

  let updated: PlayerProgress = {
    ...progress,
    xp: progress.xp + rewardXp,
    unlockedLevel: Math.max(progress.unlockedLevel, unlockedLevel),
    levelStats: {
      ...progress.levelStats,
      [String(level.id)]: {
        correct: correctCount,
        total: totalCount,
        bestAccuracy: Math.max(previous?.bestAccuracy ?? 0, accuracy),
        completed: Boolean(previous?.completed || passed),
      },
    },
  };
  updated = awardAchievements(updated, data);
  return { progress: updated, accuracy, passed, rewardXp };
}

export function getXpBand(xp: number): { current: number; target: number; percent: number } {
  const target = 250;
  const current = xp % target;
  return { current, target, percent: Math.round((current / target) * 100) };
}

export function getTopicAccuracy(progress: PlayerProgress, topicId: string): number | null {
  const stat = progress.topicStats[topicId];
  if (!stat?.total) return null;
  return Math.round((stat.correct / stat.total) * 100);
}

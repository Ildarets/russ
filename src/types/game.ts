import type { VocabularyProgress } from '../lib/vocabulary';

export type TaskType = 'choice' | 'gap' | 'classify' | 'edit' | 'match';

export interface Topic {
  id: string;
  title: string;
  shortTitle: string;
  color: string;
}

export interface Level {
  id: number;
  title: string;
  subtitle: string;
  topicIds: string[];
  taskIds: string[];
  requiredAccuracy: number;
  rewardXp: number;
}

export interface ChoicePayload {
  mode: 'single' | 'multiple';
  options: string[];
  correct: number[];
}

export interface GapPayload {
  before: string;
  after: string;
  answers: string[];
  options?: string[];
}

export interface ClassifyItem {
  id: string;
  text: string;
  category: string;
}

export interface ClassifyPayload {
  categories: string[];
  items: ClassifyItem[];
}

export interface EditPayload {
  text: string;
  answers: string[];
}

export interface MatchPair {
  left: string;
  right: string;
}

export interface MatchPayload {
  pairs: MatchPair[];
}

export interface Task {
  id: string;
  levelId: number;
  topicId: string;
  type: TaskType;
  prompt: string;
  instruction: string;
  xp: number;
  hint: string;
  explanation: string;
  payload: ChoicePayload | GapPayload | ClassifyPayload | EditPayload | MatchPayload;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  condition: { kind: 'xp' | 'streak' | 'tasks' | 'levels'; value: number };
}

export interface GameData {
  meta: { title: string; version: number; locale: string };
  topics: Topic[];
  levels: Level[];
  tasks: Task[];
  achievements: AchievementDefinition[];
}

export interface LevelStat {
  correct: number;
  total: number;
  bestAccuracy: number;
  completed: boolean;
}

export interface TopicStat {
  correct: number;
  total: number;
}

export interface MistakeRecord {
  taskId: string;
  attempts: number;
  lastAttemptAt: string;
}

export interface Settings {
  sound: boolean;
  animations: boolean;
  highContrast: boolean;
  teacherMode: boolean;
}

export interface PlayerProgress {
  playerName: string;
  xp: number;
  streak: number;
  bestStreak: number;
  unlockedLevel: number;
  completedTaskIds: string[];
  levelStats: Record<string, LevelStat>;
  topicStats: Record<string, TopicStat>;
  mistakes: MistakeRecord[];
  achievements: string[];
  vocabulary: VocabularyProgress;
  participleBest: Partial<Record<string, number>>;
  participlePracticeBest: Partial<Record<string, number>>;
  gerundBest: Partial<Record<string, number>>;
  gerundPracticeBest: Partial<Record<string, number>>;
  adverbBest: Partial<Record<string, number>>;
  adverbPracticeBest: Partial<Record<string, number>>;
  serviceWordsBest: Partial<Record<string, number>>;
  serviceWordsPracticeBest: Partial<Record<string, number>>;
  daily: { date: string; completed: number; target: number; taskId: string };
  settings: Settings;
  lastPlayedAt: string;
}

export type Screen = 'home' | 'map' | 'vocabulary' | 'participle' | 'gerund' | 'adverb' | 'serviceWords' | 'task' | 'result' | 'profile' | 'mistakes' | 'settings' | 'teacher';

export interface AnswerResult {
  correct: boolean;
  earnedXp: number;
  streakBonus: number;
}

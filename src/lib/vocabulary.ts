export interface VocabularyEntry {
  id: string;
  spelling: string;
  meaning: string;
  example: string;
  distractors: readonly string[];
}

export type VocabularyProgress = Record<string, 'learned' | 'review'>;

export function revealSpelling(spelling: string): string {
  return spelling.replace(/\[([^\]]+)\]/g, '$1');
}

export function maskSpelling(spelling: string): string {
  return spelling.replace(/\[([^\]]+)\]/g, (_, letters: string) => '_'.repeat(letters.length));
}

export function normalizeSpelling(value: string): string {
  return value.trim().normalize('NFC').toLocaleLowerCase('ru-RU');
}

export function matchesSpelling(entry: VocabularyEntry, answer: string): boolean {
  return normalizeSpelling(answer) === revealSpelling(entry.spelling);
}

export function quizChoices(entry: VocabularyEntry, random = Math.random): string[] {
  const options = [...entry.distractors];
  options.splice(Math.floor(random() * (options.length + 1)), 0, revealSpelling(entry.spelling));
  return options;
}

export function buildWordRound(
  entries: readonly VocabularyEntry[],
  progress: VocabularyProgress,
  reviewOnly: boolean,
): VocabularyEntry[] {
  const review = entries.filter(({ id }) => progress[id] === 'review');
  if (reviewOnly) return review.slice(0, 8);
  const queue = [...review, ...entries.filter(({ id }) => !progress[id])].slice(0, 8);
  const learned = entries.filter(({ id }) => progress[id] === 'learned');
  while (queue.length < 8 && learned.length) {
    queue.push(learned.splice(Math.floor(Math.random() * learned.length), 1)[0]);
  }
  return queue;
}

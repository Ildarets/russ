import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadProgress, saveProgress } from '../src/lib/storage.ts';
import { buildWordRound, maskSpelling, matchesSpelling, quizChoices, revealSpelling } from '../src/lib/vocabulary.ts';

const entries = JSON.parse(readFileSync(new URL('../src/data/vocabulary.json', import.meta.url), 'utf8'));
const gameData = JSON.parse(readFileSync(new URL('../src/data/gameData.json', import.meta.url), 'utf8'));

test('each card has a unique word, a marked spelling and an example using that word', () => {
  assert.equal(entries.length, 124);
  assert.equal(new Set(entries.map(({ id }) => id)).size, entries.length);
  assert.equal(new Set(entries.map(({ spelling }) => revealSpelling(spelling))).size, entries.length);
  for (const entry of entries) {
    const word = revealSpelling(entry.spelling);
    assert.match(word, /^[а-яё]+$/);
    assert.match(maskSpelling(entry.spelling), /_/);
    assert.equal(maskSpelling(entry.spelling).length, word.length);
    assert.ok(entry.example.toLowerCase().includes(word), entry.id);
    assert.ok(matchesSpelling(entry, ` ${word.toUpperCase()} `));
    assert.ok(!matchesSpelling(entry, word.slice(1)));
  }
});

test('every quiz question has three distinct Cyrillic options and exactly one correct spelling', () => {
  const foldYo = (word) => word.replaceAll('ё', 'е');
  const validWords = new Set(entries.map(({ spelling }) => foldYo(revealSpelling(spelling))));
  for (const entry of entries) {
    for (const [position, random] of [0, 0.4, 0.9].entries()) {
      const options = quizChoices(entry, () => random);
      assert.equal(options.length, 3, entry.id);
      assert.equal(new Set(options.map(foldYo)).size, 3, entry.id);
      assert.ok(matchesSpelling(entry, options[position]), entry.id);
      assert.equal(options.filter((option) => validWords.has(foldYo(option))).length, 1, entry.id);
      for (const option of options) assert.match(option, /^[а-яё]+$/);
    }
  }
});

test('rounds prioritize mistakes and new words and contain at most eight distinct words', () => {
  const learned = entries[0];
  const mistake = entries.at(-1);
  const progress = { [learned.id]: 'learned', [mistake.id]: 'review' };
  const round = buildWordRound(entries, progress, false);
  assert.equal(round[0], mistake);
  assert.equal(round.length, 8);
  assert.ok(!round.includes(learned));
  assert.deepEqual(buildWordRound(entries, progress, true), [mistake]);
  assert.deepEqual(buildWordRound(entries, {}, true), []);
  const allLearned = Object.fromEntries(entries.map(({ id }) => [id, 'learned']));
  assert.equal(new Set(buildWordRound(entries, allLearned, false)).size, 8);
});

test('existing quest saves gain vocabulary progress without losing XP', () => {
  let stored = JSON.stringify({ xp: 120 });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => stored, setItem: (_, value) => { stored = value; } },
  });
  try {
    const progress = loadProgress(gameData);
    assert.equal(progress.xp, 120);
    assert.deepEqual(progress.vocabulary, {});
    saveProgress({ ...progress, vocabulary: { akkuratno: 'review' } });
    assert.deepEqual(loadProgress(gameData).vocabulary, { akkuratno: 'review' });
  } finally {
    delete globalThis.localStorage;
  }
});

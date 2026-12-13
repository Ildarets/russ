import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adverbLessons, gerundLessons, participleLessons, serviceWordGroups, serviceWordLessons } from '../src/data/grammarLessons.ts';
import { checkTaskAnswer } from '../src/lib/game.ts';
import { loadProgress, saveProgress } from '../src/lib/storage.ts';

const gameData = JSON.parse(readFileSync(new URL('../src/data/gameData.json', import.meta.url), 'utf8'));

function assertLessons(lessons, ids, exerciseCount, requiresHints = false) {
  assert.deepEqual(lessons.map(({ id }) => id), ids);
  for (const lesson of lessons) {
    assert.ok(lesson.rules.length >= 3, lesson.id);
    assert.ok(lesson.examples.every(({ text, note }) => /\[[^\]]+\]/.test(text) && note), lesson.id);
    assert.equal(lesson.exercises.length, exerciseCount, lesson.id);
    assert.equal(new Set(lesson.exercises.map(({ prompt }) => prompt)).size, exerciseCount, lesson.id);
    if (requiresHints) {
      assert.equal(lesson.hintOrder.length, exerciseCount, lesson.id);
      for (const index of lesson.hintOrder) assert.ok(lesson.rules[index]?.hint?.trim(), lesson.id);
    }
    for (const exercise of lesson.exercises) {
      const { type, payload } = exercise;
      assert.ok(exercise.explanation.trim(), lesson.id);
      if (type === 'choice') {
        assert.equal(payload.options.length, new Set(payload.options).size);
        assert.ok(payload.correct.every((index) => index >= 0 && index < payload.options.length));
        assert.ok(checkTaskAnswer(exercise, [...payload.correct].reverse()));
        assert.ok(!checkTaskAnswer(exercise, []));
      } else {
        assert.ok(checkTaskAnswer(exercise, payload.answers[0]));
        assert.ok(!checkTaskAnswer(exercise, type === 'edit' ? payload.text : '?'));
        if (type === 'gap') assert.ok(payload.options.includes(payload.answers[0]));
      }
    }
  }
}

test('participle lessons have eight checked exercises with rule hints in each section', () => {
  assertLessons(participleLessons, ['basics', 'voice', 'suffixes', 'phrase', 'n-nn', 'ne'], 8, true);
});

test('gerund lessons have eight checked exercises with rule hints in each section', () => {
  assertLessons(gerundLessons, ['basics', 'formation', 'phrase', 'commas', 'ne', 'subject'], 8, true);
});

test('adverb lessons have eight checked exercises with rule hints in each section', () => {
  assertLessons(adverbLessons, ['basics', 'meaning', 'comparison', 'spelling', 'ne-ni', 'endings'], 8, true);
});

test('four separate service-word topics each have two sections and sixteen checked exercises', () => {
  assertLessons(serviceWordLessons, ['basics', 'prepositions', 'preposition-spelling', 'conjunctions', 'conjunction-spelling', 'particles', 'interjection-basics', 'interjection-spelling'], 8);
  assert.deepEqual(serviceWordGroups.map(({ id }) => id), ['preposition', 'conjunction', 'particle', 'interjection']);
  const groupedIds = serviceWordGroups.flatMap(({ lessonIds }) => lessonIds);
  assert.deepEqual(groupedIds.sort(), serviceWordLessons.map(({ id }) => id).sort());
  for (const { lessonIds } of serviceWordGroups) assert.equal(lessonIds.length, 2);
});

test('new lesson scores keep older scores, vocabulary and XP in an existing profile', () => {
  let saved = JSON.stringify({ xp: 120, vocabulary: { akkuratno: 'learned' }, participleBest: { basics: 4, phrase: 2 }, gerundBest: { basics: 3 }, adverbBest: { basics: 2, comparison: 4 } });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
  });
  try {
    const old = loadProgress(gameData);
    assert.deepEqual(old.serviceWordsBest, {});
    saveProgress({ ...old, serviceWordsBest: { basics: 2, particles: 4 } });
    const restored = loadProgress(gameData);
    assert.deepEqual(restored.participleBest, { basics: 4, phrase: 2 });
    assert.deepEqual(restored.gerundBest, { basics: 3 });
    assert.deepEqual(restored.adverbBest, { basics: 2, comparison: 4 });
    assert.deepEqual(restored.serviceWordsBest, { basics: 2, particles: 4 });
    assert.equal(restored.xp, 120);
    assert.equal(restored.vocabulary.akkuratno, 'learned');
  } finally {
    delete globalThis.localStorage;
  }
});

test('legacy four-question scores survive expanded eight-question rounds in every lesson', () => {
  let saved = JSON.stringify({ serviceWordsBest: { prepositions: 4, particles: 2 }, participleBest: { basics: 3 }, gerundBest: { basics: 4 }, adverbBest: { basics: 2 } });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
  });
  try {
    const old = loadProgress(gameData);
    assert.deepEqual(old.serviceWordsPracticeBest, {});
    assert.deepEqual(old.participlePracticeBest, {});
    assert.deepEqual(old.gerundPracticeBest, {});
    assert.deepEqual(old.adverbPracticeBest, {});
    saveProgress({ ...old, serviceWordsPracticeBest: { prepositions: 7, 'interjection-basics': 8 },
      participlePracticeBest: { basics: 6 }, gerundPracticeBest: { basics: 7 }, adverbPracticeBest: { basics: 8 } });
    const restored = loadProgress(gameData);
    assert.deepEqual(restored.serviceWordsBest, { prepositions: 4, particles: 2 });
    assert.deepEqual(restored.serviceWordsPracticeBest, { prepositions: 7, 'interjection-basics': 8 });
    assert.deepEqual(restored.participleBest, { basics: 3 });
    assert.deepEqual(restored.gerundBest, { basics: 4 });
    assert.deepEqual(restored.adverbBest, { basics: 2 });
    assert.deepEqual(restored.participlePracticeBest, { basics: 6 });
    assert.deepEqual(restored.gerundPracticeBest, { basics: 7 });
    assert.deepEqual(restored.adverbPracticeBest, { basics: 8 });
  } finally {
    delete globalThis.localStorage;
  }
});

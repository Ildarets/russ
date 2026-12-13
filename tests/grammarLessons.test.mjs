import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adverbLessons, gerundLessons, participleLessons } from '../src/data/grammarLessons.ts';
import { checkTaskAnswer } from '../src/lib/game.ts';
import { loadProgress, saveProgress } from '../src/lib/storage.ts';

const gameData = JSON.parse(readFileSync(new URL('../src/data/gameData.json', import.meta.url), 'utf8'));

function assertLessons(lessons, ids) {
  assert.deepEqual(lessons.map(({ id }) => id), ids);
  for (const lesson of lessons) {
    assert.ok(lesson.rules.length >= 3, lesson.id);
    assert.ok(lesson.examples.every(({ text, note }) => /\[[^\]]+\]/.test(text) && note), lesson.id);
    assert.equal(lesson.exercises.length, 4, lesson.id);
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

test('participle lessons retain their rules, examples, and checked exercises', () => {
  assertLessons(participleLessons, ['basics', 'voice', 'suffixes', 'phrase', 'n-nn', 'ne']);
});

test('gerund lessons have rules, annotated examples, and four exercises with feedback', () => {
  assertLessons(gerundLessons, ['basics', 'formation', 'phrase', 'commas', 'ne', 'subject']);
});

test('adverb lessons have rules, annotated examples, and four exercises with feedback', () => {
  assertLessons(adverbLessons, ['basics', 'meaning', 'comparison', 'spelling', 'ne-ni', 'endings']);
});

test('new lesson scores keep older scores, vocabulary and XP in an existing profile', () => {
  let saved = JSON.stringify({ xp: 120, vocabulary: { akkuratno: 'learned' }, participleBest: { basics: 4, phrase: 2 }, gerundBest: { basics: 3 } });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
  });
  try {
    const old = loadProgress(gameData);
    assert.deepEqual(old.adverbBest, {});
    saveProgress({ ...old, adverbBest: { basics: 2, comparison: 4 } });
    const restored = loadProgress(gameData);
    assert.deepEqual(restored.participleBest, { basics: 4, phrase: 2 });
    assert.deepEqual(restored.gerundBest, { basics: 3 });
    assert.deepEqual(restored.adverbBest, { basics: 2, comparison: 4 });
    assert.equal(restored.xp, 120);
    assert.equal(restored.vocabulary.akkuratno, 'learned');
  } finally {
    delete globalThis.localStorage;
  }
});

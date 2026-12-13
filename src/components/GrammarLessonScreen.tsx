import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, ChevronRight, Lightbulb, ListChecks, PencilLine, RotateCcw, X } from 'lucide-react';
import type { Lesson, LessonExercise, LessonGroup } from '../data/grammarLessons';
import { checkTaskAnswer, type TaskAnswer } from '../lib/game';
import type { ChoicePayload, EditPayload, GapPayload } from '../types/game';
import TaskRenderer from './TaskRenderer';
import './ParticipleScreen.css';

interface Props {
  title: string;
  lessons: readonly Lesson[];
  groups?: readonly LessonGroup[];
  best: Partial<Record<string, number>>;
  previousBest?: Partial<Record<string, number>>;
  onFinish: (lesson: string, score: number) => void;
}

function HighlightExample({ text }: { text: string }) {
  return <>{text.split(/(\[[^\]]+\])/).map((part, index) => part.startsWith('[')
    ? <mark key={index}>{part.slice(1, -1)}</mark>
    : part)}</>;
}

function correctAnswer(exercise: LessonExercise): string {
  if (exercise.type === 'choice') {
    const { correct, options } = exercise.payload as ChoicePayload;
    return correct.map((index) => options[index]).join('; ');
  }
  if (exercise.type === 'gap') {
    const { before, answers, after } = exercise.payload as GapPayload;
    return `${before}${answers[0]}${after}`;
  }
  return (exercise.payload as EditPayload).answers[0];
}

export default function GrammarLessonScreen({ title, lessons, groups, best, previousBest, onFinish }: Props) {
  const [lessonIndex, setLessonIndex] = useState(() => Math.max(0, lessons.findIndex(({ id }) => id === groups?.[0]?.lessonIds[0])));
  const [mode, setMode] = useState<'rules' | 'practice'>('rules');
  const [practiceOpened, setPracticeOpened] = useState(false);
  const [position, setPosition] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const practiceTabRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const exerciseHeadingRef = useRef<HTMLHeadingElement>(null);
  const hintDialogRef = useRef<HTMLDialogElement>(null);

  const lesson = lessons[lessonIndex];
  const activeGroupIndex = groups?.findIndex(({ lessonIds }) => lessonIds.includes(lesson.id)) ?? -1;
  const activeGroup = groups?.[activeGroupIndex];
  const visibleLessons = activeGroup ? lessons.filter(({ id }) => activeGroup.lessonIds.includes(id)) : lessons;
  const visibleIndex = visibleLessons.indexOf(lesson);
  const nextWithinGroup = visibleLessons[visibleIndex + 1];
  const nextGroup = groups?.[activeGroupIndex + 1];
  const total = lesson.exercises.length;
  const exercise = lesson.exercises[position];
  const hintRuleIndex = lesson.hintOrder?.[position];
  const hintRule = hintRuleIndex === undefined ? undefined : lesson.rules[hintRuleIndex];
  const result = results[position];
  const completed = lessons.filter(({ id, exercises }) => (best[id] ?? -1) >= exercises.length).length;

  useEffect(() => {
    if (mode !== 'practice') return;
    if (finished) exerciseHeadingRef.current?.focus();
    else if (result !== undefined) nextRef.current?.focus();
    else if (exercise.type !== 'gap') exerciseHeadingRef.current?.focus();
  }, [mode, position, attempt, finished, result, exercise.type]);

  const openPractice = () => {
    setPracticeOpened(true);
    setMode('practice');
  };

  const resetAttempt = () => {
    setPosition(0);
    setResults([]);
    setFinished(false);
    setAttempt((current) => current + 1);
  };

  const selectLesson = (index: number, focusHeading = false) => {
    if (index === lessonIndex || !lessons[index]) return;
    setLessonIndex(index);
    setMode('rules');
    setPracticeOpened(false);
    resetAttempt();
    if (focusHeading) headingRef.current?.focus();
  };

  const submit = (answer: TaskAnswer) => {
    if (result !== undefined) return;
    const updated = [...results, checkTaskAnswer(exercise, answer)];
    setResults(updated);
    if (updated.length === total) onFinish(lesson.id, updated.filter(Boolean).length);
  };

  return (
    <section className="page participle-page" aria-labelledby="participle-title">
      <header className="participle-header">
        <div className="participle-title">
          <div className="participle-icon"><BookOpen size={28} aria-hidden /></div>
          <div><span>Русский язык · 7 класс</span><h1 id="participle-title">{title}</h1></div>
        </div>
        <div className="participle-progress">
          <span><strong>{completed} из {lessons.length}</strong> подразделов освоено</span>
          <progress aria-label="Подразделов освоено" value={completed} max={lessons.length} />
        </div>
      </header>

      {groups && (
        <div className="grammar-topic-switch" role="group" aria-label="Темы раздела">
          {groups.map((group) => (
            <button key={group.id} type="button" aria-pressed={activeGroup === group}
              onClick={() => {
                if (activeGroup !== group) selectLesson(lessons.findIndex(({ id }) => id === group.lessonIds[0]));
              }}>
              {group.title}
            </button>
          ))}
        </div>
      )}

      <div className="participle-layout">
        <nav className="participle-contents" aria-label={`Подразделы темы «${activeGroup?.title ?? title}»`}>
          <h2>Подразделы</h2>
          <ol>
            {visibleLessons.map((item, index) => (
              <li key={item.id}>
                <button type="button" aria-current={item === lesson ? 'true' : undefined} onClick={() => selectLesson(lessons.indexOf(item))}>
                  <span className="participle-number" aria-hidden>{String(index + 1).padStart(2, '0')}</span>
                  <span>{item.title}</span>
                  {(best[item.id] ?? -1) >= item.exercises.length
                    ? <><Check size={17} aria-hidden /><span className="sr-only">Освоено</span></>
                    : <ChevronRight size={15} aria-hidden />}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <label className="participle-picker">
          Подраздел
          <select value={lessonIndex} onChange={(event) => selectLesson(Number(event.target.value))}>
            {visibleLessons.map((item, index) => (
              <option value={lessons.indexOf(item)} key={item.id}>{index + 1}. {item.title}</option>
            ))}
          </select>
        </label>

        <article className="participle-lesson" aria-labelledby="participle-lesson-title">
          <header className="participle-lesson-header">
            <span>Подраздел {visibleIndex + 1} из {visibleLessons.length}</span>
            {best[lesson.id] !== undefined && <span>Лучший результат: <strong>{best[lesson.id]}/{total}</strong></span>}
            {best[lesson.id] === undefined && previousBest?.[lesson.id] !== undefined && (
              <span>До расширения: <strong>{previousBest[lesson.id]}/4</strong></span>
            )}
            <h2 id="participle-lesson-title" ref={headingRef} tabIndex={-1}>{lesson.title}</h2>
          </header>
          <div className="participle-modes" role="group" aria-label="Режим подраздела">
            <button type="button" aria-pressed={mode === 'rules'} onClick={() => setMode('rules')}>
              <BookOpen size={17} aria-hidden /> Правила
            </button>
            <button type="button" ref={practiceTabRef} aria-pressed={mode === 'practice'} onClick={openPractice}>
              <PencilLine size={17} aria-hidden /> Упражнения
            </button>
          </div>

          <div hidden={mode !== 'rules'}>
            <dl className="participle-rules">
              {lesson.rules.map(({ label, text }) => (
                <div key={label}><dt>{label}</dt><dd>{text}</dd></div>
              ))}
            </dl>
            <h3 className="participle-examples-title">Разбор примеров</h3>
            <div className="participle-examples">
              {lesson.examples.map(({ text, note }) => (
                <figure key={text}>
                  <blockquote><HighlightExample text={text} /></blockquote>
                  <figcaption>{note}</figcaption>
                </figure>
              ))}
            </div>
            <div className="participle-actions">
              <button className="primary-button" type="button" onClick={() => { openPractice(); practiceTabRef.current?.focus(); }}>
                К упражнениям <ArrowRight size={17} aria-hidden />
              </button>
            </div>
          </div>

          <div hidden={mode !== 'practice'}>
            {finished ? (
              <div className="participle-results">
                <span><ListChecks size={18} aria-hidden /> Итог подраздела</span>
                <h3 ref={exerciseHeadingRef} tabIndex={-1}>Верно: {results.filter(Boolean).length} из {total}</h3>
                <div className="participle-actions">
                  <button className="secondary-button" type="button" onClick={resetAttempt}><RotateCcw size={16} aria-hidden /> Решить ещё раз</button>
                  {nextWithinGroup && (
                    <button className="primary-button" type="button" onClick={() => selectLesson(lessons.indexOf(nextWithinGroup), true)}>
                      Следующий подраздел <ArrowRight size={17} aria-hidden />
                    </button>
                  )}
                  {!nextWithinGroup && nextGroup && (
                    <button className="primary-button" type="button" onClick={() => selectLesson(lessons.findIndex(({ id }) => id === nextGroup.lessonIds[0]), true)}>
                      Тема «{nextGroup.title}» <ArrowRight size={17} aria-hidden />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="participle-exercise-progress">
                  <span>Упражнение {position + 1} из {total}</span>
                  <progress aria-label="Выполнено упражнений" value={results.length} max={total} />
                </div>
                <h3 className="participle-question" ref={exerciseHeadingRef} tabIndex={-1}>{exercise.prompt}</h3>
                <p className="participle-instruction">{exercise.instruction}</p>
                {hintRule?.hint && result === undefined && (
                  <>
                    <button className="secondary-button grammar-hint-button" type="button" aria-haspopup="dialog"
                      onClick={() => hintDialogRef.current?.showModal()}>
                      <Lightbulb size={18} aria-hidden /> Подсказка
                    </button>
                    <dialog className="grammar-hint-dialog" ref={hintDialogRef} aria-labelledby="grammar-hint-title" aria-describedby="grammar-hint-text">
                      <div className="grammar-hint-heading">
                        <Lightbulb size={21} aria-hidden />
                        <h3 id="grammar-hint-title">{hintRule.label}</h3>
                        <button className="icon-button" type="button" title="Закрыть подсказку" aria-label="Закрыть подсказку"
                          onClick={() => hintDialogRef.current?.close()}><X size={19} aria-hidden /></button>
                      </div>
                      <p id="grammar-hint-text">{hintRule.hint}</p>
                    </dialog>
                  </>
                )}
                {practiceOpened && (
                  <TaskRenderer key={`${lesson.id}-${attempt}-${position}`} task={exercise} locked={result !== undefined} onSubmit={submit} />
                )}
                {result !== undefined && (
                  <>
                    <div className={`participle-feedback ${result ? 'correct' : 'incorrect'}`} role="status">
                      {result ? <Check size={20} aria-hidden /> : <X size={20} aria-hidden />}
                      <div>
                        <strong>{result ? 'Верно!' : 'Правильный ответ'}</strong>
                        {!result && <p>{correctAnswer(exercise)}</p>}
                        <p>{exercise.explanation}</p>
                      </div>
                    </div>
                    <div className="participle-actions">
                      <button className="primary-button" ref={nextRef} type="button" onClick={() => {
                        if (position + 1 === total) setFinished(true);
                        else setPosition(position + 1);
                      }}>{position + 1 === total ? 'К результату' : 'Дальше'} <ArrowRight size={17} aria-hidden /></button>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

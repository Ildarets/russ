import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Check, ChevronDown, LibraryBig, ListChecks, PencilLine, RotateCcw, Search, X } from 'lucide-react';
import entries from '../data/vocabulary.json';
import { buildWordRound, maskSpelling, matchesSpelling, normalizeSpelling, quizChoices, revealSpelling, type VocabularyEntry, type VocabularyProgress } from '../lib/vocabulary';
import './VocabularyScreen.css';

const words = [...entries].sort((a, b) => revealSpelling(a.spelling).localeCompare(revealSpelling(b.spelling), 'ru'));
const cardPageSize = 24;

function HighlightedSpelling({ spelling }: { spelling: string }) {
  return <>{spelling.split(/(\[[^\]]+\])/).map((part, index) => part.startsWith('[')
    ? <mark key={index}>{part.slice(1, -1)}</mark>
    : part)}</>;
}

type ExerciseMode = 'practice' | 'quiz';

interface Round {
  questions: { word: VocabularyEntry; choices: string[] }[];
  results: boolean[];
  position: number;
  answer: string;
  finished: boolean;
}

interface Props {
  progress: VocabularyProgress;
  onAnswer: (id: string, correct: boolean) => void;
}

export default function VocabularyScreen({ progress, onAnswer }: Props) {
  const [mode, setMode] = useState<'cards' | ExerciseMode>('cards');
  const [query, setQuery] = useState('');
  const [cardLimit, setCardLimit] = useState(cardPageSize);
  const [rounds, setRounds] = useState<Partial<Record<ExerciseMode, Round>>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const learned = words.filter(({ id }) => progress[id] === 'learned').length;
  const review = words.filter(({ id }) => progress[id] === 'review').length;
  const needle = normalizeSpelling(query).replace(/ё/g, 'е');
  const visibleWords = words.filter(({ spelling }) => revealSpelling(spelling).replace(/ё/g, 'е').includes(needle));
  const round = mode === 'cards' ? undefined : rounds[mode];
  const position = round?.position ?? 0;
  const answer = round?.answer ?? '';
  const question = round?.questions[position];
  const current = question?.word;
  const result = round?.results[position];
  const finished = round?.finished ?? false;

  useEffect(() => {
    if (mode === 'cards') return;
    if (finished) headingRef.current?.focus();
    else if (result !== undefined) nextRef.current?.focus();
    else if (mode === 'practice') inputRef.current?.focus();
    else headingRef.current?.focus();
  }, [mode, round?.questions, position, finished, result]);

  const saveRound = (kind: ExerciseMode, value: Round) => {
    setRounds((previous) => ({ ...previous, [kind]: value }));
  };

  const start = (kind: ExerciseMode, reviewOnly = false) => {
    const queue = buildWordRound(words, progress, reviewOnly);
    if (queue.length === 0) return;
    saveRound(kind, {
      questions: queue.map((word) => ({ word, choices: kind === 'quiz' ? quizChoices(word) : [] })),
      position: 0,
      answer: '',
      results: [],
      finished: false,
    });
    setMode(kind);
  };

  const selectMode = (kind: ExerciseMode) => {
    if (rounds[kind]) setMode(kind);
    else start(kind);
  };

  const check = (value: string) => {
    if (mode === 'cards' || !round || !current || result !== undefined || !value.trim()) return;
    const correct = matchesSpelling(current, value);
    saveRound(mode, { ...round, answer: value, results: [...round.results, correct] });
    onAnswer(current.id, correct);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check(answer);
  };

  const next = () => {
    if (mode === 'cards' || !round) return;
    if (position + 1 === round.questions.length) {
      saveRound(mode, { ...round, finished: true });
    } else {
      saveRound(mode, { ...round, position: position + 1, answer: '' });
    }
  };

  const nextButton = round && (
    <button className="primary-button" type="button" ref={nextRef} onClick={next}>
      {position + 1 === round.questions.length ? 'К результату' : 'Дальше'} <ArrowRight size={18} aria-hidden />
    </button>
  );

  return (
    <section className="page vocab-page" aria-labelledby="vocab-title">
      <header className="vocab-header">
        <div>
          <span className="vocab-kicker"><LibraryBig size={17} aria-hidden /> Орфография</span>
          <h1 id="vocab-title">Словарные слова</h1>
        </div>
        <div className="vocab-stats" aria-live="polite">
          <span><Check size={17} aria-hidden /> <strong>{learned} из {words.length}</strong> освоено</span>
          <button className="vocab-review" type="button" disabled={!review} onClick={() => start(mode === 'quiz' ? 'quiz' : 'practice', true)}>
            <RotateCcw size={16} aria-hidden /> Повторить ошибки <b>{review}</b>
          </button>
        </div>
      </header>

      <div className="vocab-toolbar">
        <div className="vocab-modes" role="group" aria-label="Режим словаря">
          <button type="button" aria-pressed={mode === 'cards'} onClick={() => setMode('cards')}>
            <BookOpen size={17} aria-hidden /> Карточки
          </button>
          <button type="button" aria-pressed={mode === 'practice'} onClick={() => selectMode('practice')}>
            <PencilLine size={17} aria-hidden /> Тренировка
          </button>
          <button type="button" aria-pressed={mode === 'quiz'} onClick={() => selectMode('quiz')}>
            <ListChecks size={17} aria-hidden /> Викторина
          </button>
        </div>
        {mode === 'cards' && (
          <label className="vocab-search">
            <Search size={18} aria-hidden />
            <span className="sr-only">Поиск по словарю</span>
            <input type="search" placeholder="Найти слово" value={query} onChange={(event) => {
              setQuery(event.target.value);
              setCardLimit(cardPageSize);
            }} />
          </label>
        )}
      </div>

      {mode === 'cards' ? (
        visibleWords.length ? (
          <>
          <ul className="vocab-grid">
            {visibleWords.slice(0, cardLimit).map((word) => (
              <li className="vocab-card" key={word.id}>
                <div className="vocab-card-title">
                  <h2><HighlightedSpelling spelling={word.spelling} /></h2>
                  {progress[word.id] && (
                    <span className={`vocab-word-status ${progress[word.id]}`}>
                      {progress[word.id] === 'learned' ? <Check size={17} aria-hidden /> : <RotateCcw size={17} aria-hidden />}
                      <span className="sr-only">{progress[word.id] === 'learned' ? 'Освоено' : 'К повторению'}</span>
                    </span>
                  )}
                </div>
                <p>{word.meaning}</p>
                <p className="vocab-example">{word.example}</p>
              </li>
            ))}
          </ul>
          {cardLimit < visibleWords.length && (
            <button className="secondary-button vocab-more" type="button" onClick={() => setCardLimit(cardLimit + cardPageSize)}>
              Показать ещё <ChevronDown size={17} aria-hidden /> <span>{Math.min(cardLimit, visibleWords.length)} из {visibleWords.length}</span>
            </button>
          )}
          </>
        ) : <p className="vocab-empty" role="status">По этому запросу слов нет.</p>
      ) : round && current && (
        <section className="vocab-practice" aria-labelledby="vocab-practice-title">
          {round.finished ? (
            <>
              <div className="vocab-round-label"><Check size={18} aria-hidden /> Раунд завершён</div>
              <h2 id="vocab-practice-title" ref={headingRef} tabIndex={-1}>Верно: {round.results.filter(Boolean).length} из {round.questions.length}</h2>
              <div className="vocab-actions">
                <button className="primary-button" type="button" onClick={() => start(mode)}>Новый раунд <ArrowRight size={18} aria-hidden /></button>
                <button className="secondary-button" type="button" onClick={() => setMode('cards')}>К карточкам</button>
              </div>
            </>
          ) : (
            <>
              <div className="vocab-round-label">{mode === 'quiz' ? <ListChecks size={16} aria-hidden /> : <PencilLine size={16} aria-hidden />}
                {mode === 'quiz' ? 'Вопрос' : 'Слово'} {position + 1} из {round.questions.length}
              </div>
              <progress className="vocab-progress" aria-label="Прогресс раунда" max={round.questions.length} value={round.results.length} />
              <h2 id="vocab-practice-title" ref={headingRef} tabIndex={-1} aria-describedby="vocab-clue">
                {mode === 'quiz' ? 'Как пишется это слово?' : 'Восстанови слово'}
              </h2>
              {mode === 'practice' && <div className="vocab-mask" aria-label={`Слово с пропусками: ${maskSpelling(current.spelling)}`}>{maskSpelling(current.spelling)}</div>}
              <p id="vocab-clue" className="vocab-clue">{current.meaning}</p>
              {mode === 'quiz' && question ? (
                <div className="vocab-choices" role="group" aria-label="Варианты написания">
                  {question.choices.map((choice, index) => {
                    const correctChoice = result !== undefined && matchesSpelling(current, choice);
                    const wrongChoice = result === false && choice === answer;
                    return (
                      <button className={`vocab-choice${correctChoice ? ' correct' : wrongChoice ? ' incorrect' : ''}`} type="button"
                        key={choice} disabled={result !== undefined} onClick={() => check(choice)}>
                        <span className="vocab-choice-key" aria-hidden>{['А', 'Б', 'В'][index]}</span>
                        <span>{choice}</span>
                        {correctChoice && <><Check size={19} aria-hidden /><span className="sr-only">Верный вариант</span></>}
                        {wrongChoice && <><X size={19} aria-hidden /><span className="sr-only">Твой ответ, неверно</span></>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <form className="vocab-actions" onSubmit={submit}>
                  <label className="sr-only" htmlFor="vocab-answer">Напиши слово целиком</label>
                  <input id="vocab-answer" className="vocab-answer" placeholder="Напиши слово целиком" ref={inputRef} value={answer} readOnly={result !== undefined}
                    onChange={(event) => saveRound(mode, { ...round, answer: event.target.value })} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} />
                  {result === undefined
                    ? <button className="primary-button" type="submit" disabled={!answer.trim()}><Check size={18} aria-hidden /> Проверить</button>
                    : nextButton}
                </form>
              )}
              {result !== undefined && (
                <div className={`vocab-feedback ${result ? 'correct' : 'incorrect'}`} role="status">
                  {result ? <Check size={20} aria-hidden /> : <X size={20} aria-hidden />}
                  <div><strong>{result ? 'Верно!' : 'Запомни написание:'} <HighlightedSpelling spelling={current.spelling} /></strong>
                    <p>{current.example}</p>
                  </div>
                </div>
              )}
              {mode === 'quiz' && result !== undefined && <div className="vocab-actions">{nextButton}</div>}
            </>
          )}
        </section>
      )}
    </section>
  );
}

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  LibraryBig,
  BookText,
  Check,
  ChevronRight,
  CircleHelp,
  Flame,
  Footprints,
  GraduationCap,
  Home,
  Link2,
  Lightbulb,
  LockKeyhole,
  Map,
  Medal,
  RotateCcw,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import gameDataJson from './data/gameData.json';
import questMap from './assets/quest-map.svg';
import TaskRenderer from './components/TaskRenderer';
import VocabularyScreen from './components/VocabularyScreen';
import GrammarLessonScreen from './components/GrammarLessonScreen';
import { adverbLessons, gerundLessons, participleLessons, serviceWordGroups, serviceWordLessons } from './data/grammarLessons';
import { applyAnswer, checkTaskAnswer, completeLevel, getTopicAccuracy, getXpBand, type TaskAnswer } from './lib/game';
import { clearProgress, createInitialProgress, loadProgress, saveProgress } from './lib/storage';
import type { AnswerResult, GameData, Level, PlayerProgress, Screen, Task } from './types/game';

const data = gameDataJson as GameData;
const sectionRoutes = { vocabulary: '#vocabulary', participle: '#participle', gerund: '#gerund', adverb: '#adverb', serviceWords: '#service-words' } as const;
const grammarTopics = {
  participle: { title: 'Причастие', lessons: participleLessons, bestKey: 'participlePracticeBest', previousBestKey: 'participleBest', icon: BookOpen },
  gerund: { title: 'Деепричастие', lessons: gerundLessons, bestKey: 'gerundPracticeBest', previousBestKey: 'gerundBest', icon: BookOpenCheck },
  adverb: { title: 'Наречие', lessons: adverbLessons, bestKey: 'adverbPracticeBest', previousBestKey: 'adverbBest', icon: BookText },
  serviceWords: { title: 'Служебные части речи', lessons: serviceWordLessons, bestKey: 'serviceWordsPracticeBest', previousBestKey: 'serviceWordsBest', groups: serviceWordGroups, icon: Link2 },
} as const;
const grammarScreens = Object.keys(grammarTopics) as Array<keyof typeof grammarTopics>;
const isGrammarScreen = (screen: Screen): screen is keyof typeof grammarTopics => Object.hasOwn(grammarTopics, screen);
const sectionScreens = Object.keys(sectionRoutes) as Array<keyof typeof sectionRoutes>;
const screenFromHash = (hash: string) => sectionScreens.find((screen) => sectionRoutes[screen] === hash);

type SessionMode = 'level' | 'mistakes' | 'daily';

interface Session {
  levelId: number;
  taskIds: string[];
  current: number;
  results: boolean[];
  mode: SessionMode;
}

interface Feedback {
  result: AnswerResult;
  task: Task;
}

interface ResultSummary {
  levelId: number;
  correct: number;
  total: number;
  accuracy: number;
  passed: boolean;
  rewardXp: number;
  mode: SessionMode;
}

const iconByAchievement: Record<string, typeof Star> = {
  footprints: Footprints,
  flame: Flame,
  sparkles: Sparkles,
  map: Map,
  trophy: Trophy,
};

function playTone(success: boolean, enabled: boolean) {
  if (!enabled) return;
  try {
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = success ? 660 : 230;
    gain.gain.setValueAtTime(0.08, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.18);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.18);
  } catch {
    // Sound is optional and can be unavailable in a restricted webview.
  }
}

function ProgressBar({ value, max = 100, label }: { value: number; max?: number; label?: string }) {
  const percent = max === 0 ? 0 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="progress-wrap" aria-label={label}>
      <div className="progress-track"><span style={{ width: `${percent}%` }} /></div>
      {label && <span className="sr-only">{label}: {percent}%</span>}
    </div>
  );
}

function App() {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress(data));
  const [screen, setScreen] = useState<Screen>(() => screenFromHash(location.hash) ?? 'home');
  const [session, setSession] = useState<Session | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const [summary, setSummary] = useState<ResultSummary | null>(null);
  const [showReset, setShowReset] = useState(false);

  useEffect(() => saveProgress(progress), [progress]);

  useEffect(() => {
    const syncSectionRoute = () => {
      const next = screenFromHash(location.hash);
      setScreen((current) => next ?? (current in sectionRoutes ? 'home' : current));
    };
    window.addEventListener('hashchange', syncSectionRoute);
    return () => window.removeEventListener('hashchange', syncSectionRoute);
  }, []);

  const currentLevel = data.levels[Math.min(progress.unlockedLevel, data.levels.length) - 1];
  const currentTask = session ? data.tasks.find((task) => task.id === session.taskIds[session.current]) ?? null : null;
  const xpBand = getXpBand(progress.xp);
  const grammarTopic = isGrammarScreen(screen) ? grammarTopics[screen] : null;

  const navigate = (next: Screen) => {
    const hash = sectionRoutes[next as keyof typeof sectionRoutes];
    if (hash && location.hash !== hash) {
      history.pushState(null, '', hash);
    } else if (!hash && screenFromHash(location.hash)) {
      history.pushState(null, '', `${location.pathname}${location.search}`);
    }
    setScreen(next);
    if (next !== 'task') {
      setFeedback(null);
      setHintUsed(false);
    }
  };

  const startSession = (level: Level, mode: SessionMode = 'level', customTaskIds?: string[]) => {
    const taskIds = customTaskIds ?? level.taskIds;
    if (taskIds.length === 0) return;
    setSession({ levelId: level.id, taskIds, current: 0, results: [], mode });
    setFeedback(null);
    setHintUsed(false);
    setSummary(null);
    setScreen('task');
  };

  const submitAnswer = (answer: TaskAnswer) => {
    if (!currentTask || !session || feedback) return;
    const correct = checkTaskAnswer(currentTask, answer);
    const outcome = applyAnswer(progress, currentTask, correct, hintUsed, data);
    setProgress(outcome.progress);
    setSession({ ...session, results: [...session.results, correct] });
    setFeedback({ result: outcome.result, task: currentTask });
    playTone(correct, progress.settings.sound);
    if (correct && progress.settings.animations) {
      void confetti({ particleCount: 45, spread: 65, origin: { y: 0.72 }, colors: ['#F3A63B', '#FC7C72', '#65B8D8', '#8D77C8'] });
    }
  };

  const finishOrContinue = () => {
    if (!session) return;
    if (session.current < session.taskIds.length - 1) {
      setSession({ ...session, current: session.current + 1 });
      setFeedback(null);
      setHintUsed(false);
      return;
    }

    const correct = session.results.filter(Boolean).length;
    const level = data.levels.find((item) => item.id === session.levelId) ?? data.levels[0];
    if (session.mode === 'level') {
      const completion = completeLevel(progress, level, correct, session.results.length, data);
      setProgress(completion.progress);
      setSummary({
        levelId: level.id,
        correct,
        total: session.results.length,
        accuracy: completion.accuracy,
        passed: completion.passed,
        rewardXp: completion.rewardXp,
        mode: session.mode,
      });
      if (completion.passed && progress.settings.animations) {
        void confetti({ particleCount: 130, spread: 95, origin: { y: 0.62 }, colors: ['#F3A63B', '#FC7C72', '#65B8D8', '#8D77C8', '#56A577'] });
      }
    } else {
      const accuracy = Math.round((correct / session.results.length) * 100);
      setSummary({ levelId: level.id, correct, total: session.results.length, accuracy, passed: true, rewardXp: 0, mode: session.mode });
    }
    setScreen('result');
  };

  const startMistakeReview = () => {
    const ids = progress.mistakes.map((mistake) => mistake.taskId);
    if (ids.length) startSession(data.levels[0], 'mistakes', ids);
  };

  const startDaily = () => {
    const task = data.tasks.find((item) => item.id === progress.daily.taskId);
    if (task) startSession(data.levels.find((level) => level.id === task.levelId) ?? data.levels[0], 'daily', [task.id]);
  };

  const resetProgress = () => {
    clearProgress();
    setProgress(createInitialProgress(data));
    setShowReset(false);
    setScreen('home');
  };

  return (
    <div className={`app ${progress.settings.highContrast ? 'high-contrast' : ''}`}>
      <Sidebar screen={screen} progress={progress} onNavigate={navigate} />
      <main className="main-shell">
        <Topbar progress={progress} level={currentLevel} xpBand={xpBand} />
        <div className="screen-scroll">
          {screen === 'home' && (
            <HomeScreen
              progress={progress}
              level={currentLevel}
              onStart={() => startSession(currentLevel)}
              onDaily={startDaily}
              onMap={() => navigate('map')}
            />
          )}
          {screen === 'map' && <MapScreen progress={progress} onStart={startSession} />}
          {screen === 'vocabulary' && (
            <VocabularyScreen progress={progress.vocabulary} onAnswer={(id, correct) => {
              setProgress((current) => ({
                ...current,
                vocabulary: { ...current.vocabulary, [id]: correct ? 'learned' : 'review' },
              }));
            }} />
          )}
          {grammarTopic && (
            <GrammarLessonScreen key={screen} title={grammarTopic.title} lessons={grammarTopic.lessons} best={progress[grammarTopic.bestKey]}
              groups={'groups' in grammarTopic ? grammarTopic.groups : undefined} previousBest={progress[grammarTopic.previousBestKey]}
              onFinish={(lesson, score) => {
              setProgress((current) => ({
                ...current,
                [grammarTopic.bestKey]: {
                  ...current[grammarTopic.bestKey],
                  [lesson]: Math.max(current[grammarTopic.bestKey][lesson] ?? 0, score),
                },
              }));
            }} />
          )}
          {screen === 'task' && session && currentTask && (
            <TaskScreen
              task={currentTask}
              session={session}
              feedback={feedback}
              hintUsed={hintUsed}
              onHint={() => setHintUsed(true)}
              onSubmit={submitAnswer}
              onNext={finishOrContinue}
              onExit={() => navigate('map')}
            />
          )}
          {screen === 'result' && summary && (
            <ResultScreen
              summary={summary}
              level={data.levels.find((level) => level.id === summary.levelId) ?? data.levels[0]}
              onContinue={() => navigate(summary.mode === 'mistakes' ? 'mistakes' : 'map')}
              onRetry={() => startSession(data.levels.find((level) => level.id === summary.levelId) ?? data.levels[0])}
            />
          )}
          {screen === 'profile' && <ProfileScreen progress={progress} />}
          {screen === 'mistakes' && <MistakesScreen progress={progress} onReview={startMistakeReview} />}
          {screen === 'settings' && (
            <SettingsScreen progress={progress} setProgress={setProgress} onReset={() => setShowReset(true)} />
          )}
          {screen === 'teacher' && <TeacherScreen progress={progress} />}
        </div>
      </main>
      {showReset && <ResetDialog onCancel={() => setShowReset(false)} onConfirm={resetProgress} />}
    </div>
  );
}

function Sidebar({ screen, progress, onNavigate }: { screen: Screen; progress: PlayerProgress; onNavigate: (screen: Screen) => void }) {
  const [showLessons, setShowLessons] = useState(false);
  const lessonsToggle = useRef<HTMLButtonElement>(null);
  const links: Array<{ id: Screen; label: string; compact: string; icon: typeof Home }> = [
    { id: 'home', label: 'Главная', compact: 'Домой', icon: Home },
    { id: 'map', label: 'Карта уровней', compact: 'Карта', icon: Map },
    ...grammarScreens.map((id) => ({ id, label: grammarTopics[id].title, compact: grammarTopics[id].title, icon: grammarTopics[id].icon })),
    { id: 'vocabulary', label: 'Словарные слова', compact: 'Слова', icon: LibraryBig },
    { id: 'profile', label: 'Мой прогресс', compact: 'Успехи', icon: BarChart3 },
    { id: 'mistakes', label: 'Мои ошибки', compact: 'Ошибки', icon: BookOpenCheck },
    { id: 'settings', label: 'Настройки', compact: 'Опции', icon: SettingsIcon },
  ];
  if (progress.settings.teacherMode) links.splice(-1, 0, { id: 'teacher', label: 'Для взрослых', compact: 'Отчёт', icon: GraduationCap });

  return (
    <aside className="sidebar">
      <button className="brand" type="button" onClick={() => onNavigate('home')} aria-label="На главную">
        <span className="brand-mark">Г</span>
        <span><strong>Грамматический</strong><small>квест</small></span>
      </button>
      <nav className="side-nav" aria-label="Основная навигация">
        {links.map((link) => {
          const Icon = link.icon;
          const active = screen === link.id || (screen === 'task' && link.id === 'map');
          const desktopLesson = isGrammarScreen(link.id);
          return (
            <Fragment key={link.id}>
              <button type="button" className={`${desktopLesson ? 'desktop-lesson-link ' : ''}${active ? 'active' : ''}`} onClick={() => {
                setShowLessons(false);
                onNavigate(link.id);
              }} title={link.label} aria-label={link.label} aria-current={active ? 'page' : undefined}>
                <Icon size={21} aria-hidden /> <span className="nav-label" aria-hidden>{link.label}</span>
                <span className="nav-compact" aria-hidden>{link.compact}</span>
                {link.id === 'mistakes' && progress.mistakes.length > 0 && <b>{progress.mistakes.length}</b>}
              </button>
              {link.id === 'map' && (
                <div className="mobile-lessons" onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setShowLessons(false);
                }} onKeyDown={(event) => {
                  if (event.key === 'Escape' && showLessons) {
                    setShowLessons(false);
                    lessonsToggle.current?.focus();
                  }
                }}>
                  <button type="button" className={`lessons-toggle ${isGrammarScreen(screen) ? 'active' : ''}`} ref={lessonsToggle}
                    aria-expanded={showLessons} aria-controls="mobile-lesson-links" onClick={() => setShowLessons((open) => !open)}>
                    <BookOpen size={21} aria-hidden /> <span>Уроки</span>
                  </button>
                  <div className="mobile-lesson-links" id="mobile-lesson-links" hidden={!showLessons}>
                    {grammarScreens.map((id) => {
                      const { title, icon: TopicIcon } = grammarTopics[id];
                      return <button type="button" key={id} className={screen === id ? 'active' : ''}
                        aria-current={screen === id ? 'page' : undefined} onClick={() => {
                          onNavigate(id);
                          setShowLessons(false);
                          lessonsToggle.current?.focus();
                        }}><TopicIcon size={19} aria-hidden /> <span>{title}</span></button>;
                    })}
                  </div>
                </div>
              )}
            </Fragment>
          );
        })}
      </nav>
      <div className="sidebar-profile">
        <div className="avatar">{progress.playerName.slice(0, 1).toUpperCase()}</div>
        <span><strong>{progress.playerName}</strong><small>{progress.xp} XP собрано</small></span>
      </div>
    </aside>
  );
}

function Topbar({ progress, level, xpBand }: { progress: PlayerProgress; level: Level; xpBand: ReturnType<typeof getXpBand> }) {
  return (
    <header className="topbar">
      <div className="level-badge"><ShieldCheck size={18} /><span>{level.title}</span></div>
      <div className="topbar-xp">
        <span>До следующей звезды</span>
        <ProgressBar value={xpBand.current} max={xpBand.target} />
        <strong>{xpBand.current}/{xpBand.target} XP</strong>
      </div>
      <div className="streak-pill" title="Серия правильных ответов"><Flame size={19} /> <strong>{progress.streak}</strong></div>
    </header>
  );
}

function HomeScreen({
  progress,
  level,
  onStart,
  onDaily,
  onMap,
}: {
  progress: PlayerProgress;
  level: Level;
  onStart: () => void;
  onDaily: () => void;
  onMap: () => void;
}) {
  const completed = level.taskIds.filter((id) => progress.completedTaskIds.includes(id)).length;
  const latestAchievement = [...data.achievements].reverse().find((achievement) => progress.achievements.includes(achievement.id));
  return (
    <div className="page home-page">
      <section className="welcome-band">
        <div className="welcome-copy">
          <span className="eyebrow"><Sparkles size={16} /> Путь продолжается</span>
          <h1>Привет, {progress.playerName}!</h1>
          <p>Сегодня берём новую грамматическую высоту.</p>
          <div className="hero-actions">
            <button className="primary-button" type="button" onClick={onStart}>Продолжить квест <ArrowRight size={19} /></button>
            <button className="secondary-button" type="button" onClick={onMap}><Map size={18} /> Открыть карту</button>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <img src={questMap} alt="" />
          <div className="floating-star"><Star size={25} fill="currentColor" /></div>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="main-column">
          <div className="section-heading"><div><span>Текущий маршрут</span><h2>Уровень {level.id}. {level.title}</h2></div><span className="level-number">{level.id}/5</span></div>
          <div className="route-panel">
            <div className="route-icon"><Map size={27} /></div>
            <div className="route-copy">
              <strong>{level.subtitle}</strong>
              <span>{level.topicIds.map((id) => data.topics.find((topic) => topic.id === id)?.shortTitle).join(' · ')}</span>
              <ProgressBar value={completed} max={level.taskIds.length} label="Прогресс уровня" />
              <small>{completed} из {level.taskIds.length} испытаний уже знакомы</small>
            </div>
            <button className="round-button" type="button" onClick={onStart} aria-label="Начать уровень"><ArrowRight size={22} /></button>
          </div>

          <div className="section-heading compact"><div><span>Путевой журнал</span><h2>Темы рядом</h2></div></div>
          <div className="topic-strip">
            {data.topics.slice(0, 4).map((topic) => {
              const accuracy = getTopicAccuracy(progress, topic.id);
              return (
                <div className="topic-tile" key={topic.id} style={{ '--topic-color': topic.color } as React.CSSProperties}>
                  <span className="topic-dot" /><strong>{topic.shortTitle}</strong><small>{accuracy === null ? 'ещё не начато' : `${accuracy}% точности`}</small>
                </div>
              );
            })}
          </div>
        </div>

        <aside className="dashboard-aside">
          <div className="daily-card">
            <div className="card-topline"><span className="daily-icon"><Target size={20} /></span><span>Цель на сегодня</span><strong>{progress.daily.completed}/{progress.daily.target}</strong></div>
            <ProgressBar value={progress.daily.completed} max={progress.daily.target} />
            <p>{progress.daily.completed >= progress.daily.target ? 'Цель готова — отличный темп!' : 'Ещё немного до полной полоски.'}</p>
            <button className="dark-button" type="button" onClick={onDaily}>Задание дня <ChevronRight size={17} /></button>
          </div>
          <div className="mini-stats">
            <div><Flame size={22} /><span><strong>{progress.bestStreak}</strong><small>лучшая серия</small></span></div>
            <div><Medal size={22} /><span><strong>{progress.achievements.length}</strong><small>наград</small></span></div>
          </div>
          <div className="achievement-card">
            <span className="achievement-kicker">Последняя награда</span>
            {latestAchievement ? (
              <><div className="big-medal"><Trophy size={28} /></div><strong>{latestAchievement.title}</strong><p>{latestAchievement.description}</p></>
            ) : (
              <><div className="big-medal muted"><Star size={28} /></div><strong>Первая награда близко</strong><p>Заверши одно испытание.</p></>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}

function MapScreen({ progress, onStart }: { progress: PlayerProgress; onStart: (level: Level) => void }) {
  return (
    <div className="page map-page">
      <div className="page-title-row"><div><span className="eyebrow"><Map size={16} /> Большое путешествие</span><h1>Карта уровней</h1><p>Каждая остановка открывает новую грамматическую силу.</p></div><div className="map-summary"><Trophy size={22} /><span><strong>{Object.values(progress.levelStats).filter((stat) => stat.completed).length}/5</strong><small>уровней пройдено</small></span></div></div>
      <div className="level-path">
        <div className="path-line" />
        {data.levels.map((level) => {
          const locked = level.id > progress.unlockedLevel;
          const stat = progress.levelStats[String(level.id)];
          const completed = stat?.completed;
          return (
            <article className={`level-stop ${locked ? 'locked' : ''} ${completed ? 'completed' : ''}`} key={level.id}>
              <div className="level-node">{locked ? <LockKeyhole size={22} /> : completed ? <Check size={24} /> : level.id}</div>
              <div className="level-content">
                <div className="level-title-line"><span>Уровень {level.id}</span>{completed && <b><Check size={14} /> пройден</b>}</div>
                <h2>{level.title}</h2>
                <p>{level.subtitle}</p>
                <div className="topic-tags">{level.topicIds.map((id) => <span key={id}>{data.topics.find((topic) => topic.id === id)?.shortTitle}</span>)}</div>
              </div>
              <div className="level-actions">
                {stat && <span className="best-score"><strong>{stat.bestAccuracy}%</strong><small>лучший результат</small></span>}
                <button className={locked ? 'locked-button' : 'primary-button'} disabled={locked} type="button" onClick={() => onStart(level)}>
                  {locked ? <><LockKeyhole size={17} /> Закрыто</> : completed ? <><RotateCcw size={17} /> Повторить</> : <>Начать <ArrowRight size={17} /></>}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function TaskScreen({
  task,
  session,
  feedback,
  hintUsed,
  onHint,
  onSubmit,
  onNext,
  onExit,
}: {
  task: Task;
  session: Session;
  feedback: Feedback | null;
  hintUsed: boolean;
  onHint: () => void;
  onSubmit: (answer: TaskAnswer) => void;
  onNext: () => void;
  onExit: () => void;
}) {
  const topic = data.topics.find((item) => item.id === task.topicId);
  const total = session.taskIds.length;
  return (
    <div className="task-page">
      <div className="task-header">
        <button className="icon-button" type="button" onClick={onExit} title="Выйти к карте"><ArrowLeft size={21} /></button>
        <div className="task-progress"><span>Испытание {session.current + 1} из {total}</span><ProgressBar value={session.current + (feedback ? 1 : 0)} max={total} /></div>
        <span className="task-xp"><Sparkles size={17} /> +{task.xp} XP</span>
      </div>
      <section className="task-card">
        <div className="task-meta"><span style={{ '--topic-color': topic?.color } as React.CSSProperties}><i />{topic?.title}</span><small>{task.instruction}</small></div>
        <h1>{task.prompt}</h1>
        <TaskRenderer key={task.id} task={task} locked={Boolean(feedback)} onSubmit={onSubmit} />
        <div className="hint-row">
          {!feedback && !hintUsed && <button className="hint-button" type="button" onClick={onHint}><Lightbulb size={18} /> Взять подсказку <span>−5 XP</span></button>}
          {hintUsed && <div className="hint-box"><Lightbulb size={19} /><span><strong>Подсказка</strong>{task.hint}</span></div>}
        </div>
        {feedback && (
          <div className={`feedback-panel ${feedback.result.correct ? 'success' : 'error'}`}>
            <div className="feedback-icon">{feedback.result.correct ? <Check size={25} /> : <X size={25} />}</div>
            <div className="feedback-copy">
              <strong>{feedback.result.correct ? `Точно! +${feedback.result.earnedXp} XP` : 'Почти получилось'}</strong>
              <p>{task.explanation}</p>
            </div>
            <button className="feedback-next" type="button" onClick={onNext}>{session.current === total - 1 ? 'К результату' : 'Дальше'} <ArrowRight size={18} /></button>
          </div>
        )}
      </section>
    </div>
  );
}

function ResultScreen({ summary, level, onContinue, onRetry }: { summary: ResultSummary; level: Level; onContinue: () => void; onRetry: () => void }) {
  const title = summary.mode === 'mistakes' ? 'Ошибки разобраны' : summary.mode === 'daily' ? 'Задание дня готово' : summary.passed ? 'Уровень пройден!' : 'Ещё одна попытка?';
  return (
    <div className="page result-page">
      <section className={`result-card ${summary.passed ? 'passed' : 'try-again'}`}>
        <div className="result-emblem">{summary.passed ? <Trophy size={44} /> : <Target size={44} />}</div>
        <span className="eyebrow">{level.subtitle}</span>
        <h1>{title}</h1>
        <p>{summary.passed ? 'Правила становятся твоей новой суперсилой.' : `Для открытия следующей точки нужно 80%. Сейчас ${summary.accuracy}%.`}</p>
        <div className="score-ring" style={{ '--score': `${summary.accuracy * 3.6}deg` } as React.CSSProperties}>
          <span><strong>{summary.accuracy}%</strong><small>точность</small></span>
        </div>
        <div className="result-stats">
          <div><Check size={20} /><span><strong>{summary.correct}/{summary.total}</strong><small>верных ответов</small></span></div>
          <div><Sparkles size={20} /><span><strong>+{summary.rewardXp}</strong><small>бонус XP</small></span></div>
          <div><Star size={20} /><span><strong>{summary.passed ? 'Открыто' : 'Впереди'}</strong><small>следующее звание</small></span></div>
        </div>
        <div className="result-actions">
          {!summary.passed && <button className="secondary-button" type="button" onClick={onRetry}><RotateCcw size={18} /> Повторить уровень</button>}
          <button className="primary-button" type="button" onClick={onContinue}>{summary.passed ? 'На карту' : 'Пока выйти'} <ArrowRight size={18} /></button>
        </div>
      </section>
    </div>
  );
}

function ProfileScreen({ progress }: { progress: PlayerProgress }) {
  return (
    <div className="page profile-page">
      <div className="page-title-row"><div><span className="eyebrow"><BarChart3 size={16} /> Личный маршрут</span><h1>Мой прогресс</h1><p>Здесь видно, что уже получается уверенно.</p></div></div>
      <div className="profile-hero">
        <div className="profile-avatar">{progress.playerName[0]}</div>
        <div><span>Ученик</span><h2>{progress.playerName}</h2><p>{data.levels[progress.unlockedLevel - 1]?.title}</p></div>
        <div className="profile-total"><Sparkles size={22} /><span><strong>{progress.xp}</strong><small>всего XP</small></span></div>
        <div className="profile-total"><Flame size={22} /><span><strong>{progress.bestStreak}</strong><small>лучшая серия</small></span></div>
      </div>
      <div className="profile-grid">
        <section className="stats-section">
          <div className="section-heading compact"><div><span>Карта мастерства</span><h2>Точность по темам</h2></div></div>
          <div className="mastery-list">
            {data.topics.map((topic) => {
              const value = getTopicAccuracy(progress, topic.id);
              return (
                <div className="mastery-row" key={topic.id}>
                  <span className="mastery-dot" style={{ background: topic.color }} /><strong>{topic.title}</strong>
                  <ProgressBar value={value ?? 0} /><b>{value === null ? '—' : `${value}%`}</b>
                </div>
              );
            })}
          </div>
        </section>
        <section className="achievement-section">
          <div className="section-heading compact"><div><span>Коллекция</span><h2>Достижения</h2></div><b>{progress.achievements.length}/{data.achievements.length}</b></div>
          <div className="achievement-grid">
            {data.achievements.map((achievement) => {
              const earned = progress.achievements.includes(achievement.id);
              const Icon = iconByAchievement[achievement.icon] ?? Star;
              return <div className={`achievement-item ${earned ? 'earned' : ''}`} key={achievement.id}><span><Icon size={23} /></span><div><strong>{achievement.title}</strong><small>{achievement.description}</small></div>{!earned && <LockKeyhole size={15} />}</div>;
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function MistakesScreen({ progress, onReview }: { progress: PlayerProgress; onReview: () => void }) {
  return (
    <div className="page mistakes-page">
      <div className="page-title-row"><div><span className="eyebrow"><BookOpenCheck size={16} /> Тренировка</span><h1>Мои ошибки</h1><p>Разбираем спокойно — каждая попытка укрепляет навык.</p></div>{progress.mistakes.length > 0 && <button className="primary-button" type="button" onClick={onReview}>Повторить всё <ArrowRight size={18} /></button>}</div>
      {progress.mistakes.length === 0 ? (
        <div className="empty-state"><div><Check size={35} /></div><h2>Здесь пока пусто</h2><p>Ошибки, которые стоит повторить, появятся в этом разделе.</p></div>
      ) : (
        <div className="mistake-list">
          {progress.mistakes.map((mistake) => {
            const task = data.tasks.find((item) => item.id === mistake.taskId);
            const topic = data.topics.find((item) => item.id === task?.topicId);
            if (!task) return null;
            return <article key={mistake.taskId}><span className="mistake-topic" style={{ '--topic-color': topic?.color } as React.CSSProperties}><i />{topic?.shortTitle}</span><h2>{task.prompt}</h2><p>{task.explanation}</p><span className="attempt-count">Попыток: {mistake.attempts}</span></article>;
          })}
        </div>
      )}
    </div>
  );
}

function SettingsScreen({ progress, setProgress, onReset }: { progress: PlayerProgress; setProgress: (progress: PlayerProgress) => void; onReset: () => void }) {
  const updateSetting = (key: keyof PlayerProgress['settings'], value: boolean) => setProgress({ ...progress, settings: { ...progress.settings, [key]: value } });
  return (
    <div className="page settings-page">
      <div className="page-title-row"><div><span className="eyebrow"><SettingsIcon size={16} /> Управление</span><h1>Настройки</h1><p>Подстрой квест под себя.</p></div></div>
      <section className="settings-panel">
        <h2>Игра</h2>
        <SettingRow icon={progress.settings.sound ? Volume2 : VolumeX} title="Звуки" description="Сигналы верных ответов" checked={progress.settings.sound} onChange={(value) => updateSetting('sound', value)} />
        <SettingRow icon={Sparkles} title="Анимации" description="Конфетти после успеха" checked={progress.settings.animations} onChange={(value) => updateSetting('animations', value)} />
        <SettingRow icon={ShieldCheck} title="Высокий контраст" description="Более тёмные границы и текст" checked={progress.settings.highContrast} onChange={(value) => updateSetting('highContrast', value)} />
        <h2>Для взрослых</h2>
        <SettingRow icon={GraduationCap} title="Режим учителя" description="Сводная статистика ученика" checked={progress.settings.teacherMode} onChange={(value) => updateSetting('teacherMode', value)} />
        <div className="danger-zone"><div><strong>Начать сначала</strong><p>Удалит результаты квеста, уроков и словарных тренировок.</p></div><button type="button" onClick={onReset}><RotateCcw size={17} /> Сбросить прогресс</button></div>
      </section>
    </div>
  );
}

function SettingRow({ icon: Icon, title, description, checked, onChange }: { icon: typeof Star; title: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="setting-row"><span className="setting-icon"><Icon size={21} /></span><div><strong>{title}</strong><small>{description}</small></div><button className={`toggle ${checked ? 'on' : ''}`} type="button" role="switch" aria-checked={checked} aria-label={title} onClick={() => onChange(!checked)}><span /></button></div>;
}

function TeacherScreen({ progress }: { progress: PlayerProgress }) {
  const attempted = Object.values(progress.topicStats).reduce((sum, stat) => sum + stat.total, 0);
  const correct = Object.values(progress.topicStats).reduce((sum, stat) => sum + stat.correct, 0);
  const overall = attempted ? Math.round((correct / attempted) * 100) : 0;
  return (
    <div className="page teacher-page">
      <div className="page-title-row"><div><span className="eyebrow"><GraduationCap size={16} /> Режим учителя</span><h1>Сводка ученика</h1><p>Данные хранятся только на этом устройстве.</p></div></div>
      <div className="teacher-kpis"><div><strong>{overall}%</strong><small>общая точность</small></div><div><strong>{attempted}</strong><small>ответов дано</small></div><div><strong>{progress.mistakes.length}</strong><small>тем для повторения</small></div><div><strong>{progress.bestStreak}</strong><small>лучшая серия</small></div></div>
      <section className="teacher-table-wrap">
        <div className="section-heading compact"><div><span>Диагностика</span><h2>Результаты по темам</h2></div></div>
        <table className="teacher-table"><thead><tr><th>Тема</th><th>Верно</th><th>Попыток</th><th>Точность</th><th>Комментарий</th></tr></thead><tbody>
          {data.topics.map((topic) => {
            const stat = progress.topicStats[topic.id] ?? { correct: 0, total: 0 };
            const accuracy = stat.total ? Math.round((stat.correct / stat.total) * 100) : null;
            const note = accuracy === null ? 'Нет данных' : accuracy >= 80 ? 'Навык устойчив' : accuracy >= 60 ? 'Нужна практика' : 'Зона внимания';
            return <tr key={topic.id}><td><span className="table-topic-dot" style={{ background: topic.color }} />{topic.title}</td><td>{stat.correct}</td><td>{stat.total}</td><td>{accuracy === null ? '—' : `${accuracy}%`}</td><td><span className={`status-label status-${accuracy === null ? 'empty' : accuracy >= 80 ? 'good' : accuracy >= 60 ? 'medium' : 'weak'}`}>{note}</span></td></tr>;
          })}
        </tbody></table>
      </section>
    </div>
  );
}

function ResetDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return <div className="modal-backdrop" role="presentation"><div className="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title"><div className="modal-icon"><CircleHelp size={27} /></div><h2 id="reset-title">Сбросить весь прогресс?</h2><p>Результаты квеста, уроков и словарных тренировок будут удалены с этого устройства.</p><div><button className="secondary-button" type="button" onClick={onCancel}>Отмена</button><button className="danger-button" type="button" onClick={onConfirm}>Да, сбросить</button></div></div></div>;
}

export default App;

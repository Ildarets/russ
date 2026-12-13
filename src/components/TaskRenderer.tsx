import { useMemo, useState } from 'react';
import { ArrowRight, Check, GripVertical, Link2, RotateCcw } from 'lucide-react';
import type {
  ChoicePayload,
  ClassifyPayload,
  EditPayload,
  GapPayload,
  MatchPayload,
  Task,
} from '../types/game';
import type { TaskAnswer } from '../lib/game';

interface Props {
  task: Pick<Task, 'type' | 'payload'>;
  locked: boolean;
  onSubmit: (answer: TaskAnswer) => void;
}

function ChoiceTask({ task, locked, onSubmit }: Props) {
  const payload = task.payload as ChoicePayload;
  const [selected, setSelected] = useState<number[]>([]);

  const toggle = (index: number) => {
    if (locked) return;
    if (payload.mode === 'single') setSelected([index]);
    else setSelected((items) => (items.includes(index) ? items.filter((item) => item !== index) : [...items, index]));
  };

  return (
    <div className="answer-area">
      <div className="choice-grid">
        {payload.options.map((option, index) => (
          <button
            className={`choice-option ${selected.includes(index) ? 'selected' : ''}`}
            key={option}
            type="button"
            aria-pressed={selected.includes(index)}
            onClick={() => toggle(index)}
            disabled={locked}
          >
            <span className="choice-marker">{selected.includes(index) ? <Check size={18} /> : String.fromCharCode(А_CODE + index)}</span>
            <span>{option}</span>
          </button>
        ))}
      </div>
      {!locked && <SubmitButton disabled={selected.length === 0} onClick={() => onSubmit(selected)} />}
    </div>
  );
}

const А_CODE = 'А'.charCodeAt(0);

function GapTask({ task, locked, onSubmit }: Props) {
  const payload = task.payload as GapPayload;
  const [value, setValue] = useState('');
  return (
    <div className="answer-area">
      <div className="gap-sentence">
        <span>{payload.before}</span>
        <input
          aria-label="Пропущенная часть"
          className="gap-input"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={locked}
          autoFocus
        />
        <span>{payload.after}</span>
      </div>
      {payload.options && (
        <div className="chip-row" aria-label="Варианты ответа">
          {payload.options.map((option) => (
            <button className={`answer-chip ${value === option ? 'selected' : ''}`} type="button" key={option} onClick={() => setValue(option)} disabled={locked}>
              {option}
            </button>
          ))}
        </div>
      )}
      {!locked && <SubmitButton disabled={!value.trim()} onClick={() => onSubmit(value)} />}
    </div>
  );
}

function ClassifyTask({ task, locked, onSubmit }: Props) {
  const payload = task.payload as ClassifyPayload;
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const assign = (itemId: string, category: string) => {
    if (locked) return;
    setAssignments((current) => ({ ...current, [itemId]: category }));
    setSelectedId(null);
  };

  const unassigned = payload.items.filter((item) => !assignments[item.id]);

  return (
    <div className="answer-area">
      <div className="sorting-pool" aria-label="Карточки для сортировки">
        {unassigned.length === 0 && <span className="pool-empty"><Check size={18} /> Все карточки распределены</span>}
        {unassigned.map((item) => (
          <button
            draggable={!locked}
            onDragStart={(event) => event.dataTransfer.setData('text/plain', item.id)}
            type="button"
            className={`word-card ${selectedId === item.id ? 'selected' : ''}`}
            key={item.id}
            onClick={() => setSelectedId(item.id)}
            disabled={locked}
          >
            <GripVertical size={16} /> {item.text}
          </button>
        ))}
      </div>
      <div className={`category-grid columns-${payload.categories.length}`}>
        {payload.categories.map((category) => (
          <button
            type="button"
            className="category-bin"
            key={category}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => assign(event.dataTransfer.getData('text/plain'), category)}
            onClick={() => selectedId && assign(selectedId, category)}
            disabled={locked}
          >
            <strong>{category}</strong>
            <span className="category-items">
              {payload.items.filter((item) => assignments[item.id] === category).map((item) => (
                <span className="placed-card" key={item.id}>
                  {item.text}
                  {!locked && (
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`Вернуть ${item.text}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setAssignments((current) => {
                          const next = { ...current };
                          delete next[item.id];
                          return next;
                        });
                      }}
                    >
                      ×
                    </span>
                  )}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      {!locked && <SubmitButton disabled={Object.keys(assignments).length !== payload.items.length} onClick={() => onSubmit(assignments)} />}
    </div>
  );
}

function EditTask({ task, locked, onSubmit }: Props) {
  const payload = task.payload as EditPayload;
  const [value, setValue] = useState(payload.text);
  return (
    <div className="answer-area">
      <div className="editor-wrap">
        <div className="editor-label"><span>Черновик</span><span>Можно менять слова и знаки</span></div>
        <textarea value={value} onChange={(event) => setValue(event.target.value)} disabled={locked} rows={4} aria-label="Исправленное предложение" />
        {!locked && (
          <button className="text-action" type="button" onClick={() => setValue(payload.text)}>
            <RotateCcw size={15} /> Вернуть исходный текст
          </button>
        )}
      </div>
      {!locked && <SubmitButton disabled={!value.trim() || value === payload.text} onClick={() => onSubmit(value)} />}
    </div>
  );
}

function MatchTask({ task, locked, onSubmit }: Props) {
  const payload = task.payload as MatchPayload;
  const rights = useMemo(() => [...payload.pairs.map((pair) => pair.right)].reverse(), [payload]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const usedRights = Object.values(matches);

  const connect = (right: string) => {
    if (!selectedLeft || locked) return;
    setMatches((current) => ({ ...current, [selectedLeft]: right }));
    setSelectedLeft(null);
  };

  return (
    <div className="answer-area">
      <div className="match-board">
        <div className="match-column">
          {payload.pairs.map((pair, index) => (
            <button
              type="button"
              className={`match-card tone-${index} ${selectedLeft === pair.left ? 'selected' : ''} ${matches[pair.left] ? 'matched' : ''}`}
              key={pair.left}
              onClick={() => !locked && setSelectedLeft(pair.left)}
              disabled={locked}
            >
              <span>{pair.left}</span>{matches[pair.left] && <Link2 size={17} />}
            </button>
          ))}
        </div>
        <div className="match-column">
          {rights.map((right) => (
            <button
              type="button"
              className={`match-card right ${usedRights.includes(right) ? 'matched' : ''}`}
              key={right}
              onClick={() => connect(right)}
              disabled={locked || !selectedLeft || usedRights.includes(right)}
            >
              {right}
            </button>
          ))}
        </div>
      </div>
      {!locked && <SubmitButton disabled={Object.keys(matches).length !== payload.pairs.length} onClick={() => onSubmit(matches)} />}
    </div>
  );
}

function SubmitButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button className="primary-button submit-button" type="button" onClick={onClick} disabled={disabled}>
      Проверить <ArrowRight size={19} />
    </button>
  );
}

export default function TaskRenderer(props: Props) {
  const { task } = props;
  if (task.type === 'choice') return <ChoiceTask {...props} />;
  if (task.type === 'gap') return <GapTask {...props} />;
  if (task.type === 'classify') return <ClassifyTask {...props} />;
  if (task.type === 'edit') return <EditTask {...props} />;
  return <MatchTask {...props} />;
}

# Грамматический квест

Устанавливаемый офлайн-сайт и десктопное приложение для учеников 7 класса. Внутри: пять уровней, пять механик заданий, XP и серии, достижения, ежедневная цель, повторение ошибок, карта мастерства и режим учителя.

## Короткий план

1. Контент хранится как независимая JSON-модель: уровни ссылаются на темы и задания по `id`.
2. React отвечает за экраны и интерактивные механики, чистые функции в `src/lib/game.ts` — за проверку и игровые правила.
3. Прогресс сохраняется локально после каждого изменения. Service worker кэширует сайт для работы без сети после первого открытия.
4. Основная версия собирается как статический PWA-сайт; Electron остаётся дополнительной оболочкой для desktop.

## Запуск

Нужен Node.js 22.12 или новее.

### Сайт

```bash
npm install
npm run dev
```

Открыть: `http://localhost:5173`.

Production-сборка сайта:

```bash
npm run build
npm start
```

Готовые статические файлы появятся в `dist/`. Эту папку можно разместить на Netlify, Vercel, Cloudflare Pages, GitHub Pages или любом HTTP-сервере. Для PWA и офлайн-режима на публичном домене нужен HTTPS.

### Desktop

```bash
npm run desktop:install
npm run desktop:dev
```

Для запуска desktop из готовой сборки: `npm run build && npm run desktop:start`.

## Архитектура

```text
electron/
  main.cjs                 безопасное десктопное окно
public/
  manifest.webmanifest     настройки устанавливаемого сайта
  sw.js                    офлайн-кэш
  app-icon.svg             иконка PWA
src/
  assets/quest-map.svg     локальная игровая иллюстрация
  components/
    TaskRenderer.tsx       пять механик заданий
  data/
    gameData.json          темы, уровни, задания, достижения
  lib/
    game.ts                проверка, XP, серии, уровни, награды
    storage.ts             загрузка, миграция и сохранение прогресса
  types/
    game.ts                типы доменной модели
  App.tsx                  экраны и игровой сценарий
  styles.css               дизайн-система и адаптивная вёрстка
```

Слои разделены намеренно: учебный контент можно расширять в JSON, не меняя UI; хранилище можно заменить на SQLite, не переписывая проверку заданий.

## JSON-модель

Полный рабочий набор находится в [`src/data/gameData.json`](src/data/gameData.json). Сокращённая схема:

```json
{
  "meta": { "title": "Грамматический квест", "version": 2, "locale": "ru-RU" },
  "topics": [
    { "id": "participle", "title": "Причастие", "shortTitle": "Причастие", "color": "#f08a74" }
  ],
  "levels": [
    {
      "id": 1,
      "title": "Новичок",
      "subtitle": "Лес причастий",
      "topicIds": ["participle"],
      "taskIds": ["choice-1", "gap-1", "classify-1", "choice-4", "gap-4"],
      "requiredAccuracy": 80,
      "rewardXp": 45
    }
  ],
  "tasks": [
    {
      "id": "choice-1",
      "levelId": 1,
      "topicId": "participle",
      "type": "choice",
      "prompt": "Какое причастие является действительным?",
      "instruction": "Выбери один ответ",
      "xp": 20,
      "hint": "...",
      "explanation": "...",
      "payload": {
        "mode": "single",
        "options": ["сверкающий снег", "освещённый двор"],
        "correct": [0]
      }
    }
  ],
  "achievements": [
    {
      "id": "first-step",
      "title": "Первый шаг",
      "description": "Выполнить первое задание",
      "icon": "footprints",
      "condition": { "kind": "tasks", "value": 1 }
    }
  ]
}
```

`payload` зависит от `type`:

| `type` | Данные ответа |
| --- | --- |
| `choice` | `mode`, `options`, индексы `correct` |
| `gap` | текст `before`/`after`, допустимые `answers`, необязательные `options` |
| `classify` | `categories`, элементы с правильной `category` |
| `edit` | исходный `text`, допустимые исправленные `answers` |
| `match` | массив правильных пар `left`/`right` |

В наборе 25 заданий: по пять каждого типа и по пять на уровень. Новые задания сложнее базовых примерно на 50%: в них нужно учитывать несколько условий, различать омонимичные конструкции и одновременно исправлять орфографию с пунктуацией. Представлены все обязательные темы: причастие, деепричастие, наречие, служебные части речи, междометие, НЕ/НИ и обособленные члены.

## Модель прогресса

Прогресс сохраняется под ключом `grammar-quest.progress.v1`:

```json
{
  "playerName": "Исследователь",
  "xp": 120,
  "streak": 3,
  "bestStreak": 5,
  "unlockedLevel": 2,
  "completedTaskIds": ["choice-1"],
  "levelStats": {
    "1": { "correct": 3, "total": 3, "bestAccuracy": 100, "completed": true }
  },
  "topicStats": {
    "participle": { "correct": 4, "total": 5 }
  },
  "mistakes": [
    { "taskId": "gap-1", "attempts": 1, "lastAttemptAt": "ISO-8601" }
  ],
  "achievements": ["first-step"],
  "daily": { "date": "YYYY-MM-DD", "completed": 2, "target": 3, "taskId": "choice-2" },
  "settings": {
    "sound": true,
    "animations": true,
    "highContrast": false,
    "teacherMode": false
  },
  "lastPlayedAt": "ISO-8601"
}
```

## Игровые правила

- Правильный ответ даёт базовый XP задания.
- Серия добавляет по 2 XP за шаг, максимум 10 бонусных XP.
- Подсказка доступна один раз и уменьшает награду на 5 XP.
- Ошибка сбрасывает текущую серию и попадает в «Мои ошибки».
- Повторный правильный ответ удаляет задание из списка ошибок.
- Уровень открывается при точности не ниже 80%, то есть нужно решить верно минимум 4 из 5 заданий; награда уровня выдаётся только за первое прохождение.
- Ежедневная цель обновляется по локальной дате устройства.

## Проверки

```bash
npm run typecheck
npm run build
npm audit
```

Данные не отправляются наружу. В сайте они хранятся в `localStorage` конкретного браузера. Сброс прогресса доступен в настройках и требует подтверждения.

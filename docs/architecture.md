# Архитектура `lan-dnd-vtt` (v0.1)

Документ фиксирует схему базы данных (`SQLite` + `Drizzle ORM`), модель прав и контракт WebSocket-событий (`Socket.IO` + `zod`).

## 1. Общие принципы

- **Авторитетный сервер:** клиент никогда не получает скрытые данные (невидимые токены, потайные двери, закрытые броски, чужие заметки). Вся фильтрация выполняется на сервере функциями проекции *до* отправки пакета.
- **Тяжёлые файлы вне WebSocket:** загрузка карт, токенов и аудио идёт через HTTP `POST /api/assets` (Fastify multipart). Картинки проходят через `sharp` (WebP + миниатюра + SHA-256 дедупликация). По WebSocket передаются только лёгкие ID и координаты.
- **Десктопный клиент (60 FPS):** PixiJS v8 рендерит слои, сетку, линейку, шаблоны заклинаний и полигон видимости (`visibility-polygon`).
- **Броски на сервере:** все формулы исполняются на бэкенде через `@dice-roller/rpg-dice-roller`, чтобы исключить рассинхрон и подмену результата.
- **Отмена (`Ctrl+Z`):** стек последних 50–100 атомарных команд хранится в памяти сервера (на сцену/роль), без раздувания SQLite.

---

## 2. Схема БД (SQLite + Drizzle ORM)

### `campaigns`
Кампания (обычно одна активная на локальный сервер, но схема сразу поддерживает несколько).
- `id` (TEXT PK, UUID/nanoid)
- `name` (TEXT NOT NULL)
- `system` (TEXT NOT NULL, default `'dnd5e'`)
- `dmPinHash` (TEXT NOT NULL)
- `activeSceneId` (TEXT nullable)
- `settingsJson` (TEXT NOT NULL) — единицы измерения (`ft`/`m`), правило диагоналей (`5-5-5` / `5-10-5`), могут ли игроки открывать незапертые двери, отображение вражеского HP по умолчанию
- `createdAt`, `updatedAt` (INTEGER, unix ms)

### `users`
Участники сессии.
- `id` (TEXT PK)
- `campaignId` (TEXT FK -> `campaigns.id`)
- `name` (TEXT NOT NULL)
- `role` (TEXT NOT NULL: `'dm' | 'player'`)
- `color` (TEXT NOT NULL)
- `avatarAssetId` (TEXT FK -> `assets.id` nullable)
- `activeSceneId` (TEXT FK -> `scenes.id` nullable) — если `NULL`, следует за `campaigns.activeSceneId`; если задано, позволяет разделять отряд по разным картам
- `sessionTokenHash` (TEXT nullable)
- `lastSeenAt` (INTEGER)

### `assets`
Загруженные файлы с дедупликацией по SHA-256.
- `id` (TEXT PK)
- `campaignId` (TEXT FK -> `campaigns.id`)
- `kind` (TEXT NOT NULL: `'map' | 'token' | 'prop' | 'audio' | 'handout'`)
- `originalName` (TEXT NOT NULL)
- `mimeType` (TEXT NOT NULL)
- `hash` (TEXT NOT NULL, UNIQUE per campaign)
- `storagePath` (TEXT NOT NULL)
- `thumbPath` (TEXT nullable)
- `width` (INTEGER nullable)
- `height` (INTEGER nullable)
- `sizeBytes` (INTEGER NOT NULL)
- `createdAt` (INTEGER)

### `scenes`
Карты/сцены внутри кампании.
- `id` (TEXT PK)
- `campaignId` (TEXT FK -> `campaigns.id`)
- `name` (TEXT NOT NULL)
- `sortOrder` (INTEGER NOT NULL default 0)
- `backgroundAssetId` (TEXT FK -> `assets.id` nullable)
- `width` (INTEGER NOT NULL)
- `height` (INTEGER NOT NULL)
- `gridSize` (REAL NOT NULL default 70)
- `gridOffsetX`, `gridOffsetY` (REAL NOT NULL default 0)
- `gridColor` (TEXT NOT NULL default `'#ffffff'`)
- `gridOpacity` (REAL NOT NULL default 0.25)
- `cellDistance` (REAL NOT NULL default 5)
- `gridUnit` (TEXT NOT NULL default `'ft'`)
- `fogEnabled` (INTEGER bool NOT NULL default 1)
- `lightingEnabled` (INTEGER bool NOT NULL default 1)
- `globalLight` (INTEGER bool NOT NULL default 0)
- `ambientColor` (TEXT NOT NULL default `'#0b0f1a'`)
- `ambientDarkness` (REAL NOT NULL default 0.65)
- `ambientAudioAssetId` (TEXT FK -> `assets.id` nullable)
- `ambientVolume` (REAL NOT NULL default 0.4)
- `createdAt`, `updatedAt` (INTEGER)

### `actors`
Персонажи, NPC, монстры и шаблоны (`isTemplate = true`).
- `id` (TEXT PK)
- `campaignId` (TEXT FK -> `campaigns.id`)
- `kind` (TEXT NOT NULL: `'pc' | 'npc' | 'monster'`)
- `isTemplate` (INTEGER bool NOT NULL default 0)
- `name` (TEXT NOT NULL)
- `ownerUserId` (TEXT FK -> `users.id` nullable)
- `defaultTokenAssetId` (TEXT FK -> `assets.id` nullable)
- `visibility` (TEXT NOT NULL: `'public' | 'summary' | 'hidden'`)
- `statsJson` (TEXT NOT NULL) — валидируется `zod`:
  - `abilities` (`str`, `dex`, `con`, `int`, `wis`, `cha`)
  - `proficiencyBonus`, `ac`, `speed`, `initiativeBonus`
  - `hp: { current, max, temp }`, `deathSaves: { successes, failures }`
  - `savingThrows`, `skills`
  - `spellSlots` (`1..9`: `{ current, max }`)
  - `actions[]` (`id`, `name`, `attackBonus`, `damageFormula`, `damageType`, `range`, `description`)
  - `inventory[]`, `notes`, `gmNotes` (вырезается для игроков!)
  - `vision: { range, darkvision, lightBright, lightDim, lightColor }`
- `createdAt`, `updatedAt` (INTEGER)

### `tokens`
Экземпляры на конкретной сцене (могут быть привязаны к `actor` или существовать без него).
- `id` (TEXT PK)
- `sceneId` (TEXT FK -> `scenes.id`)
- `actorId` (TEXT FK -> `actors.id` nullable)
- `layer` (TEXT NOT NULL: `'props' | 'tokens' | 'gm'`)
- `name` (TEXT NOT NULL)
- `assetId` (TEXT FK -> `assets.id` nullable)
- `x`, `y` (REAL NOT NULL)
- `widthCells`, `heightCells` (REAL NOT NULL default 1)
- `rotation` (REAL NOT NULL default 0)
- `hidden` (INTEGER bool NOT NULL default 0)
- `locked` (INTEGER bool NOT NULL default 0)
- `linkActorHp` (INTEGER bool NOT NULL default 0) — для ПК `true` (синхрон между сценами), для монстров `false` (индивидуальное HP)
- `hpCurrent`, `hpMax`, `hpTemp` (INTEGER nullable)
- `conditionsJson` (TEXT NOT NULL default `'[]'`)
- `visionRange`, `darkvisionRange` (REAL NOT NULL default 0)
- `lightBrightRange`, `lightDimRange` (REAL NOT NULL default 0)
- `lightColor` (TEXT NOT NULL default `'#ffd28a'`)
- `moveUsedCells` (REAL NOT NULL default 0)
- `barMode` (TEXT NOT NULL default `'public_bar'`) — `'none' | 'owner' | 'public_bar' | 'public_exact'`
- `controlledByUserIdsJson` (TEXT NOT NULL default `'[]'`)
- `createdAt` (INTEGER)

### `walls`
Сегменты стен и дверей (используются для raycasting-видимости и блокировки движения).
- `id` (TEXT PK)
- `sceneId` (TEXT FK -> `scenes.id`)
- `x1`, `y1`, `x2`, `y2` (REAL NOT NULL)
- `kind` (TEXT NOT NULL: `'wall' | 'door' | 'secret_door' | 'window' | 'one_way'`)
- `doorState` (TEXT nullable: `'open' | 'closed' | 'locked'`)
- `blocksLight` (INTEGER bool NOT NULL default 1)
- `blocksSight` (INTEGER bool NOT NULL default 1)
- `blocksMovement` (INTEGER bool NOT NULL default 1)

### `fog_strokes`
Ручной слой тумана войны (кисть/прямоугольник/полигон).
- `id` (TEXT PK)
- `sceneId` (TEXT FK -> `scenes.id`)
- `mode` (TEXT NOT NULL: `'reveal' | 'hide'`)
- `shapeJson` (TEXT NOT NULL)
- `createdAt` (INTEGER)

### `fog_explored`
«Память» исследованной области.
- `sceneId` (TEXT FK -> `scenes.id`)
- `userId` (TEXT FK -> `users.id`)
- `maskBlob` (BLOB NOT NULL) — компактная битовая/PNG-маска пониженного разрешения
- PRIMARY KEY (`sceneId`, `userId`)

### `drawings`
Рисунки от руки и шаблоны заклинаний.
- `id` (TEXT PK)
- `sceneId` (TEXT FK -> `scenes.id`)
- `authorUserId` (TEXT FK -> `users.id`)
- `layer` (TEXT NOT NULL: `'drawings' | 'templates' | 'gm'`)
- `kind` (TEXT NOT NULL: `'freehand' | 'rect' | 'circle' | 'cone' | 'line' | 'cube'`)
- `dataJson` (TEXT NOT NULL)
- `color` (TEXT NOT NULL)
- `fillAlpha` (REAL NOT NULL default 0.25)
- `hidden` (INTEGER bool NOT NULL default 0)
- `createdAt` (INTEGER)

### `encounters`
Активный бой на сцене.
- `id` (TEXT PK)
- `sceneId` (TEXT FK -> `scenes.id`, UNIQUE)
- `active` (INTEGER bool NOT NULL default 0)
- `round` (INTEGER NOT NULL default 1)
- `turnIndex` (INTEGER NOT NULL default 0)
- `entriesJson` (TEXT NOT NULL) — `[{ id, tokenId, actorId, name, initiative, tieBreaker, groupKey, hidden, defeated }]`

### `chat_messages`
Чат, броски дайсов и системные логи.
- `id` (TEXT PK)
- `campaignId` (TEXT FK -> `campaigns.id`)
- `authorUserId` (TEXT FK -> `users.id`)
- `kind` (TEXT NOT NULL: `'text' | 'roll' | 'system'`)
- `visibility` (TEXT NOT NULL: `'public' | 'dm' | 'whisper'`)
- `recipientUserId` (TEXT FK -> `users.id` nullable)
- `content` (TEXT NOT NULL)
- `rollDataJson` (TEXT nullable) — `{ formula, total, output, isCritSuccess, isCritFail, label, groups }`
- `createdAt` (INTEGER)

### `audio_sfx`
Кнопки быстрых звуков (one-shot) на пульте ДМа.
- `id` (TEXT PK)
- `campaignId` (TEXT FK -> `campaigns.id`)
- `name` (TEXT NOT NULL)
- `assetId` (TEXT FK -> `assets.id`)
- `volume` (REAL NOT NULL default 0.7)
- `sortOrder` (INTEGER NOT NULL default 0)

---

## 3. Комнаты Socket.IO и анти-спойлер фильтрация

### Комнаты
- `campaign:{campaignId}` — общие события (список игроков онлайн, публичный чат)
- `campaign:{campaignId}:dm` — только ДМ (скрытые токены, тайные броски, `gmNotes`, потайные двери)
- `scene:{sceneId}` — события активной сцены пользователя
- `user:{userId}` — шёпот, личные листы и обновления `fog_explored`

### Правила проекции (для роли `'player'`)
1. **Токены:** `token.hidden === true` или `token.layer === 'gm'` полностью исключаются.
2. **HP врагов:** при `barMode === 'public_bar'` точные цифры не передаются — только статус (`healthy` > 75%, `wounded` 25–75%, `critical` 1–25%, `down` 0%).
3. **Стены:** `kind === 'secret_door'` отдаётся клиенту игрока как обычная `wall` до раскрытия ДМом.
4. **Акторы (листы):** `gmNotes` всегда вырезается; чужие `hidden`-листы и статы монстров игрокам не отправляются.
5. **Инициатива:** записи с `hidden === true` удаляются из списка.
6. **Чат:** `visibility === 'dm'` видит только ДМ; `visibility === 'whisper'` — только автор, получатель и ДМ.

---

## 4. Контракт WebSocket-событий (`packages/shared`)

Все входящие payload-ы валидируются через `zod`. Мутирующие события поддерживают ack-ответ `{ ok: true, data } | { ok: false, error }`.

### Клиент → Сервер (`ClientToServerEvents`)
| Группа | Событие | Назначение |
|---|---|---|
| Сессия | `auth:join` | Вход по имени + роли (для ДМа — PIN) или восстановление по `sessionToken` |
| Сессия | `camera:ping` | Пинг точки на сцене (виден всем на сцене) |
| Сессия | `camera:pull` | *(DM)* Перевести камеры всех (или выбранных) игроков в точку |
| Сцены | `scene:create`, `scene:update`, `scene:delete` | *(DM)* Управление сценами |
| Сцены | `scene:setActive` | *(DM)* Переключить активную сцену для всей группы или конкретных `userIds` |
| Токены | `token:create`, `token:delete` | *(DM)* Создание/удаление токенов (drag-and-drop из проводника или пресета) |
| Токены | `token:previewMove` | Троттлинг (~20 Гц) при перетаскивании, без записи в БД |
| Токены | `token:move` | Финальное перемещение (сервер проверяет права, стены и считает `moveUsedCells`) |
| Токены | `token:update`, `token:damage` | Изменение свойств, состояний, быстрый урон/лечение (`-12` / `+8`) |
| Стены | `wall:upsert`, `wall:delete` | *(DM)* Редактор стен и дверей |
| Стены | `door:toggle` | Открыть/закрыть/запереть дверь (проверка прав и расстояния для игроков) |
| Туман | `fog:stroke`, `fog:reset` | *(DM)* Ручное скрытие/открытие тумана |
| Туман | `fog:syncExplored` | Обновление «памяти» исследованной области для игрока |
| Рисунки | `drawing:create`, `drawing:update`, `drawing:delete` | Рисунки от руки и шаблоны заклинаний |
| Акторы | `actor:create`, `actor:update`, `actor:delete`, `actor:duplicate` | Листы персонажей и шаблоны монстров (с учётом прав владельца) |
| Бой | `encounter:start`, `encounter:end`, `encounter:nextTurn`, `encounter:prevTurn` | *(DM)* Управление боем |
| Бой | `encounter:upsertEntry`, `encounter:removeEntry` | *(DM)* Добавление/группировка/скрытие участников боя |
| Чат/Дайсы | `chat:send` | Сообщение или inline-команда `/r ...` |
| Чат/Дайсы | `dice:roll` | Структурированный бросок (из листа или панели кубиков) |
| Аудио | `audio:ambient`, `audio:sfx` | *(DM)* Синхронизация фонового трека и one-shot звуков |
| История | `history:undo` | Отмена последней атомарной команды текущего пользователя |

### Сервер → Клиент (`ServerToClientEvents`)
| Событие | Назначение |
|---|---|
| `session:snapshot` | Полное начальное состояние кампании, активной сцены и доступных сущностей (уже отфильтровано!) |
| `users:updated` | Список участников и онлайн-статус |
| `scene:listUpdated`, `scene:updated`, `scene:switched` | Обновления списка/настроек сцен и переключение карты |
| `token:created`, `token:previewMoved`, `token:updated`, `token:deleted` | Реалтайм-синхронизация токенов |
| `wall:upserted`, `wall:deleted` | Обновление стен и состояния дверей |
| `fog:stroked`, `fog:reset` | Обновление ручного тумана |
| `drawing:created`, `drawing:updated`, `drawing:deleted` | Синхронизация рисунков и шаблонов |
| `actor:created`, `actor:updated`, `actor:deleted` | Обновление доступных листов |
| `encounter:updated` | Текущее состояние трекера инициативы |
| `chat:message` | Новое сообщение или результат броска (отправлено только разрешённым получателям) |
| `camera:pinged`, `camera:pulled` | Пинг и принудительный фокус камеры |
| `audio:ambientChanged`, `audio:sfxPlayed` | Управление звуком на клиентах |
| `toast:error`, `toast:info` | Уведомления сервера |

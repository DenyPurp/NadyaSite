# Cozy English with Nadya (NadyaSite)

Next.js (App Router) + Prisma + PostgreSQL + Auth.js (NextAuth v5). Уютный кабинет английского: вход по логину/паролю, роли учитель/ученик, календарь занятий ученика (таймзона `Europe/Moscow`).

## Быстрый старт

```bash
git clone https://github.com/DenyPurp/NadyaSite.git
cd NadyaSite
cp .env.example .env
# заполните DATABASE_URL и AUTH_SECRET в .env (см. ниже)
npm install
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

Альтернативы: `npm run prisma:migrate` и `npm run prisma:seed`.

## Переменные окружения

Скопируйте `.env.example` в `.env` и заполните значения. Файл `.env` в git не коммитится.

| Переменная | Назначение | Откуда взять |
|---|---|---|
| `DATABASE_URL` | **Долговечный** Postgres URL | Neon / Vercel Postgres / локальный Postgres. Формат: `postgresql://USER:PASSWORD@HOST:PORT/DB`. **Не** SQLite / `file:./dev.db` — схема только `postgresql`; файловая БД пропадает при редеплое |
| `AUTH_SECRET` | Секрет сессий Auth.js | Сгенерировать: `openssl rand -base64 32` |
| `AUTH_URL` | Базовый URL приложения | Локаль: `http://localhost:3000`. Прод: `https://YOUR-APP.vercel.app` (или свой домен) |
| `AUTH_TRUST_HOST` | Доверять Host / X-Forwarded-* | Опционально; в коде уже `trustHost: true`. Нужен для `next start`, если `AUTH_URL` не задан |
| `AUTH_DEBUG` | Детали ошибки на форме входа | По умолчанию тип ошибки виден; `AUTH_DEBUG=0` скрывает |
| `CRON_SECRET` | Защита будущих cron-роутов | **Не нужен в v1** (сундук 10/20 без cron). Зарезервировано |
| `UPLOAD_ALLOW_EPHEMERAL` | Разрешить запись в эфемерный диск на Vercel | Только для демо; в проде нужен object storage |

**Windows / localhost:3000 checklist**

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DB
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=http://localhost:3000
```

- Файл называется `.env` (не `.env.txt`), в корне репозитория рядом с `package.json`.
- `AUTH_URL` — **`http://`**, не `https://`.
- Открывайте **тот же хост**, что в `AUTH_URL`. Не смешивайте `http://localhost:3000` и `http://127.0.0.1:3000` — Auth.js переписывает origin на `AUTH_URL`, сессия «теряется», маршруты ведут себя странно. Proxy редиректит loopback на хост из `AUTH_URL`.
- **Не** задавайте `NODE_ENV` в `.env` — это ломает диагностику логина.
- После смены `.env` или апгрейда Next: остановите `npm run dev`, `rmdir /s /q .next` (или удалите папку `.next`), снова `npm run dev`.
- На форме входа по умолчанию виден `error.type` (не «просто неверный пароль»). Скрыть: `AUTH_DEBUG=0`.
- Диагностика `/materials`: `npm run diagnose:materials` (сервер может быть запущен). Полный сброс на Windows: `scripts\recover-materials.bat`.

Без `DATABASE_URL` можно установить зависимости и собрать проект (`npm install`, `npm run build`) — клиент Prisma генерируется без живой БД. `migrate deploy` и `db seed` нужны только когда Postgres доступен.

## Prisma / PostgreSQL

- Схема: `prisma/schema.prisma`
- Миграции: `prisma/migrations/`
- Seed: `prisma/seed.ts` (`npx prisma db seed`) — **один раз** на пустую БД; по умолчанию **не** удаляет `Enrollment`
- Singleton клиента: `src/lib/prisma.ts`
- Проверка учителя после seed: `npm run check:seed-teacher` (нужен `DATABASE_URL`)
- Проверка записей на курс: `npm run check:enrollments`

Локально после смены схемы (migrate безопасен; seed — только если БД пустая / первый запуск):

```bash
npx prisma migrate deploy
# seed только при первом запуске или пустой БД — не после каждого restart:
# npx prisma db seed
npm run check:seed-teacher
npm run check:enrollments
```

### Почему «записи на курс» пропадали

**«Записи на курс»** = строки модели `Enrollment` в Postgres (не `AssignmentIssue` и не флаги доступа).

Перезапуск `npm run dev` / `next start` / обычный Vercel redeploy **сам по себе их не стирает**. Они исчезают только если:

1. `DATABASE_URL` указывает на эфемерную / новую БД (нет Neon/Vercel Postgres, другой URL на Preview, `migrate reset`), или
2. учитель снял запись / удалил курс (cascade), или
3. раньше recovery-скрипты снова гоняли seed после каждого сбоя — старый seed ещё и сбрасывал демо-уроки/материалы/`Homework`/`Goal` у `student1` (записи `Enrollment` он и раньше не `deleteMany`, но после пустой БД восстанавливал только seed-пару `student1` → General English B1).

Сейчас seed по умолчанию: upsert пользователей/курса/одной записи `student1`, демо-данные дописывает только если их ещё нет. Жёсткий сброс демо: `SEED_RESET_DEMO=1 npx prisma db seed`. Сброс паролей seed-логинов: `SEED_RESET_PASSWORDS=1`. `vercel-build` делает только `migrate deploy` — **без seed**.

## Деплой на Vercel + Postgres

Репозиторий готов к деплою: `vercel.json` задаёт `npm run vercel-build`
(`prisma generate` → `prisma migrate deploy` → `next build`). Регион по
умолчанию — `fra1` (Frankfurt; ближе к Europe/Moscow, чем `iad1`).

### 1. База

1. Создайте Neon или Vercel Postgres.
2. Скопируйте connection string в `DATABASE_URL` (для Neon на serverless
   предпочтите **pooled** URL).
3. Миграции накатываются на каждый Production/Preview build через
   `vercel-build`. Отдельно `migrate deploy` руками не обязателен, если build
   успешен.

### 2. Secrets в Vercel

Project → **Settings → Environment Variables** (Production, при необходимости Preview):

| Name | Example / notes |
|---|---|
| `DATABASE_URL` | pooled Postgres URL |
| `AUTH_SECRET` | `openssl rand -base64 32` — **новый** секрет, не из локального `.env` |
| `AUTH_URL` | `https://<project>.vercel.app` или кастомный домен (`https://…`) |

`CRON_SECRET` для v1 не нужен. Не коммитьте `.env` / `.vercel`.

После первого успешного деплоя с **одной и той же** долговечной БД один раз
прогоните seed (локально против prod URL или через Vercel CLI / одноразовый job).
Не запускайте seed на каждый redeploy.

```bash
DATABASE_URL="postgresql://…" npx prisma db seed
DATABASE_URL="postgresql://…" npm run check:seed-teacher
DATABASE_URL="postgresql://…" npm run check:enrollments
```

Ожидаемый вывод check: `OK: seed teacher ready — login=teacher …`.
Пароль seed-учителя (`teacher` / `teacher123`) — **только для smoke**; сразу
смените пароль или создайте нового учителя и удалите seed-учётки.

**Действие для Дениса (Vercel):** в Project → Settings → Environment Variables
для Production задайте стабильный `DATABASE_URL` от Neon / Vercel Postgres
(pooled), плюс `AUTH_SECRET` и `AUTH_URL`. Preview лучше либо отключить БД-записи,
либо дать отдельную долговечную Preview-БД — не пустой инстанс на каждый PR.

### 3. Загрузки файлов

Файлы больше не лежат в `public/uploads` (это было публично без сессии).
Теперь:

- запись: `POST /api/upload` → диск `storage/uploads/{scope}/…`
- чтение: `GET /api/uploads/{scope}/{file}` с проверкой роли
  - учитель — любой scope
  - ученик — свой `userId` или общий `teacher` (материалы / сундук)

На Vercel диск эфемерный: без object storage `POST /api/upload` отвечает
**503** (пока не задан `UPLOAD_ALLOW_EPHEMERAL=1` для демо). Для продакшена
подключите Blob/S3 и сохраняйте URL в тех же полях `fileUrl` / `photoUrl`.

### 4. Чеклист первого деплоя

1. Импорт GitHub-репо в Vercel, framework Next.js, build = `npm run vercel-build` (из `vercel.json`).
2. Выставить `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`.
3. Deploy → дождаться зелёного build (внутри уже `migrate deploy`).
4. Seed + `npm run check:seed-teacher`.
5. Открыть `/login`, войти учителем, проверить `/admin`; учеником — `/`.
6. Загрузки файлов на Vercel — после object storage (см. выше).

## Тестовые учётные записи (после seed)

Только для локальной разработки. Не используйте в продакшене.

| Логин | Пароль | Роль |
|---|---|---|
| `teacher` | `teacher123` | TEACHER |
| `student1` | `student321` | STUDENT |
| `student2` | `student321` | STUDENT |

Seed безопасен по умолчанию: upsert по `login` / фиксированному id курса, **без**
`deleteMany` по `Enrollment`. Демо-уроки/материалы обновляются только при пустой
демо-зоне или с `SEED_RESET_DEMO=1`.

**«Мои курсы»** строится из `Enrollment` (не из уроков). Seed записывает только **`student1`**; у **`student2`** курсов нет, пока учитель не запишет его в админке. Записи, которые учитель сделал в админке, переживают restart и повторный безопасный seed.

Сессия JWT хранит `user.id`. После `migrate reset`, смены `DATABASE_URL` или пересоздания БД старый cookie может указывать на чужой/удалённый id — «Мои курсы» пустые при живых строках в БД. Выйдите и войдите снова (или очистите cookies для `localhost:3000`). Код уже чинит id по `login` (`requireSessionUser`).

### После `git pull` (Windows) — пустые «Мои курсы»

```bat
git pull
npm install
npx prisma migrate deploy
rmdir /s /q .next
npm run check:enrollments
npm run dev
```

Seed после pull **не** нужен, если БД уже живая. Только на совсем пустой БД: `npx prisma db seed`.

1. Выйти из старой сессии (или очистить cookies `localhost:3000`), войти как `student1` / `student321`.
2. Должен появиться **General English B1** (если seed когда-то уже был).
3. Если пусто: тот же `DATABASE_URL` в `.env`, что и у работающего приложения; `teacher` → **Курсы** / **Ученики** → **Записать ученика** → снова войти учеником.

### `/materials` пустой, 404 или «redirected you too many times» (Windows)

Маршруты: `/materials` и alias `/student/materials` (кнопка «Все материалы» ведёт на alias с hard navigation). Частые runtime-причины:

1. Открыт **другой хост**, чем `AUTH_URL` (`127.0.0.1` vs `localhost`).
2. Застёганный Turbopack / `.next` после `git pull` (сервер не останавливали перед удалением `.next`).
3. В адресной строке `/Materials` (App Router **case-sensitive**) — **только** `src/proxy.ts` сворачивает регистр. Не добавляйте `redirects()` `/Materials` → `/materials` в `next.config`: Next матчит redirects **без учёта регистра** и получается `ERR_TOO_MANY_REDIRECTS` на самом `/materials`.
4. На дашборде счётчик «N материалов» без списка — сделайте hard refresh после `git pull` / `recover-materials.bat`; список и счётчик берутся из одного массива.

**Пуленепробиваемый сброс:**

```bat
scripts\recover-materials.bat
```

Или вручную:

```bat
taskkill /F /IM node.exe
git checkout main
git pull origin main
dir src\app\materials\page.tsx
dir src\app\student\materials\page.tsx
rmdir /s /q .next
if exist node_modules\.cache rmdir /s /q node_modules\.cache
npm install
npx prisma migrate deploy
npm run check:enrollments
npm run dev
```

Seed здесь не вызываем — чтобы не трогать живые данные. Только если БД пустая: `npx prisma db seed`.

Потом **только** `http://localhost:3000` (если так в `.env`), войти `student1` / `student321`, открыть `/student/materials` (или `/materials`). Проверка: `npm run diagnose:materials`.

Заметка: в RSC/PPR payload на **каждой** странице есть слот `"404: This page could not be found"` — это default `notFound` у layout, **не** видимый 404. Смотрите UI / `diagnose:materials` (`VISIBLE_NEXT_404` vs `MATERIALS_UI`).

## Auth.js

Credentials (логин/пароль) в `src/auth.ts`, route `src/app/api/auth/[...nextauth]/route.ts`.

- Страница входа: `/login` (без саморегистрации)
- После входа: ученик → `/` (приветствие, компактный календарь, ДЗ, цели); учитель → `/admin`
- Защита маршрутов: `src/proxy.ts` (Next.js 16; бывший middleware) + `src/auth.config.ts` (роль `TEACHER` для `/admin`)
- Выход: кнопка «Выйти»
- Seed для `student1`: курс + **enrollment**, уроки, материалы, домашние задания (`Homework`) и цели (`Goal`) с прогрессом
- Временный переключатель сезона на главной ученика (cookie override) — только для теста палитры
- Выдачи 10/20 (`AssignmentIssue`) — зарезервированная панель на дашборде, без CRUD в этой версии

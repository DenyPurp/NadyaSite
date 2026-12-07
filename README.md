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
| `DATABASE_URL` | Postgres connection string | Neon / локальный Postgres / другой хостинг. Формат: `postgresql://USER:PASSWORD@HOST:PORT/DB` |
| `AUTH_SECRET` | Секрет сессий Auth.js | Сгенерировать: `openssl rand -base64 32` |
| `AUTH_URL` | Базовый URL приложения | Для локали: `http://localhost:3000` (именно `http`, не `https`) |
| `AUTH_TRUST_HOST` | Доверять Host / X-Forwarded-* | Опционально; в коде уже `trustHost: true`. Нужен для `next start`, если `AUTH_URL` не задан |
| `AUTH_DEBUG` | Детали ошибки на форме входа | По умолчанию тип ошибки виден; `AUTH_DEBUG=0` скрывает |

**Windows / localhost:3000 checklist**

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DB
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=http://localhost:3000
```

- Файл называется `.env` (не `.env.txt`), в корне репозитория рядом с `package.json`.
- `AUTH_URL` — **`http://`**, не `https://`.
- **Не** задавайте `NODE_ENV` в `.env` — это ломает диагностику логина.
- После смены `.env` или апгрейда Next: остановите `npm run dev`, `rmdir /s /q .next` (или удалите папку `.next`), снова `npm run dev`.
- На форме входа по умолчанию виден `error.type` (не «просто неверный пароль»). Скрыть: `AUTH_DEBUG=0`.

Без `DATABASE_URL` можно установить зависимости и собрать проект (`npm install`, `npm run build`) — клиент Prisma генерируется без живой БД. `migrate deploy` и `db seed` нужны только когда Postgres доступен.

## Prisma / PostgreSQL

- Схема: `prisma/schema.prisma`
- Миграции: `prisma/migrations/`
- Seed: `prisma/seed.ts` (`npx prisma db seed`)
- Singleton клиента: `src/lib/prisma.ts`

## Тестовые учётные записи (после seed)

Только для локальной разработки. Не используйте в продакшене.

| Логин | Пароль | Роль |
|---|---|---|
| `teacher` | `teacher123` | TEACHER |
| `student1` | `student321` | STUDENT |
| `student2` | `student321` | STUDENT |

Seed идемпотентен: повторный запуск обновляет тех же пользователей по `login`.

**«Мои курсы»** строится из `Enrollment` (не из уроков). Seed записывает только **`student1`**; у **`student2`** курсов нет, пока учитель не запишет его в админке.

Сессия JWT хранит `user.id`. После `migrate reset`, смены `DATABASE_URL` или пересоздания БД старый cookie может указывать на чужой/удалённый id — «Мои курсы» пустые при живом seed. Выйдите и войдите снова (или очистите cookies для `localhost:3000`).

### После `git pull` (Windows) — пустые «Мои курсы»

```bat
git pull
npm install
npx prisma migrate deploy
npx prisma db seed
rmdir /s /q .next
npm run dev
```

1. Выйти из старой сессии (или очистить cookies `localhost:3000`), войти как `student1` / `student321`.
2. Должен появиться **General English B1**.
3. Если пусто: тот же `DATABASE_URL` в `.env`, что и для seed; `teacher` / `teacher123` → **Курсы и материалы** / **Ученики** → **Записать ученика** → снова войти учеником.

## Auth.js

Credentials (логин/пароль) в `src/auth.ts`, route `src/app/api/auth/[...nextauth]/route.ts`.

- Страница входа: `/login` (без саморегистрации)
- После входа: ученик → `/` (приветствие, компактный календарь, ДЗ, цели); учитель → `/admin`
- Защита маршрутов: `src/proxy.ts` (Next.js 16; бывший middleware) + `src/auth.config.ts` (роль `TEACHER` для `/admin`)
- Выход: кнопка «Выйти»
- Seed для `student1`: курс + **enrollment**, уроки, материалы, домашние задания (`Homework`) и цели (`Goal`) с прогрессом
- Временный переключатель сезона на главной ученика (cookie override) — только для теста палитры
- Выдачи 10/20 (`AssignmentIssue`) — зарезервированная панель на дашборде, без CRUD в этой версии

import { PrismaClient, Role } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

const BCRYPT_ROUNDS = 10;
const CALENDAR_TZ = "Europe/Moscow";
const SEED_COURSE_ID = "seed-course-general-english";

/**
 * Seed is safe by default: upserts demo users / course / one enrollment and
 * never deletes rows. Teacher-created Enrollment rows survive re-seed and
 * process restarts when DATABASE_URL points at durable Postgres.
 *
 * Optional destructive demo refresh (lessons / materials / homework / goals
 * for student1 only — still never deletes Enrollment):
 *   SEED_RESET_DEMO=1 npx prisma db seed
 *
 * Optional password overwrite for seed logins (teacher/student1/student2):
 *   SEED_RESET_PASSWORDS=1 npx prisma db seed
 */
const RESET_DEMO = process.env.SEED_RESET_DEMO === "1";
const RESET_PASSWORDS = process.env.SEED_RESET_PASSWORDS === "1";

type SeedUser = {
  login: string;
  password: string;
  displayName: string;
  role: Role;
  age?: number | null;
  schoolClass?: string | null;
};

/** Plain passwords are for local/dev seeding only — see README. */
const SEED_USERS: SeedUser[] = [
  {
    login: "teacher",
    password: "teacher123",
    displayName: "Надя (учитель)",
    role: Role.TEACHER,
  },
  {
    login: "student1",
    password: "student321",
    displayName: "Анна Ученица",
    role: Role.STUDENT,
    age: 14,
    schoolClass: "8А",
  },
  {
    login: "student2",
    password: "student321",
    displayName: "Иван Ученик",
    role: Role.STUDENT,
    age: 13,
    schoolClass: "7Б",
  },
];

function moscowTodayKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CALENDAR_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  const dt = new Date(utc);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function utcDateFromDayKey(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00.000Z`);
}

type SampleLesson = {
  offsetDays: number;
  topic: string;
  notes: string;
};

/** Relative to “today” in Europe/Moscow so the calendar demo stays populated. */
const STUDENT1_LESSONS: SampleLesson[] = [
  {
    offsetDays: -2,
    topic: "Present Perfect: уже / ещё / just",
    notes:
      "Разобрали already, yet, just. Дома: 8 предложений про свою неделю. Анна путала for/since — повторили на примерах.",
  },
  {
    offsetDays: -5,
    topic: "Small talk: weekend plans",
    notes:
      "Диалоги про выходные. Фразы: I’m thinking of… / How about…? Произношение th в think / that.",
  },
  {
    offsetDays: -12,
    topic: "Past Simple vs Past Continuous",
    notes:
      "Картинки «что происходило, когда…». Ключ: was/were + V-ing для фона, Past Simple для события.",
  },
  {
    offsetDays: -19,
    topic: "Vocabulary: travel & airports",
    notes:
      "20 слов: boarding pass, gate, delay. Мини-ролевая у стойки регистрации. ДЗ: описать воображаемую поездку.",
  },
  {
    offsetDays: -28,
    topic: "Conditionals 0 & 1",
    notes:
      "If it rains… / If you heat ice… Схема на доске. Устная практика: советы другу перед экзаменом.",
  },
  {
    offsetDays: -40,
    topic: "Listening: café dialogue",
    notes:
      "Аудио B1 — заказ в кафе. Выписали would like / could I have. Отработали интонацию вежливой просьбы.",
  },
  {
    offsetDays: -55,
    topic: "Writing: short email to a teacher",
    notes:
      "Структура: greeting → reason → ask → closing. Исправили Dear teacher на Dear Nadya. Homework: письмо на 80–100 слов.",
  },
];

async function ensureSeedUsers() {
  for (const user of SEED_USERS) {
    const existing = await prisma.user.findUnique({
      where: { login: user.login },
      select: { id: true },
    });

    if (!existing) {
      const passwordHash = await hash(user.password, BCRYPT_ROUNDS);
      await prisma.user.create({
        data: {
          login: user.login,
          passwordHash,
          displayName: user.displayName,
          role: user.role,
          age: user.age ?? null,
          schoolClass: user.schoolClass ?? null,
        },
      });
      console.log(`Created ${user.role}: ${user.login}`);
      continue;
    }

    const updateData: {
      displayName: string;
      role: Role;
      age: number | null;
      schoolClass: string | null;
      passwordHash?: string;
    } = {
      displayName: user.displayName,
      role: user.role,
      age: user.age ?? null,
      schoolClass: user.schoolClass ?? null,
    };

    if (RESET_PASSWORDS) {
      updateData.passwordHash = await hash(user.password, BCRYPT_ROUNDS);
    }

    await prisma.user.update({
      where: { login: user.login },
      data: updateData,
    });
    console.log(
      RESET_PASSWORDS
        ? `Updated ${user.role}: ${user.login} (password reset)`
        : `Kept ${user.role}: ${user.login} (id stable; password unchanged)`,
    );
  }
}

async function ensureSeedCourseAndEnrollment(student1Id: string) {
  const course = await prisma.course.upsert({
    where: { id: SEED_COURSE_ID },
    create: {
      id: SEED_COURSE_ID,
      title: "General English B1",
      description: "Личный курс Анны: разговорная практика и грамматика.",
    },
    update: {
      title: "General English B1",
      description: "Личный курс Анны: разговорная практика и грамматика.",
    },
  });

  // Upsert only — never delete Enrollment rows (teacher-created записи stay).
  await prisma.enrollment.upsert({
    where: {
      studentId_courseId: {
        studentId: student1Id,
        courseId: course.id,
      },
    },
    create: {
      studentId: student1Id,
      courseId: course.id,
    },
    update: {},
  });

  return course;
}

async function refreshStudent1Demo(student1Id: string, courseId: string) {
  console.log(
    "SEED_RESET_DEMO=1 — replacing demo lessons/materials/homework/goals for student1 (enrollments untouched).",
  );

  await prisma.lesson.deleteMany({ where: { studentId: student1Id } });

  const todayKey = moscowTodayKey();
  for (const sample of STUDENT1_LESSONS) {
    const dayKey = shiftDayKey(todayKey, sample.offsetDays);
    await prisma.lesson.create({
      data: {
        date: utcDateFromDayKey(dayKey),
        topic: sample.topic,
        notes: sample.notes,
        courseId,
        studentId: student1Id,
      },
    });
    console.log(`Seeded lesson ${dayKey}: ${sample.topic}`);
  }

  await prisma.material.deleteMany({ where: { courseId } });
  const firstLesson = await prisma.lesson.findFirst({
    where: { studentId: student1Id, courseId },
    orderBy: { date: "desc" },
    select: { id: true },
  });
  await prisma.material.create({
    data: {
      title: "Present Perfect — шпаргалка",
      type: "TEXT",
      content:
        "already / yet / just. Have/Has + V3. Анна: повторить for/since на 5 своих примерах.",
      courseId,
      lessonId: firstLesson?.id ?? null,
    },
  });
  await prisma.material.create({
    data: {
      title: "Travel vocabulary list",
      type: "LINK",
      content: "Список из 20 слов: boarding pass, gate, delay…",
      fileUrl: "https://example.com/travel-vocab",
      courseId,
    },
  });
  await prisma.material.create({
    data: {
      title: "Irregular verbs — памятка PDF",
      type: "FILE",
      content: "Краткая таблица неправильных глаголов для повторения.",
      fileUrl:
        "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
      courseId,
    },
  });
  console.log("Seeded course materials");

  await prisma.homework.deleteMany({ where: { studentId: student1Id } });
  const homeworkSamples = [
    {
      offsetDays: -1,
      title: "8 предложений про свою неделю (Present Perfect)",
    },
    {
      offsetDays: 0,
      title: "Диалог: weekend plans — записать голосом 1 минуту",
    },
    {
      offsetDays: 2,
      title: "Выучить 10 travel-слов и придумать 5 фраз",
    },
  ];
  for (const hw of homeworkSamples) {
    const dayKey = shiftDayKey(todayKey, hw.offsetDays);
    await prisma.homework.create({
      data: {
        studentId: student1Id,
        date: utcDateFromDayKey(dayKey),
        title: hw.title,
      },
    });
    console.log(`Seeded homework ${dayKey}: ${hw.title}`);
  }

  await prisma.goal.deleteMany({ where: { studentId: student1Id } });
  // Mix of statuses for dashboard demo: not started / in progress / done.
  const goals = [
    { title: "Уверенный Present Perfect в речи", progress: 55 },
    { title: "Словарный запас travel B1", progress: 0 },
    { title: "Письмо учителю 80–100 слов без грубых ошибок", progress: 100 },
  ];
  for (const goal of goals) {
    await prisma.goal.create({
      data: {
        studentId: student1Id,
        title: goal.title,
        progress: goal.progress,
      },
    });
    console.log(`Seeded goal: ${goal.title} (${goal.progress}%)`);
  }
}

async function ensureStudent1DemoIfEmpty(student1Id: string, courseId: string) {
  const [lessonCount, materialCount, homeworkCount, goalCount] =
    await Promise.all([
      prisma.lesson.count({ where: { studentId: student1Id } }),
      prisma.material.count({ where: { courseId } }),
      prisma.homework.count({ where: { studentId: student1Id } }),
      prisma.goal.count({ where: { studentId: student1Id } }),
    ]);

  if (
    lessonCount === 0 &&
    materialCount === 0 &&
    homeworkCount === 0 &&
    goalCount === 0
  ) {
    console.log(
      "Empty demo for student1 — filling lessons/materials/homework/goals once.",
    );
    await refreshStudent1Demo(student1Id, courseId);
    return;
  }

  console.log(
    `Demo data present (lessons=${lessonCount}, materials=${materialCount}, homework=${homeworkCount}, goals=${goalCount}) — left untouched. Set SEED_RESET_DEMO=1 to replace.`,
  );
}

function assertDurableDatabaseUrl() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Enrollments live in Postgres — configure a durable DATABASE_URL (Neon / Vercel Postgres / local Postgres), not SQLite.",
    );
  }
  const lower = url.toLowerCase();
  if (lower.startsWith("file:") || lower.includes("sqlite")) {
    throw new Error(
      "DATABASE_URL looks like SQLite (file:…). This project uses PostgreSQL only. SQLite files are wiped with the app disk on many hosts (Vercel, Docker without a volume). Use a durable Postgres URL.",
    );
  }
}

async function main() {
  assertDurableDatabaseUrl();

  console.log(
    `Seed mode: RESET_DEMO=${RESET_DEMO ? "1" : "0"}, RESET_PASSWORDS=${RESET_PASSWORDS ? "1" : "0"}`,
  );

  await ensureSeedUsers();

  const student1 = await prisma.user.findUniqueOrThrow({
    where: { login: "student1" },
  });

  const course = await ensureSeedCourseAndEnrollment(student1.id);

  if (RESET_DEMO) {
    await refreshStudent1Demo(student1.id, course.id);
  } else {
    await ensureStudent1DemoIfEmpty(student1.id, course.id);
  }

  const enrollmentCount = await prisma.enrollment.count();
  console.log(
    `Enrollment rows now: ${enrollmentCount} (seed never deletes Enrollment).`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

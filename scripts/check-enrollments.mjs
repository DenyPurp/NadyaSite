/**
 * Smoke-check that Enrollment ("записи на курс") rows exist and DATABASE_URL
 * looks durable. Exit 0 on success; 1 on failure.
 *
 * Usage: npm run check:enrollments
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadDotEnv() {
  if (process.env.DATABASE_URL) return;
  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("FAIL: DATABASE_URL is not set (env or .env).");
  process.exit(1);
}

const lower = url.toLowerCase();
if (lower.startsWith("file:") || lower.includes("sqlite")) {
  console.error(
    "FAIL: DATABASE_URL looks like SQLite. Use durable PostgreSQL — file DBs are wiped on redeploy/restart on many hosts.",
  );
  process.exit(1);
}

if (!/^postgres(ql)?:\/\//i.test(url)) {
  console.error(
    "FAIL: DATABASE_URL should start with postgresql:// (or postgres://).",
  );
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const [enrollmentCount, studentCount, courseCount] = await Promise.all([
    prisma.enrollment.count(),
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.course.count(),
  ]);

  console.log(
    `OK: durable Postgres URL present. Enrollment=${enrollmentCount}, students=${studentCount}, courses=${courseCount}`,
  );
  console.log(
    "Note: restarting Next.js does not clear Enrollment. Wipes happen only if the DB itself is recreated (wrong/ephemeral DATABASE_URL, migrate reset) or a teacher unenrolls / deletes a course.",
  );

  if (enrollmentCount === 0 && studentCount > 0 && courseCount > 0) {
    console.warn(
      "WARN: students and courses exist but Enrollment is empty — teacher must «Записать ученика» in /admin, or run a one-time seed for student1.",
    );
  }
} catch (error) {
  console.error("FAIL: could not query Enrollment.", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

#!/usr/bin/env node
/**
 * Verifies the seed teacher account exists after migrate + seed.
 * Exit 0 on success; 1 on failure. Requires DATABASE_URL (env or .env).
 *
 * Usage: npm run check:seed-teacher
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient, Role } from "@prisma/client";

const EXPECTED_LOGIN = process.env.SEED_TEACHER_LOGIN || "teacher";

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
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadDotEnv();

  if (!process.env.DATABASE_URL) {
    console.error("FAIL: DATABASE_URL is not set (env or .env).");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const teacher = await prisma.user.findUnique({
      where: { login: EXPECTED_LOGIN },
      select: {
        id: true,
        login: true,
        role: true,
        displayName: true,
        passwordHash: true,
      },
    });

    if (!teacher) {
      console.error(
        `FAIL: no user with login "${EXPECTED_LOGIN}". Run: npx prisma db seed`,
      );
      process.exit(1);
    }

    if (teacher.role !== Role.TEACHER) {
      console.error(
        `FAIL: "${EXPECTED_LOGIN}" exists but role is ${teacher.role}, expected TEACHER.`,
      );
      process.exit(1);
    }

    if (!teacher.passwordHash || teacher.passwordHash.length < 20) {
      console.error(
        `FAIL: "${EXPECTED_LOGIN}" has an empty/invalid passwordHash.`,
      );
      process.exit(1);
    }

    console.log(
      `OK: seed teacher ready — login=${teacher.login} displayName=${teacher.displayName} id=${teacher.id}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("FAIL:", error);
  process.exit(1);
});

import { PrismaClient } from "@prisma/client";

/**
 * Prisma talks to durable Postgres via DATABASE_URL.
 * Restarting Next.js only recreates this client — it does not wipe Enrollment
 * («записи на курс»). Data loss means the database itself was recreated
 * (ephemeral URL / migrate reset) or a teacher deleted a course / unenrolled.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

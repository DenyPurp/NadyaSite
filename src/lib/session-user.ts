import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export type SessionUser = {
  id: string;
  login: string;
  role: Role;
  displayName: string;
};

/**
 * Resolve the signed-in user against the live DB.
 *
 * JWT sessions keep a frozen `user.id`. After `migrate reset` / DB recreate +
 * seed, that id can point at a deleted row while enrollments hang on the new
 * cuid — «Мои курсы» stays empty even though admin shows the student enrolled.
 * Prefer `login` (stable) when present; fall back to id; heal the id from DB.
 */
export async function requireSessionUser(): Promise<SessionUser> {
  const session = await auth();
  const tokenUser = session?.user;

  if (!tokenUser) {
    redirect("/login");
  }

  const login =
    typeof tokenUser.login === "string" && tokenUser.login.trim()
      ? tokenUser.login.trim()
      : null;
  const tokenId =
    typeof tokenUser.id === "string" && tokenUser.id.trim()
      ? tokenUser.id.trim()
      : null;

  if (login) {
    const byLogin = await prisma.user.findUnique({
      where: { login },
      select: {
        id: true,
        login: true,
        role: true,
        displayName: true,
      },
    });
    if (byLogin) {
      return byLogin;
    }
  }

  if (tokenId) {
    const byId = await prisma.user.findUnique({
      where: { id: tokenId },
      select: {
        id: true,
        login: true,
        role: true,
        displayName: true,
      },
    });
    if (byId) {
      return byId;
    }
  }

  // Stale JWT after DB wipe — force a fresh login so authorize writes a new id.
  redirect("/login");
}

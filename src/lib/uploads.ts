import path from "node:path";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lessonDateKey, moscowTodayKey } from "@/lib/moscow-time";
import { getStudentMaterials } from "@/lib/materials";

/** Private on-disk root (not under public/ — served only via /api/uploads). */
export const UPLOAD_STORAGE_ROOT = path.join(process.cwd(), "storage", "uploads");

/** Teacher-scoped folder name — materials / chest photos. */
export const TEACHER_UPLOAD_SCOPE = "teacher";

const SAFE_SEGMENT = /^[A-Za-z0-9._\-]+$/;
const SAFE_FILE = /^[A-Za-z0-9._\-а-яА-ЯёЁ]+$/;

/**
 * URL shape: /api/uploads/{scope}/{fileName}
 * scope = "teacher" | student user id
 */
export const UPLOAD_API_URL_RE =
  /^\/api\/uploads\/([A-Za-z0-9._\-]+)\/([A-Za-z0-9._\-а-яА-ЯёЁ]+)$/;

export function isSafeUploadApiUrl(url: string): boolean {
  if (!UPLOAD_API_URL_RE.test(url)) return false;
  if (url.includes("..") || url.includes("//")) return false;
  return true;
}

export function uploadScopeForRole(role: Role, userId: string): string {
  return role === Role.TEACHER ? TEACHER_UPLOAD_SCOPE : userId;
}

export function buildUploadApiUrl(scope: string, storedName: string): string {
  return `/api/uploads/${scope}/${storedName}`;
}

export function resolveUploadDiskPath(
  scope: string,
  fileName: string,
): string | null {
  if (!SAFE_SEGMENT.test(scope) || !SAFE_FILE.test(fileName)) {
    return null;
  }
  if (scope.includes("..") || fileName.includes("..")) {
    return null;
  }
  const dir = path.resolve(UPLOAD_STORAGE_ROOT, scope);
  const full = path.resolve(dir, fileName);
  if (!full.startsWith(dir + path.sep) && full !== dir) {
    return null;
  }
  return full;
}

/**
 * TEACHER — any scoped upload.
 * STUDENT — own folder always; teacher/ only when referenced by an allowed
 * material or an open chest issue for that student.
 */
export async function canReadUpload(
  role: Role,
  userId: string,
  scope: string,
  fileName: string,
): Promise<boolean> {
  if (role === Role.TEACHER) return true;
  if (role !== Role.STUDENT) return false;

  if (scope === userId) return true;
  if (scope !== TEACHER_UPLOAD_SCOPE) return false;

  const url = buildUploadApiUrl(scope, fileName);

  const materials = await getStudentMaterials(userId);
  if (materials.some((m) => m.fileUrl === url)) {
    return true;
  }

  const todayKey = moscowTodayKey();
  const chest = await prisma.assignmentIssue.findFirst({
    where: {
      studentId: userId,
      photoUrl: url,
    },
    select: { issueDate: true },
  });
  if (chest && lessonDateKey(chest.issueDate) <= todayKey) {
    return true;
  }

  return false;
}

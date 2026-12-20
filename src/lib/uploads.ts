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

/** Last path segment of an upload URL, for download labels. */
export function uploadFileLabel(url: string): string {
  try {
    const pathName = url.startsWith("http") ? new URL(url).pathname : url;
    const name = pathName.split("/").filter(Boolean).pop();
    return name || "файл";
  } catch {
    return "файл";
  }
}

const LEGACY_HOMEWORK_FILE_LINE =
  /(?:^|\n)Файл:\s*(\/api\/uploads\/[A-Za-z0-9._\-]+\/[A-Za-z0-9._\-а-яА-ЯёЁ]+)(?=\n|$)/;

/**
 * Teacher homework files used to be appended to the description as
 * `Файл: /api/uploads/...`. Prefer the dedicated field; fall back to that line
 * and strip it so the student never sees a raw path.
 */
export function resolveHomeworkAttachment(
  description: string | null,
  storedFileUrl?: string | null,
): { description: string | null; fileUrl: string | null } {
  const fromField =
    storedFileUrl && isSafeUploadApiUrl(storedFileUrl) ? storedFileUrl : null;

  let text = description ?? "";
  let fromLegacy: string | null = null;
  const match = text.match(LEGACY_HOMEWORK_FILE_LINE);
  if (match?.[1] && isSafeUploadApiUrl(match[1])) {
    fromLegacy = match[1];
    text = text.replace(LEGACY_HOMEWORK_FILE_LINE, "\n");
  }

  const cleaned = text.replace(/\n{2,}/g, "\n").trim();
  return {
    description: cleaned || null,
    fileUrl: fromField ?? fromLegacy,
  };
}

/**
 * Homework edit: a newly uploaded teacher file replaces the attachment.
 * An empty dropzone keeps the current file, including a legacy path that
 * still lives only in the description.
 */
export function homeworkFileUrlAfterEdit(
  uploadedUrl: string,
  existingDescription: string | null,
  existingFileUrl: string | null,
): string | null {
  const uploaded = uploadedUrl.trim();
  if (uploaded) return uploaded;
  return resolveHomeworkAttachment(existingDescription, existingFileUrl).fileUrl;
}

/**
 * Material edit: a new upload or a new link replaces the stored URL.
 * Leaving both empty keeps the file or link the material already has.
 */
export function materialFileUrlAfterEdit(
  uploadedUrl: string,
  linkUrl: string,
  existingFileUrl: string | null,
): string | null {
  const uploaded = uploadedUrl.trim();
  if (uploaded) return uploaded;
  const link = linkUrl.trim();
  if (link) return link;
  return existingFileUrl?.trim() || null;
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
 * material, an open chest issue, or that student's own homework attachment.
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

  const homeworkRows = await prisma.homework.findMany({
    where: {
      studentId: userId,
      OR: [{ fileUrl: url }, { description: { contains: url } }],
    },
    select: { fileUrl: true, description: true },
  });
  if (
    homeworkRows.some(
      (row) =>
        resolveHomeworkAttachment(row.description, row.fileUrl).fileUrl === url,
    )
  ) {
    return true;
  }

  return false;
}

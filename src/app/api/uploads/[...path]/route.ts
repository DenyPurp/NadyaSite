import { createReadStream } from "node:fs";
import { access, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { auth } from "@/auth";
import {
  canReadUpload,
  resolveUploadDiskPath,
} from "@/lib/uploads";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain",
  ".rtf": "application/rtf",
};

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  const role = session?.user?.role;
  const userId = session?.user?.id;
  if (!userId || (role !== Role.TEACHER && role !== Role.STUDENT)) {
    return NextResponse.json({ error: "Нет доступа." }, { status: 403 });
  }

  const parts = (await context.params).path ?? [];
  if (parts.length !== 2) {
    return NextResponse.json({ error: "Некорректный путь." }, { status: 400 });
  }
  const [scope, fileName] = parts;
  if (!scope || !fileName) {
    return NextResponse.json({ error: "Некорректный путь." }, { status: 400 });
  }

  if (!(await canReadUpload(role, userId, scope, fileName))) {
    return NextResponse.json({ error: "Нет доступа." }, { status: 403 });
  }

  const diskPath = resolveUploadDiskPath(scope, fileName);
  if (!diskPath) {
    return NextResponse.json({ error: "Некорректный путь." }, { status: 400 });
  }

  try {
    await access(diskPath);
  } catch {
    return NextResponse.json({ error: "Файл не найден." }, { status: 404 });
  }

  const info = await stat(diskPath);
  if (!info.isFile()) {
    return NextResponse.json({ error: "Файл не найден." }, { status: 404 });
  }

  const ext = fileName.includes(".")
    ? `.${fileName.split(".").pop()!.toLowerCase()}`
    : "";
  const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const stream = createReadStream(diskPath);
  const webStream = Readable.toWeb(stream) as unknown as ReadableStream;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(info.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

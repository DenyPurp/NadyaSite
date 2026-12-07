import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Role } from "@prisma/client";
import { LogoutButton } from "@/components/logout-button";
import { StudentMaterials } from "@/components/student-materials";
import { getStudentMaterials } from "@/lib/materials";
import { requireSessionUser } from "@/lib/session-user";

function MaterialsChrome({
  children,
  lead,
}: {
  children: ReactNode;
  lead: string;
}) {
  return (
    <main className="home-stage home-stage--dash" data-nadya-route="materials">
      <header className="home-bar home-bar--dash">
        <Link href="/" className="practice-back">
          ← Кабинет
        </Link>
        <LogoutButton />
      </header>
      <div className="dash materials-page">
        <header className="dash-greeting-block">
          <h1 className="greeting dash-greeting">Материалы</h1>
          <p className="materials-lead">{lead}</p>
        </header>
        {children}
      </div>
    </main>
  );
}

/**
 * Shared materials UI used by `/materials` and `/student/materials`.
 * Kept as one async server tree (no nested season cookies) so Turbopack /
 * Cache Components have a smaller module graph to register on Windows.
 */
export async function MaterialsPageView() {
  await connection();
  const user = await requireSessionUser();

  if (user.role === Role.TEACHER) {
    redirect("/admin");
  }

  if (user.role !== Role.STUDENT) {
    redirect("/login");
  }

  let materials: Awaited<ReturnType<typeof getStudentMaterials>> = [];
  let loadError = false;
  try {
    materials = await getStudentMaterials(user.id);
  } catch (error) {
    console.error("[materials] getStudentMaterials failed", error);
    loadError = true;
  }

  return (
    <MaterialsChrome lead="Теория и файлы только по вашим курсам — открывайте и скачивайте здесь.">
      {loadError ? (
        <p className="dash-empty" role="alert">
          Не удалось загрузить материалы. Обновите страницу или откройте{" "}
          <a href="/student/materials">/student/materials</a>.
        </p>
      ) : (
        <StudentMaterials materials={materials} />
      )}
    </MaterialsChrome>
  );
}

export function MaterialsPageFallback() {
  return (
    <MaterialsChrome lead="Загружаем список…">
      <p className="dash-empty" aria-hidden="true">
        …
      </p>
    </MaterialsChrome>
  );
}

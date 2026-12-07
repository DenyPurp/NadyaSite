import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Role } from "@prisma/client";
import { LogoutButton } from "@/components/logout-button";
import { StudentMaterials } from "@/components/student-materials";
import { getStudentMaterials } from "@/lib/materials";
import { requireSessionUser } from "@/lib/session-user";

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

  const materials = await getStudentMaterials(user.id);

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
          <p className="materials-lead">
            Теория и файлы только по вашим курсам — открывайте и скачивайте
            здесь.
          </p>
        </header>
        <StudentMaterials materials={materials} />
      </div>
    </main>
  );
}

export function MaterialsPageFallback() {
  return (
    <main
      className="home-stage home-stage--dash"
      data-nadya-route="materials"
      aria-hidden="true"
    >
      <header className="home-bar home-bar--dash">
        <Link href="/" className="practice-back">
          ← Кабинет
        </Link>
        <LogoutButton />
      </header>
      <div className="dash materials-page">
        <header className="dash-greeting-block">
          <h1 className="greeting dash-greeting">Материалы</h1>
          <p className="materials-lead">Загружаем список…</p>
        </header>
      </div>
    </main>
  );
}

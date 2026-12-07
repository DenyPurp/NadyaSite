import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { LogoutButton } from "@/components/logout-button";
import { SeasonSwitcher } from "@/components/season-switcher";
import { StudentMaterials } from "@/components/student-materials";
import { getStudentMaterials } from "@/lib/materials";
import {
  getCurrentSeason,
  getNaturalSeason,
  readSeasonOverride,
} from "@/lib/season";
import { requireSessionUser } from "@/lib/session-user";

async function MaterialsBody() {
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
    <div className="dash materials-page">
      <header className="dash-greeting-block">
        <h1 className="greeting dash-greeting">Материалы</h1>
        <p className="materials-lead">
          Теория и файлы только по вашим курсам — открывайте и скачивайте здесь.
        </p>
      </header>
      <StudentMaterials materials={materials} />
    </div>
  );
}

function MaterialsFallback() {
  return (
    <div className="dash materials-page" aria-hidden="true">
      <header className="dash-greeting-block">
        <h1 className="greeting dash-greeting">Материалы</h1>
        <p className="materials-lead">Загружаем список…</p>
      </header>
    </div>
  );
}

async function MaterialsControls() {
  const [season, naturalSeason, override] = await Promise.all([
    getCurrentSeason(),
    getNaturalSeason(),
    readSeasonOverride(),
  ]);
  const overridden = Boolean(override);

  return (
    <header className="home-bar home-bar--dash">
      <div className="practice-bar-left">
        <Link href="/" className="practice-back">
          ← Кабинет
        </Link>
        <SeasonSwitcher
          season={season}
          naturalSeason={naturalSeason}
          overridden={overridden}
        />
      </div>
      <LogoutButton />
    </header>
  );
}

export default function MaterialsPage() {
  return (
    <main className="home-stage home-stage--dash">
      <Suspense
        fallback={
          <header className="home-bar home-bar--dash">
            <Link href="/" className="practice-back">
              ← Кабинет
            </Link>
            <LogoutButton />
          </header>
        }
      >
        <MaterialsControls />
      </Suspense>
      <Suspense fallback={<MaterialsFallback />}>
        <MaterialsBody />
      </Suspense>
    </main>
  );
}

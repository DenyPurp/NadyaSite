import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { IrregularVerbsGame } from "@/components/irregular-verbs-game";
import { LogoutButton } from "@/components/logout-button";
import { SeasonSwitcher } from "@/components/season-switcher";
import {
  getCurrentSeason,
  getNaturalSeason,
  SEASON_COOKIE,
  isSeason,
} from "@/lib/season";

async function PracticeBody() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  if (session.user.role === Role.TEACHER) {
    redirect("/admin");
  }

  if (session.user.role !== Role.STUDENT) {
    redirect("/login");
  }

  return <IrregularVerbsGame />;
}

function PracticeFallback() {
  return (
    <section className="verbs-game" aria-hidden="true">
      <header className="verbs-game-head">
        <h1 className="verbs-game-title">Неправильные глаголы</h1>
        <p className="verbs-game-lead">Загружаем тренажёр…</p>
      </header>
    </section>
  );
}

async function PracticeControls() {
  const [season, naturalSeason] = await Promise.all([
    getCurrentSeason(),
    getNaturalSeason(),
  ]);
  const cookieStore = await cookies();
  const overridden = isSeason(cookieStore.get(SEASON_COOKIE)?.value);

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

export default function IrregularVerbsPracticePage() {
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
        <PracticeControls />
      </Suspense>
      <Suspense fallback={<PracticeFallback />}>
        <PracticeBody />
      </Suspense>
    </main>
  );
}

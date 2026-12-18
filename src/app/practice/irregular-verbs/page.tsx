import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { auth } from "@/auth";
import { IrregularVerbsGame } from "@/components/irregular-verbs-game";
import { SiteNav, SiteNavFallback } from "@/components/site-nav";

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

export default function IrregularVerbsPracticePage() {
  return (
    <main className="home-stage home-stage--dash">
      <Suspense fallback={<SiteNavFallback variant="student" />}>
        <SiteNav variant="student" />
      </Suspense>
      <Suspense fallback={<PracticeFallback />}>
        <PracticeBody />
      </Suspense>
    </main>
  );
}

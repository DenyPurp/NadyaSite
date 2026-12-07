import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { AssignmentReserve } from "@/components/assignment-reserve";
import { GoalsList } from "@/components/goals-list";
import { HomeworkList } from "@/components/homework-list";
import { LogoutButton } from "@/components/logout-button";
import { PracticePanel } from "@/components/practice-panel";
import { SeasonSwitcher } from "@/components/season-switcher";
import { StudentCalendar } from "@/components/student-calendar";
import { StudentCourses } from "@/components/student-courses";
import { WishWordRoll } from "@/components/wish-word-roll";
import { getStudentChest } from "@/lib/chest";
import {
  getStudentCourses,
  getStudentGoals,
  getStudentHomework,
} from "@/lib/dashboard";
import { getStudentLessons } from "@/lib/lessons";
import { moscowTodayKey } from "@/lib/moscow-time";
import {
  getCurrentSeason,
  getNaturalSeason,
  readSeasonOverride,
} from "@/lib/season";
import { requireSessionUser } from "@/lib/session-user";

/** Request-bound dashboard — skip instant-nav shell validation. */
export const instant = false;

async function StudentHome() {
  // Request-time only — avoid Partial Prerender treating the dash as static.
  await connection();
  const user = await requireSessionUser();
  const displayName = user.displayName || "друг";

  if (user.role === Role.TEACHER) {
    redirect("/admin");
  }
  if (user.role !== Role.STUDENT) {
    redirect("/login");
  }

  const todayKey = moscowTodayKey();
  const [lessons, homework, goals, courses, chest] = await Promise.all([
    getStudentLessons(user.id),
    getStudentHomework(user.id),
    getStudentGoals(user.id),
    getStudentCourses(user.id),
    getStudentChest(user.id, todayKey),
  ]);

  return (
    <div className="dash">
      <header className="dash-greeting-block">
        <h1 className="greeting dash-greeting">Здравствуй, {displayName}</h1>
      </header>

      <div className="dash-top">
        <div className="dash-top-cal">
          <StudentCalendar lessons={lessons} todayKey={todayKey} compact />
        </div>
        <div className="dash-top-side">
          <HomeworkList items={homework} />
        </div>
      </div>

      {/* Full-width under the homework column so tall dropzones cannot bury the
          materials list below the first viewport of «Мои курсы». */}
      <StudentCourses courses={courses} />

      <p className="dash-wish">
        Have a <WishWordRoll /> day!
      </p>

      <div className="dash-bottom">
        <GoalsList goals={goals} />
        <div className="dash-bottom-side">
          <PracticePanel />
          <AssignmentReserve chest={chest} />
        </div>
      </div>
    </div>
  );
}

function HomeFallback() {
  return (
    <div className="dash" aria-hidden="true">
      <header className="dash-greeting-block">
        <h1 className="greeting dash-greeting">Здравствуй…</h1>
      </header>
      <p className="dash-wish">Загружаем ваш кабинет.</p>
    </div>
  );
}

async function HomeControls() {
  const [season, naturalSeason, override] = await Promise.all([
    getCurrentSeason(),
    getNaturalSeason(),
    readSeasonOverride(),
  ]);
  const overridden = Boolean(override);

  return (
    <header className="home-bar home-bar--dash">
      <SeasonSwitcher
        season={season}
        naturalSeason={naturalSeason}
        overridden={overridden}
      />
      <LogoutButton />
    </header>
  );
}

export default function HomePage() {
  return (
    <main className="home-stage home-stage--dash">
      <Suspense
        fallback={
          <header className="home-bar home-bar--dash">
            <LogoutButton />
          </header>
        }
      >
        <HomeControls />
      </Suspense>
      <Suspense fallback={<HomeFallback />}>
        <StudentHome />
      </Suspense>
    </main>
  );
}

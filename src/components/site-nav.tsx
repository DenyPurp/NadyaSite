"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";

export type SiteNavVariant = "student" | "teacher";

type SiteNavProps = {
  variant: SiteNavVariant;
  /** Optional controls on the right (e.g. season switcher). */
  trailing?: ReactNode;
};

const STUDENT_LINKS = [
  { href: "/", label: "Кабинет", match: (path: string) => path === "/" },
  {
    href: "/materials",
    label: "Материалы",
    match: (path: string) =>
      path === "/materials" || path.startsWith("/student/materials"),
  },
  {
    href: "/practice/irregular-verbs",
    label: "Тренажёр",
    match: (path: string) => path.startsWith("/practice"),
  },
] as const;

export function SiteNav({ variant, trailing }: SiteNavProps) {
  const pathname = usePathname() ?? "/";

  return (
    <header className="site-nav">
      <div className="site-nav-start">
        {variant === "teacher" ? (
          <p className="site-nav-brand">Cozy English with Nadya</p>
        ) : (
          <Link href="/" className="site-nav-brand site-nav-brand--link">
            Cozy English with Nadya
          </Link>
        )}
        {variant === "student" ? (
          <nav className="site-nav-links" aria-label="Основное меню">
            {STUDENT_LINKS.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active ? "site-nav-link site-nav-link--active" : "site-nav-link"
                  }
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
      <div className="site-nav-end">
        {trailing}
        <LogoutButton />
      </div>
    </header>
  );
}

/** Lightweight placeholder while season / session chrome resolves. */
export function SiteNavFallback({
  variant = "student",
}: {
  variant?: SiteNavVariant;
}) {
  return (
    <header className="site-nav site-nav--fallback" aria-hidden="true">
      <div className="site-nav-start">
        <p className="site-nav-brand">Cozy English with Nadya</p>
        {variant === "student" ? (
          <nav className="site-nav-links" aria-label="Основное меню">
            <span className="site-nav-link site-nav-link--active">Кабинет</span>
            <span className="site-nav-link">Материалы</span>
            <span className="site-nav-link">Тренажёр</span>
          </nav>
        ) : null}
      </div>
      <div className="site-nav-end">
        <LogoutButton />
      </div>
    </header>
  );
}

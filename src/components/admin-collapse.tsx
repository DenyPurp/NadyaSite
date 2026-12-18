"use client";

import type { ReactNode } from "react";

type AdminCollapseProps = {
  summary: string;
  children: ReactNode;
  className?: string;
};

/** Collapsible create/side panel — closed until the teacher opens «Добавить». */
export function AdminCollapse({
  summary,
  children,
  className,
}: AdminCollapseProps) {
  return (
    <details
      className={["admin-collapse", className].filter(Boolean).join(" ")}
    >
      <summary className="admin-collapse-summary">{summary}</summary>
      <div className="admin-collapse-body">{children}</div>
    </details>
  );
}

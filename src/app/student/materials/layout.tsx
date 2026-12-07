import type { ReactNode } from "react";

/** Explicit segment layout so Turbopack always materializes the alias tree. */
export default function StudentMaterialsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}

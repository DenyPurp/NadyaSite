import type { ReactNode } from "react";

/** Explicit segment layout so Turbopack always materializes the /materials tree. */
export default function MaterialsLayout({ children }: { children: ReactNode }) {
  return children;
}

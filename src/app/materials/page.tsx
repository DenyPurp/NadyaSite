import { Suspense } from "react";
import {
  MaterialsPageFallback,
  MaterialsPageView,
} from "@/components/materials-page-view";

/**
 * Full materials list for enrolled students.
 * Opt out of instant-nav validation — this route is request-bound (session + DB)
 * and Windows Turbopack has been flaky registering the soft-nav shell.
 */
export const instant = false;

export default function MaterialsPage() {
  return (
    <Suspense fallback={<MaterialsPageFallback />}>
      <MaterialsPageView />
    </Suspense>
  );
}

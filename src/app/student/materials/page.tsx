import { Suspense } from "react";
import {
  MaterialsPageFallback,
  MaterialsPageView,
} from "@/components/materials-page-view";

/**
 * Alias route for `/materials`.
 * Same UI; second App Router entry so a stale Turbopack manifest that missed
 * `/materials` still has a working path after pull.
 */
export const instant = false;

export default function StudentMaterialsAliasPage() {
  return (
    <Suspense fallback={<MaterialsPageFallback />}>
      <MaterialsPageView />
    </Suspense>
  );
}

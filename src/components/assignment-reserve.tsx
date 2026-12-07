import { ChestPanel } from "@/components/chest-panel";
import type { StudentChestDTO } from "@/lib/chest";

type AssignmentReserveProps = {
  chest: StudentChestDTO;
};

/** Dashboard 10/20 chest block — locked until open day, then photo + done. */
export function AssignmentReserve({ chest }: AssignmentReserveProps) {
  return <ChestPanel chest={chest} />;
}

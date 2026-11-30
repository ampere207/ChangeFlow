import { Hammer } from "lucide-react";
import { EmptyState } from "./empty-state";
import { PageHeader } from "./page-header";

/** Placeholder for screens scheduled in later build phases (EXECUTION_PLAN §4). */
export function ComingSoon({ title, phase, what }: { title: string; phase: number; what: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon={Hammer} title={`${what} This screen is built in Phase ${phase}.`} />
    </>
  );
}

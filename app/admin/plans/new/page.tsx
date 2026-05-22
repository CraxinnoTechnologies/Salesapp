import { PlanForm } from "../plan-form";

export default function NewPlanPage(): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">New plan</h1>
      <PlanForm />
    </div>
  );
}

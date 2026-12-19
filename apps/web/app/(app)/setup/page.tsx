import { BrainCircuit, FlaskConical } from "lucide-react";
import Link from "next/link";
import { openSampleAction } from "@/app/actions";
import { ProjectForm } from "@/components/forms";
import { Stepper } from "@/components/ui";
import { aiStatus } from "@/lib/ai/engine";
import { requireUser } from "@/lib/auth";
import { projectsList } from "@/lib/server";

export default async function SetupPage() {
  const user = await requireUser();
  const [projects, ai] = await Promise.all([projectsList(), aiStatus(user.workspaceId)]);
  const first = projects.length === 0;
  return (
    <div className="mx-auto max-w-lg py-6">
      <Stepper step={first ? 2 : 1} total={first ? 3 : 2} />
      <h1 className="text-2xl font-semibold tracking-tight">
        {first ? "Set up your first project" : "New project"}
      </h1>
      <p className="mt-2 mb-8 text-[15px] leading-relaxed text-text-2">
        One project per product or website. Its tools, numbers and briefs stay separate.
      </p>
      {!ai.ready && (
        <Link
          href="/setup/ai"
          className="card mb-4 flex items-center gap-3 border-warn/40 p-4 hover:bg-muted"
        >
          <span className="icon-tile text-warn">
            <BrainCircuit size={16} />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">No AI connected</span>
            <span className="text-text-2">
              Without it the site scan, competitors and plan stay empty.
            </span>
          </span>
          <span className="btn btn-secondary">Connect AI</span>
        </Link>
      )}
      <div className="card p-6">
        <ProjectForm />
      </div>
      {!projects.some((p) => p.demo) && (
        <form action={openSampleAction} className="card mt-4 flex items-center gap-4 p-4">
          <span className="icon-tile">
            <FlaskConical size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">Just looking?</div>
            <div className="text-sm text-text-2">
              Open a sample project with 6 months of made-up numbers.
            </div>
          </div>
          <button type="submit" className="btn btn-secondary">
            Open sample
          </button>
        </form>
      )}
    </div>
  );
}

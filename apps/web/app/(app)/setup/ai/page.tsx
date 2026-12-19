import { BrainCircuit, LineChart, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { AiConnect } from "@/components/ai-connect";
import { Stepper } from "@/components/ui";
import { aiChoices } from "@/lib/ai/engine";
import { requireUser } from "@/lib/auth";
import { projectsList } from "@/lib/server";

const WHAT = [
  { icon: LineChart, text: "Explains what changed in your numbers" },
  { icon: Search, text: "Finds competitors and where you're listed" },
  { icon: Sparkles, text: "Writes your weekly growth plan" },
];

export default async function SetupAiPage() {
  const user = await requireUser();
  const [choices, projects] = await Promise.all([aiChoices(user.workspaceId), projectsList()]);
  const next = projects.length ? `/p/${projects[0]?.id}` : "/setup";
  return (
    <div className="mx-auto max-w-2xl py-6">
      <Stepper step={1} total={3} />
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <BrainCircuit size={22} />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Connect your AI</h1>
          <p className="mt-1 text-[15px] text-text-2">
            Use the AI you already have. You can switch any time in Settings.
          </p>
        </div>
      </div>
      <div className="mt-5 mb-6 grid gap-2 sm:grid-cols-3">
        {WHAT.map(({ icon: Icon, text }) => (
          <div
            key={text}
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-text-2"
          >
            <Icon size={14} className="shrink-0 text-brand" />
            {text}
          </div>
        ))}
      </div>
      <AiConnect choices={choices} next={next} />
      <div className="mt-6 text-center text-sm">
        <Link href={next} className="text-text-2 hover:text-text">
          {choices.status.ready ? "Keep the current AI and continue →" : "Skip for now →"}
        </Link>
      </div>
    </div>
  );
}

import type { FeatureDecl } from "@signalyst/plugins";
import { Lock } from "lucide-react";

/** A small locked note for a Settings section or a panel inside a page. */
export function LockedInline({ feature, text }: { feature: FeatureDecl; text?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border px-4 py-3 text-sm">
      <Lock size={15} className="shrink-0 text-text-2" />
      <span className="flex-1 text-text-2">
        {text ?? `${feature.name} is in Signalyst Enterprise.`}
      </span>
      {feature.learnMoreUrl && (
        <a
          href={feature.learnMoreUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary btn-sm"
        >
          Learn more
        </a>
      )}
    </div>
  );
}

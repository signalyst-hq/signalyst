import type { FeatureDecl } from "@signalyst/plugins";
import { Lock } from "lucide-react";

/** Shown where a feature lives when no installed plugin provides it. */
export function LockedFeature({ feature }: { feature: FeatureDecl }) {
  return (
    <section className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="icon-tile">
        <Lock size={16} />
      </span>
      <h2 className="text-lg font-semibold">{feature.name} is in Signalyst Enterprise</h2>
      <p className="max-w-md text-sm text-text-2">{feature.description}</p>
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
    </section>
  );
}

import { redirect } from "next/navigation";
import { Landing, type LandingMode } from "@/components/landing";
import { currentUser, landingEnabled, localBypassAllowed } from "@/lib/auth";
import { demoMode } from "@/lib/demo";
import { projectsList } from "@/lib/server";

const TITLE = "Signalyst — open-source analytics dashboard with AI (GA4, Search Console, Stripe)";
const DESCRIPTION =
  "Open-source, self-hosted analytics dashboard with an AI analyst, a free Google Analytics and Databox alternative. GA4, Search Console, Amplitude and Stripe in one place. Watch competitors around the clock, see what's working and breaking in your product, and hear what people say about you. A free alternative to Databox, Geckoboard and the competitor side of Semrush.";

export async function generateMetadata() {
  const title = TITLE;
  return {
    title,
    description: DESCRIPTION,
    keywords: [
      "open source analytics",
      "open source analytics dashboard",
      "Google Analytics alternative",
      "AI analytics dashboard",
      "self-hosted analytics",
      "AI analytics",
      "competitor monitoring",
      "competitive intelligence",
      "Databox open source",
      "Databox alternative",
      "Geckoboard alternative",
      "Semrush alternative",
      "KPI dashboard",
      "startup metrics",
    ],
    openGraph: { title, description: DESCRIPTION, type: "website", images: ["/demo/overview.png"] },
    twitter: {
      card: "summary_large_image",
      title,
      description: DESCRIPTION,
      images: ["/demo/overview.png"],
    },
  };
}

/** One landing page for every install; only its buttons change. */
export default async function LandingPage() {
  const user = await currentUser();
  if (demoMode()) return <Landing mode="demo" projectId={(await projectsList())[0]?.id ?? null} />;
  if (!landingEnabled()) redirect(user ? "/app" : "/login");
  const mode: LandingMode = user ? "signedIn" : localBypassAllowed() ? "local" : "public";
  return <Landing mode={mode} />;
}

import { LogOut } from "lucide-react";
import Link from "next/link";
import { disconnectGoogleAction } from "@/app/actions";
import { GooglePickForm } from "@/components/google-forms";
import { requireUser } from "@/lib/auth";
import {
  type Choice,
  googleClient,
  googleGrant,
  listGa4Properties,
  listGscSites,
} from "@/lib/google";

const STATUS: Record<string, string> = {
  expired: "The sign-in took too long or was opened twice. Try again.",
  failed: "Google didn't hand back a sign-in. Try again.",
  access_denied: "You cancelled on Google's screen.",
  noclient: "Set up Google sign-in in Settings first.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.6 17.7 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"
      />
      <path
        fill="#FBBC05"
        d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"
      />
    </svg>
  );
}

/** GA4 / Search Console: sign in with Google, then pick from a list. */
export async function GoogleConnect({
  source,
  project,
  status,
  fallback,
}: {
  source: "ga4" | "gsc";
  project: { id: string; url: string | null };
  status?: string;
  fallback: string;
}) {
  const user = await requireUser();
  const [client, grant] = await Promise.all([
    googleClient(user.workspaceId),
    googleGrant(user.workspaceId),
  ]);
  const what = source === "ga4" ? "Google Analytics property" : "Search Console site";
  const startHref = `/api/oauth/google/start?project=${project.id}&source=${source}`;
  const keyLink = (
    <Link href={fallback} className="text-sm text-text-2 hover:text-text">
      Use a service account key instead
    </Link>
  );
  const note = status && STATUS[status];

  if (!client)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-text-2">
          Connect with Google needs a one-time setup: a Google sign-in client for this Signalyst. It
          takes about two minutes and every Google source uses it.
        </p>
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          {keyLink}
          <Link href="/settings?tab=google" className="btn btn-primary">
            Set up Google sign-in
          </Link>
        </div>
      </div>
    );

  if (!grant)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-text-2">
          Sign in with the Google account that can see your {what}. Signalyst asks for read-only
          access and never changes anything.
        </p>
        {note && <p className="text-sm text-bad">{note}</p>}
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          {keyLink}
          <a href={startHref} className="btn btn-primary">
            <GoogleMark /> Connect with Google
          </a>
        </div>
      </div>
    );

  let choices: Choice[] = [];
  let error: string | null = null;
  try {
    choices = source === "ga4" ? await listGa4Properties(grant) : await listGscSites(grant);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const host = project.url ? new URL(project.url).hostname.replace(/^www\./, "") : "";
  const squash = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  const suggested =
    choices.find(
      (c) =>
        host &&
        (c.value.includes(host) ||
          (squash(c.label).length > 2 && squash(host).includes(squash(c.label)))),
    )?.value ?? (choices.length === 1 ? choices[0]?.value : undefined);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
        <span className="flex items-center gap-2 text-sm">
          <GoogleMark /> Signed in as <span className="font-medium">{grant.email ?? "Google"}</span>
        </span>
        <form action={disconnectGoogleAction}>
          <input type="hidden" name="back" value={`/p/${project.id}/connect/${source}`} />
          <button type="submit" className="btn btn-ghost btn-sm" title="Use another account">
            <LogOut size={13} /> Switch
          </button>
        </form>
      </div>
      {error ? (
        <p className="text-sm text-bad">
          Couldn't list your {what}s: {error}
        </p>
      ) : choices.length === 0 ? (
        <p className="text-sm text-text-2">
          This Google account can't see any {what}. Switch to the account that owns it.
        </p>
      ) : (
        <>
          <p className="text-sm text-text-2">
            Pick the {what} for {project.url ? host : "this project"}.
          </p>
          <GooglePickForm
            source={source}
            projectId={project.id}
            choices={choices}
            suggested={suggested}
          />
        </>
      )}
      <div className="border-t border-border pt-3">{keyLink}</div>
    </div>
  );
}

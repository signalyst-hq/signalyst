import { getInvite } from "@signalyst/db";
import Link from "next/link";
import { joinInviteAction } from "@/app/(auth)/actions";
import { InviteForm } from "@/components/auth-forms";
import { currentUser, tokenId } from "@/lib/auth";
import { db } from "@/lib/server";

export const metadata = { title: "Join workspace · Signalyst" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await getInvite(db(), tokenId(token));
  const usable = invite && !invite.acceptedAt && invite.expiresAt > new Date().toISOString();
  if (!usable)
    return (
      <div className="card p-6 text-center">
        <h1 className="mb-2 text-lg font-semibold">This invite can't be used</h1>
        <p className="mb-5 text-sm text-text-2">
          It has expired or was already accepted. Ask for a new link.
        </p>
        <Link href="/login" className="btn btn-secondary">
          Go to log in
        </Link>
      </div>
    );
  const me = await currentUser();
  const providers = (await import("@/lib/plugins"))
    .authProviders()
    .filter((p) => p.ready?.() ?? true);
  return (
    <>
      <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">
        Join {invite.workspaceName}
      </h1>
      <p className="mb-8 text-center text-sm text-text-2">
        You've been invited as {invite.role === "admin" ? "an admin" : "a member"}.
      </p>
      <div className="card p-6">
        {me && me.email === invite.email ? (
          // Already signed in as the invited person: one click.
          <form action={joinInviteAction}>
            <input type="hidden" name="token" value={token} />
            <button type="submit" className="btn btn-primary w-full justify-center">
              Join {invite.workspaceName}
            </button>
          </form>
        ) : (
          <>
            {me && (
              <p className="mb-4 text-sm text-text-2">
                You're signed in as {me.email}, but this invite is for {invite.email}. Log out
                first, or sign in below as {invite.email}.
              </p>
            )}
            {providers.map((p) => (
              <a
                key={p.id}
                href={p.startUrl}
                className="btn btn-secondary mb-3 w-full justify-center"
              >
                {p.name} as {invite.email}
              </a>
            ))}
            <InviteForm token={token} email={invite.email} />
          </>
        )}
      </div>
    </>
  );
}

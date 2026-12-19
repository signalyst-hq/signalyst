import { getInvite } from "@signalyst/db";
import Link from "next/link";
import { InviteForm } from "@/components/auth-forms";
import { tokenId } from "@/lib/auth";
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
  return (
    <>
      <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">
        Join {invite.workspaceName}
      </h1>
      <p className="mb-8 text-center text-sm text-text-2">
        You've been invited as {invite.role === "admin" ? "an admin" : "a member"}.
      </p>
      <div className="card p-6">
        <InviteForm token={token} email={invite.email} />
      </div>
    </>
  );
}

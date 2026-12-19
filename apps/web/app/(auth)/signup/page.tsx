import { countUsers } from "@signalyst/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/auth-forms";
import { SkipLogin } from "@/components/skip-login";
import { currentUser, signupOpen } from "@/lib/auth";
import { db } from "@/lib/server";

export const metadata = { title: "Create account · Signalyst" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/app");
  const first = (await countUsers(db())) === 0;
  if (!first && !signupOpen())
    return (
      <div className="card p-6 text-center">
        <h1 className="mb-2 text-lg font-semibold">Sign-up is invite only</h1>
        <p className="mb-5 text-sm text-text-2">
          Ask an admin of this Signalyst server to send you an invite link.
        </p>
        <Link href="/login" className="btn btn-secondary">
          Back to log in
        </Link>
      </div>
    );
  return (
    <>
      <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">
        {first ? "Set up Signalyst" : "Create your account"}
      </h1>
      <p className="mb-8 text-center text-sm text-text-2">
        {first
          ? "You're the first person here, so this account will own the workspace."
          : "Start seeing why your numbers move."}
      </p>
      <div className="card p-6">
        <SignupForm first={first} />
        <SkipLogin />
      </div>
      {!first && (
        <p className="mt-6 text-center text-sm text-text-2">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand hover:underline">
            Log in
          </Link>
        </p>
      )}
    </>
  );
}

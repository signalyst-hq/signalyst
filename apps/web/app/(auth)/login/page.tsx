import { countUsers } from "@signalyst/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { SkipLogin } from "@/components/skip-login";
import { currentUser, signupOpen } from "@/lib/auth";
import { db } from "@/lib/server";

export const metadata = { title: "Log in · Signalyst" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (await currentUser()) redirect("/app");
  if ((await countUsers(db())) === 0) redirect("/signup");
  const { next } = await searchParams;
  return (
    <>
      <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mb-8 text-center text-sm text-text-2">
        Log in to see how your startup is doing.
      </p>
      <div className="card p-6">
        <LoginForm next={next} />
        <SkipLogin />
      </div>
      {signupOpen() && (
        <p className="mt-6 text-center text-sm text-text-2">
          New here?{" "}
          <Link href="/signup" className="font-medium text-brand hover:underline">
            Create an account
          </Link>
        </p>
      )}
    </>
  );
}

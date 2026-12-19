import Link from "next/link";
import { ResetForm } from "@/components/auth-forms";

export const metadata = { title: "New password · Signalyst" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  if (!token)
    return (
      <div className="card p-6 text-center text-sm text-text-2">
        This link is missing its token.{" "}
        <Link href="/forgot-password" className="text-brand">
          Ask for a new one
        </Link>
        .
      </div>
    );
  return (
    <>
      <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">Set a new password</h1>
      <p className="mb-8 text-center text-sm text-text-2">You'll be logged in straight after.</p>
      <div className="card p-6">
        <ResetForm token={token} />
      </div>
    </>
  );
}

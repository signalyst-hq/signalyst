import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";

export const metadata = { title: "Reset password · Signalyst" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-center text-2xl font-semibold tracking-tight">
        Forgot your password?
      </h1>
      <p className="mb-8 text-center text-sm text-text-2">
        Enter your email and we'll send you a link to set a new one.
      </p>
      <div className="card p-6">
        <ForgotForm />
      </div>
      <p className="mt-6 text-center text-sm text-text-2">
        <Link href="/login" className="font-medium text-brand hover:underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}

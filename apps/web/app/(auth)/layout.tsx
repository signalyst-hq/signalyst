import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center px-5 py-10">
      <Link href="/" className="mb-10">
        <Logo />
      </Link>
      <div className="w-full max-w-[400px]">{children}</div>
      <p className="mt-auto pt-10 text-xs text-text-2">
        Open source · Your keys are encrypted and stay on your server
      </p>
    </div>
  );
}

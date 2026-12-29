import Link from "next/link";
import { Logo } from "@/components/logo";

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center px-5 py-8">
      <Link href="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-3xl">{children}</div>
      <p className="mt-auto pt-10 text-xs text-text-2">
        Made with Signalyst, the open-source AI growth analyst
      </p>
    </div>
  );
}

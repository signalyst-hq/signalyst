import { ArrowRight } from "lucide-react";
import { skipLoginAction } from "@/app/(auth)/actions";
import { localBypassAllowed } from "@/lib/auth";

/** "Skip sign-up" button, shown only when the server is local-only. */
export function SkipLogin() {
  if (!localBypassAllowed()) return null;
  return (
    <form action={skipLoginAction} className="mt-4">
      <div className="mb-4 flex items-center gap-3 text-xs text-text-2">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <button type="submit" className="btn btn-secondary h-10 w-full">
        Skip sign-up and open the app <ArrowRight size={15} />
      </button>
      <p className="mt-2 text-center text-xs text-text-2">
        Works only on this computer. Opens the sample project.
      </p>
    </form>
  );
}

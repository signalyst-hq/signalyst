"use client";

import { useEffect, useState } from "react";

/**
 * Read-only demo: stops every form submit in the browser and says why.
 * The server refuses writes too; this only keeps the page from erroring.
 */
export function DemoGuard() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = (e: Event) => {
      // Ask AI answers from canned text in the demo, so its form may submit.
      if ((e.target as HTMLElement | null)?.closest("[data-demo-allow]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setShown(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShown(false), 3500);
    };
    document.addEventListener("submit", stop, true);
    return () => {
      document.removeEventListener("submit", stop, true);
      clearTimeout(timer);
    };
  }, []);
  if (!shown) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 left-1/2 z-[100] -translate-x-1/2 rounded-full border border-border bg-surface px-4 py-2 text-sm shadow-lg"
    >
      Read-only demo: changes are turned off. Self-host Signalyst to use your own data.
    </div>
  );
}

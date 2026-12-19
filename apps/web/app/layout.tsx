import { themeCss } from "@signalyst/shared";
import type { Metadata } from "next";
import { appearance } from "@/lib/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "Signalyst",
  description: "Know why your numbers moved.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const look = await appearance();
  return (
    <html
      lang="en"
      data-style={look.style}
      data-accent={look.accent}
      data-scheme={look.scheme}
      suppressHydrationWarning
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: generated theme variables */}
        <style dangerouslySetInnerHTML={{ __html: themeCss() }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

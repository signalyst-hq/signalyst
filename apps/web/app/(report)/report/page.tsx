import { ReportForm } from "./form";

export const metadata = {
  title: "Free competitor report · Signalyst",
  description:
    "Paste your website and get a one-page competitor report: who you're up against, their pricing and recent launches, how AI assistants see you, and 3 things to do this month.",
};

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>;
}) {
  const { url } = await searchParams;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Free competitor report</h1>
        <p className="mt-2 text-[15px] text-text-2">
          Paste your website. Get your closest competitors, their pricing and recent launches, how
          AI assistants answer for your category, and three things to do this month. One page you
          can share.
        </p>
      </div>
      <ReportForm url={url} />
    </div>
  );
}

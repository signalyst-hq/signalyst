import { ImpactSample } from "@/components/sections/keep-watch";
import { SectionPage } from "@/components/sections/page";

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <SectionPage
      params={params}
      searchParams={searchParams}
      section="impact"
      Sample={ImpactSample}
    />
  );
}

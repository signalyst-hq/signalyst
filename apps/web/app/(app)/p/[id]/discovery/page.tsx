import { DiscoveryTabs } from "@/components/sections/discovery";
import { SectionRoute } from "@/components/sections/real";
import type { PageProps } from "@/lib/page";

export default function Page(props: PageProps) {
  return <SectionRoute props={props} section="discovery" Sample={DiscoveryTabs} />;
}

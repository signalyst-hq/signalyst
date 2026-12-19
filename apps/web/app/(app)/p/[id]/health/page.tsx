import { HealthSample } from "@/components/sections/keep-watch";
import { SectionRoute } from "@/components/sections/real";
import type { PageProps } from "@/lib/page";

export default function Page(props: PageProps) {
  return <SectionRoute props={props} section="health" Sample={HealthSample} />;
}

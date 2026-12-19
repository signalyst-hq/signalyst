import { ConversionSample } from "@/components/sections/grow";
import { SectionRoute } from "@/components/sections/real";
import type { PageProps } from "@/lib/page";

export default function Page(props: PageProps) {
  return <SectionRoute props={props} section="conversion" Sample={ConversionSample} />;
}

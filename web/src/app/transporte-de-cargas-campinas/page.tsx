import { SeoLanding } from "@/components/site/SeoLanding";
import { buildPageMetadata } from "@/lib/seo";
import { HUB_CAMPINAS } from "@/lib/seo-pages";

export const metadata = buildPageMetadata({ title: HUB_CAMPINAS.title, description: HUB_CAMPINAS.description, path: HUB_CAMPINAS.path });
export default function Page() { return <SeoLanding page={HUB_CAMPINAS} />; }

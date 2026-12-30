import { SeoLanding } from "@/components/site/SeoLanding";
import { buildPageMetadata } from "@/lib/seo";
import { FRETE_CAMPINAS } from "@/lib/seo-pages";

export const metadata = buildPageMetadata({ title: FRETE_CAMPINAS.title, description: FRETE_CAMPINAS.description, path: FRETE_CAMPINAS.path });
export default function Page() { return <SeoLanding page={FRETE_CAMPINAS} />; }

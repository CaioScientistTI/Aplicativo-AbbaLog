import { ServiceLanding } from "@/components/site/ServiceLanding";
import { buildPageMetadata } from "@/lib/seo";
import { SERVICES } from "@/lib/site-data";

const service = SERVICES["transporte-de-cargas"];

export const metadata = buildPageMetadata({
  title: service.seoTitle,
  description: service.seoDescription,
  path: `/servicos/${service.slug}`,
});

export default function TransporteDeCargasPage() {
  return <ServiceLanding service={service} />;
}

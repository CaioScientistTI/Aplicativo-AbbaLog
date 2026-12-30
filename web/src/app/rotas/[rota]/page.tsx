import { notFound } from "next/navigation";
import { SeoLanding } from "@/components/site/SeoLanding";
import { buildPageMetadata } from "@/lib/seo";
import { ROUTE_PAGES } from "@/lib/seo-pages";

export function generateStaticParams() { return ROUTE_PAGES.map((p) => ({ rota: p.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ rota: string }> }) {
  const { rota } = await params;
  const page = ROUTE_PAGES.find((p) => p.slug === rota);
  if (!page) return {};
  return buildPageMetadata({ title: page.title, description: page.description, path: page.path });
}
export default async function Page({ params }: { params: Promise<{ rota: string }> }) {
  const { rota } = await params;
  const page = ROUTE_PAGES.find((p) => p.slug === rota);
  if (!page) notFound();
  return <SeoLanding page={page} />;
}

import { notFound } from "next/navigation";
import { SeoLanding } from "@/components/site/SeoLanding";
import { buildPageMetadata } from "@/lib/seo";
import { GUIDE_PAGES } from "@/lib/seo-pages";

export function generateStaticParams() { return GUIDE_PAGES.map((p) => ({ guia: p.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ guia: string }> }) {
  const { guia } = await params;
  const page = GUIDE_PAGES.find((p) => p.slug === guia);
  if (!page) return {};
  return buildPageMetadata({ title: page.title, description: page.description, path: page.path });
}
export default async function Page({ params }: { params: Promise<{ guia: string }> }) {
  const { guia } = await params;
  const page = GUIDE_PAGES.find((p) => p.slug === guia);
  if (!page) notFound();
  return <SeoLanding page={page} />;
}

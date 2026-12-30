import type { MetadataRoute } from "next";
import { ALL_SEO_PAGES } from "@/lib/seo-pages";
import { CITY_AREAS, SERVICE_LIST, SITE_CONFIG } from "@/lib/site-data";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = SITE_CONFIG.getSiteUrl();

  const staticRoutes = [
    "",
    "/frota",
    "/sobre",
    "/contato",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: path === "" ? 1 : 0.7,
  }));

  const serviceRoutes = SERVICE_LIST.map((service) => ({
    url: `${baseUrl}/servicos/${service.slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.9,
  }));

  const cityRoutes = CITY_AREAS.map((city) => ({
    url: `${baseUrl}/areas/${city.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const seoRoutes = ALL_SEO_PAGES.map((page) => ({
    url: `${baseUrl}${page.path}`,
    changeFrequency: "weekly" as const,
    priority: page.path.startsWith("/guias/") ? 0.7 : 0.9,
  }));

  return [...staticRoutes, ...serviceRoutes, ...seoRoutes, ...cityRoutes];
}

import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/site-data";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = SITE_CONFIG.getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/app", "/app/", "/vitrine", "/rastreio/", "/rastreio"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

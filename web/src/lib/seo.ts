import type { Metadata } from "next";
import { SITE_CONFIG, type FaqItem } from "./site-data";

export function buildPageMetadata({
  title,
  description,
  path,
  noIndex = false,
}: {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
}): Metadata {
  const baseUrl = SITE_CONFIG.getSiteUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const canonicalUrl = `${baseUrl}${normalizedPath === "/" ? "" : normalizedPath}`;
  const ogImage = `${baseUrl}/frota/scania-sider.webp`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      url: canonicalUrl,
      siteName: SITE_CONFIG.brandName,
      title,
      description,
      images: [
        {
          url: ogImage,
          width: 1344,
          height: 756,
          alt: "Carreta Scania Sider real da frota Abba Log Transportes",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export function buildLocalBusinessSchema(type: "LocalBusiness" | "MovingCompany" = "LocalBusiness") {
  const baseUrl = SITE_CONFIG.getSiteUrl();
  const primaryDigits = SITE_CONFIG.getWhatsappPrimaryDigits();
  const telephone = primaryDigits ? `+${primaryDigits}` : SITE_CONFIG.officePhone;

  return {
    "@context": "https://schema.org",
    "@type": type,
    name: SITE_CONFIG.brandName,
    legalName: SITE_CONFIG.legalName,
    taxID: SITE_CONFIG.cnpj,
    url: baseUrl,
    image: `${baseUrl}/frota/scania-sider.webp`,
    logo: `${baseUrl}/brand/logo-abba-log.png`,
    telephone,
    email: SITE_CONFIG.emails[0],
    sameAs: ["https://www.instagram.com/abbalogtransportes/"],
    address: {
      "@type": "PostalAddress",
      streetAddress: `${SITE_CONFIG.streetAddress} - ${SITE_CONFIG.neighborhood}`,
      addressLocality: SITE_CONFIG.city,
      addressRegion: SITE_CONFIG.state,
      addressCountry: SITE_CONFIG.country,
    },
    areaServed: {
      "@type": "Country",
      name: "Brasil",
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
        opens: "00:00",
        closes: "23:59",
      },
    ],
  };
}

export function buildServiceSchema({
  name,
  description,
  path,
}: {
  name: string;
  description: string;
  path: string;
}) {
  const baseUrl = SITE_CONFIG.getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name,
    description,
    url: `${baseUrl}${path}`,
    areaServed: {
      "@type": "Country",
      name: "Brasil",
    },
    provider: {
      "@type": "LocalBusiness",
      name: SITE_CONFIG.brandName,
      url: baseUrl,
    },
  };
}

export function buildFaqSchema(faqs: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildBreadcrumbSchema(items: { name: string; path: string }[]) {
  const baseUrl = SITE_CONFIG.getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${baseUrl}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

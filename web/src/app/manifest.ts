import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Abba Log Transportes — App Operacional",
    short_name: "Abba Log",
    description:
      "Aplicativo operacional da Abba Log Transportes para motoristas, ajudantes, escritório e gestores (Android e iOS).",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B1F38",
    theme_color: "#06264D",
    lang: "pt-BR",
    categories: ["business", "productivity", "navigation"],
    icons: [
      {
        src: "/brand/icone-abba-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icone-abba-a2.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icone-abba-a2.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

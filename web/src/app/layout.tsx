import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import { StickyConversionBar } from "@/components/site/StickyConversionBar";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-abba-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});


export const viewport: Viewport = {
  themeColor: "#06264D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Abba Log Transportes | Transportadora em Campinas para Todo o Brasil",
  description:
    "Transporte de cargas, armazenagem/crossdocking e mudanças a partir do TIC Campinas/SP para todo o Brasil. Atendimento 24 horas.",
  applicationName: "Abba Log",
  appleWebApp: {
    capable: true,
    title: "Abba Log",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/brand/icone-abba-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icone-abba-a2.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={plusJakartaSans.variable}
    >
      <body>
        <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
        <AnalyticsProvider />
        <div id="conteudo" tabIndex={-1}>{children}</div>
        <StickyConversionBar />
      </body>
    </html>
  );
}

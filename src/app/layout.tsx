import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { Providers } from "@/app/providers";
import "./globals.css";
import "./aibuilders-theme.css";
import "./skill-map.css";

const manrope = localFont({
  src: "./fonts/Manrope-Variable.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  applicationName: "Academia Iquiti",
  title: {
    default: "Academia Iquiti — Aprende desarrollo web desde cero",
    template: "%s · Academia Iquiti",
  },
  description: "Una ruta gratuita, práctica y en español para aprender desarrollo web desde cero.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Iquiti",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={manrope.variable} data-scroll-behavior="smooth" lang="es-MX" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

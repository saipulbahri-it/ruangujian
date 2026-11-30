import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { BuildInformation } from "@/components/build-information";
import { PwaProvider } from "@/components/pwa/pwa-provider";

const outfit = localFont({
  src: "../../public/fonts/Outfit-Variable.ttf",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#174538",
};

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Ruang Ujian",
    statusBarStyle: "default",
  },
  icons: { apple: "/icons/apple-touch-icon.png" },
  title: {
    default: "Ruang Ujian Ibu Nadia Karlina | Kelas IV-A",
    template: "%s | Ruang Ujian",
  },
  description:
    "Ruang Ujian Ibu Nadia Karlina, S.Pd., Gr. untuk kelas IV-A SDN 53 Banda Aceh.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={outfit.variable}>
      <body>
        {children}
        <BuildInformation />
        <PwaProvider />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const outfit = localFont({
  src: "../../public/fonts/Outfit-Variable.ttf",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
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
      <body>{children}</body>
    </html>
  );
}

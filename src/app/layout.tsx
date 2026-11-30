import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Ruang Ujian — Ujian sekolah",
    template: "%s | Ruang Ujian",
  },
  description: "Platform ujian sekolah untuk peserta dan guru.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

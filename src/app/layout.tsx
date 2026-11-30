import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

import type { NextConfig } from "next";

const metadata = process.env.RUANG_UJIAN_BUILD_INFO;
if (!metadata)
  throw new Error(
    "Jalankan Next melalui npm run dev atau npm run build agar metadata build dan precache konsisten.",
  );

const config: NextConfig = {
  env: {
    NEXT_PUBLIC_BUILD_INFO: metadata,
  },
  output: "export",
  devIndicators: false,
  images: { unoptimized: true },
};
export default config;

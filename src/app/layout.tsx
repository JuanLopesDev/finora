import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { brand } from "@/lib/brand";
import "./globals.css";
export const metadata: Metadata = {
  title: "Finora • seu dinheiro com clareza",
  description:
    "Controle financeiro pessoal: contas, transações e planejamento.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Finora" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: brand.green,
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

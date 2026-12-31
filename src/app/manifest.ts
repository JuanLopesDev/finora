import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Finora — Finanças pessoais",
    short_name: "Finora",
    description: "Seu dinheiro com clareza",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f9f8",
    theme_color: brand.green,
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

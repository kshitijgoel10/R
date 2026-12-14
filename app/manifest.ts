import type { MetadataRoute } from "next";
import { appName } from "@/lib/env";

export default function manifest(): MetadataRoute.Manifest {
  const name = appName();
  return {
    name,
    short_name: name,
    description: "Tomorrow's dinner, agreed tonight.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF7F2",
    theme_color: "#FAF7F2",
    lang: "en-IN",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Veena Driving School — Changanassery",
    short_name: "Veena Driving",
    description:
      "Official digital training, scheduling, and vehicle tracking platform for Veena Driving School, Changanassery, Kerala, India.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F8FB",
    theme_color: "#102B50",
    icons: [
      {
        src: "/images/veena-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}

import type { MetadataRoute } from "next";

import { SITE } from "@/lib/config/site";

export const dynamic = "force-static";

const ROUTES = ["", "/explore", "/methods", "/settings", "/privacy", "/terms", "/support"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((route) => ({
    url: `${SITE.url}${route}`,
    changeFrequency: "monthly",
    priority: route === "" ? 1 : route === "/explore" ? 0.9 : 0.6,
  }));
}

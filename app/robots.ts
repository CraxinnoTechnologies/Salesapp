// Robots policy. Marketing surface is indexable; everything tenant-bound or
// private is disallowed. Crawlers ignoring this still hit the auth wall.

import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/features", "/help", "/help/", "/login", "/signup"],
        disallow: ["/api/", "/admin", "/admin/", "/app/", "/q/", "/i/", "/accept-invite/"],
      },
    ],
  };
}

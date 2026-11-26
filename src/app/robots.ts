import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/driver/dashboard/",
        "/driver/register",
        "/driver/awaiting-approval",
        "/passenger/dashboard/",
        "/passenger/create-bid",
        "/purchase-history",
        "/receipt/",
      ],
    },
    sitemap: "https://www.nomocars.com/sitemap.xml",
  };
}

import type { MetadataRoute } from "next";

const siteUrl = "https://www.nomocars.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteUrl, priority: 1 },
    { url: `${siteUrl}/about`, priority: 0.8 },
    { url: `${siteUrl}/faq`, priority: 0.8 },
    { url: `${siteUrl}/help`, priority: 0.6 },
    { url: `${siteUrl}/policy`, priority: 0.5 },
    { url: `${siteUrl}/vip`, priority: 0.6 },
    { url: `${siteUrl}/driver`, priority: 0.7 },
    { url: `${siteUrl}/passenger`, priority: 0.7 },
  ];
}

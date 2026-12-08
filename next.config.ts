import type { NextConfig } from "next";

const developmentScriptSource = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline'${developmentScriptSource}; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; font-src 'self'; connect-src 'self' https:; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests`,
          },
        ],
      },
    ];
  },
  async redirects() {
    const bonuses = "/admin/rewards/bonuses";
    const promotions = "/admin/rewards/promotions";
    const moved: [string, string][] = [
      ["cashback", `${bonuses}?tab=cashback`],
      ["cashback/activity", `${bonuses}?tab=activity`],
      ["referrals", `${bonuses}?tab=referrals`],
      ["referrals/activity", `${bonuses}?tab=activity`],
      ["app-download-reward", `${bonuses}?tab=app`],
      ["promotions", promotions],
      ["discount-events", promotions],
      ["discounts", promotions],
      ["funding-promotions", `${promotions}?tab=deposits`],
      ["funding-promotions/new", "/admin/rewards/funding-promotions/new"],
    ];

    return ["products", "rewards"]
      .flatMap((area) =>
        moved.map(([slug, destination]) => ({
          source: `/admin/${area}/${slug}`,
          destination,
          permanent: true,
        })),
      )
      .filter((redirect) => redirect.source !== redirect.destination.split("?")[0]);
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

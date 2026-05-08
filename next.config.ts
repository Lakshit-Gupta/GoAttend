import type { NextConfig } from "next";

// Phase 8b — PostHog reverse-proxy rewrites.
// PostHog calls go through our origin so client-side ad-blockers don't
// strip requests to *.posthog.com. The destination host is selected from
// NEXT_PUBLIC_POSTHOG_HOST: if it contains "eu" we route to the EU cluster,
// otherwise we default to US. (No runtime env access needed beyond build
// time — these rewrites are baked at `next build`.)
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "";
const isEU = posthogHost.includes("eu");
const ingestHost = isEU ? "https://eu.i.posthog.com" : "https://us.i.posthog.com";
const assetsHost = isEU ? "https://eu-assets.i.posthog.com" : "https://us-assets.i.posthog.com";

const nextConfig: NextConfig = {
  /* config options here */
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: `${assetsHost}/static/:path*` },
      { source: "/ingest/:path*", destination: `${ingestHost}/:path*` },
      { source: "/ingest/decide", destination: `${ingestHost}/decide` },
    ];
  },
  // PostHog uses trailing-slash-sensitive endpoints. Disable Next's
  // automatic trailing-slash redirect so /ingest/* is forwarded as-is.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;

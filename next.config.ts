import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false,
  // Server-only packages with native or binary parts must not be bundled.
  serverExternalPackages: ["playwright", "playwright-core", "@sparticuz/chromium", "unpdf", "mammoth", "nodemailer", "@napi-rs/canvas", "postgres"],
  // Files read at runtime that the bundler can't see: serverless Chromium, playwright-core's data files (browsers.json),
  // and the embedded resume fonts.
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/@sparticuz/chromium/bin/**", "./node_modules/playwright-core/**", "./node_modules/@fontsource/tinos/files/*-latin-*.woff2", "./node_modules/@fontsource/arimo/files/*-latin-*.woff2", "./node_modules/@fontsource/gelasio/files/*-latin-*.woff2"],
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

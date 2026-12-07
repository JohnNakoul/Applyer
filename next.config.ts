import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false,
  // Server-only packages with native or binary parts must not be bundled.
  serverExternalPackages: ["playwright", "playwright-core", "@sparticuz/chromium", "unpdf", "mammoth", "nodemailer", "@napi-rs/canvas", "postgres"],
  // Files read at runtime that the bundler can't see: serverless Chromium, playwright-core's data files (browsers.json),
  // and the embedded resume fonts. ONLY for the routes that draw PDFs/previews: Chromium is ~80 MB, and Vercel stores a
  // copy per route per deployment ("Function Storage", 10 GB on the free plan). Adding it to every route filled that up.
  outputFileTracingIncludes: Object.fromEntries(
    ["/api/resume", "/api/resume/build", "/api/resume/import", "/api/resume/preview", "/api/resume/templates/*", "/api/applications/*", "/api/extension/file"].map((route) => [
      route,
      ["./node_modules/@sparticuz/chromium/bin/**", "./node_modules/playwright-core/**", "./node_modules/@fontsource/tinos/files/*-latin-*.woff2", "./node_modules/@fontsource/arimo/files/*-latin-*.woff2", "./node_modules/@fontsource/gelasio/files/*-latin-*.woff2"],
    ]),
  ),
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

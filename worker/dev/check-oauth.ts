// Offline check: authorize URLs for each provider are well-formed when credentials are set.
process.env.GOOGLE_CLIENT_ID = "g-id"; process.env.GOOGLE_CLIENT_SECRET = "g-secret";
process.env.GITHUB_CLIENT_ID = "gh-id"; process.env.GITHUB_CLIENT_SECRET = "gh-secret";
process.env.DISCORD_CLIENT_ID = "d-id"; process.env.DISCORD_CLIENT_SECRET = "d-secret";
(async () => {
  const { authorizeUrl, enabledProviders } = await import("../../src/lib/oauth");
  const req = new Request("https://applyer.example.com/api/auth/oauth/google");
  console.log("enabled:", enabledProviders().map((p) => p.name).join(", "));
  for (const id of ["google", "github", "discord"] as const) {
    const u = new URL(authorizeUrl(req, id, "STATE"));
    console.log(id.padEnd(8), u.host, "redirect_uri=" + u.searchParams.get("redirect_uri"), "scope=" + u.searchParams.get("scope"));
  }
})();

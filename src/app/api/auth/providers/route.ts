import { dynamic, json } from "@/lib/api";
import { callbackUrl, enabledProviders, PROVIDERS, type ProviderId } from "@/lib/oauth";

/**
 * Which "Continue with …" buttons to show. Add ?setup to see the exact callback URL to paste into
 * Google / GitHub / Discord for this site.
 */
export async function GET(req: Request) {
  await dynamic();
  if (new URL(req.url).searchParams.has("setup")) {
    const ids = Object.keys(PROVIDERS) as ProviderId[];
    return json(
      Object.fromEntries(
        ids.map((id) => [id, { configured: enabledProviders().some((p) => p.id === id), callbackUrl: callbackUrl(req, id) }]),
      ),
    );
  }
  return json(enabledProviders());
}

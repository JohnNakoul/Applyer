import { dynamic, json } from "@/lib/api";
import { enabledProviders } from "@/lib/oauth";

/** Which "Continue with …" buttons to show. */
export async function GET() {
  await dynamic();
  return json(enabledProviders());
}

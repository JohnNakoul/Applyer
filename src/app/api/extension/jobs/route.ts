import { body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { run, uid } from "@/lib/db";
import { wakeWorker } from "@/lib/dispatch";
import { createApplications, matchNewJobs } from "@/lib/pipeline";
import { storeDiscovered, type DiscoveredJob } from "@/lib/sources/index";
import { getSettings } from "@/lib/store";

/** Jobs the extension found (LinkedIn search in your browser). They're matched and tailored like any other job. */
export const POST = withUser(async (req) => {
  const { jobs } = await body<{ jobs: { id: string; title: string; company: string; location: string }[] }>(req);
  const s = await getSettings();
  const found: DiscoveredJob[] = (jobs || [])
    .filter((j) => /^\d+$/.test(j.id) && j.title)
    .slice(0, 300)
    .map((j) => ({ id: `linkedin:${j.id}`, source: "linkedin", companyName: j.company || "Unknown", title: j.title, location: j.location || "", url: `https://www.linkedin.com/jobs/view/${j.id}/` }));
  const added = await storeDiscovered(found, s);
  await matchNewJobs(s);
  await createApplications(s);
  // Tailoring happens in the background worker.
  await run("INSERT INTO commands(user_id, type) VALUES(?, 'process_queue')", uid());
  await wakeWorker();
  return json({ added });
});

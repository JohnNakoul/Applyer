import { all } from "../../src/lib/db";
import { discoverJobs } from "../../src/lib/sources/index";
import { matchNewJobs } from "../../src/lib/pipeline";
import { getSettings } from "../../src/lib/store";

const s = getSettings();
s.search.sources.companyBoards = process.argv.includes("--boards");
(async () => { await discoverJobs(s);
matchNewJobs(s);
console.log(all("SELECT source, status, COUNT(*) n FROM jobs GROUP BY source, status"));
console.log(all("SELECT company_name, title, location, url FROM jobs WHERE status='matched' LIMIT 12"));
console.log(all("SELECT match_reason, COUNT(*) n FROM jobs WHERE status='ignored' GROUP BY match_reason ORDER BY n DESC LIMIT 8"));
})();

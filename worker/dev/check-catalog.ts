import { CATALOG, MAJORS } from "../../src/lib/catalog";
const names = new Set(CATALOG.map((c) => c.name));
let bad = 0;
for (const m of MAJORS) for (const t of m.tracks) for (const c of t.companies) if (!names.has(c)) { console.log(`${m.id}/${t.id}: unknown company "${c}"`); bad++; }
console.log(`${CATALOG.length} companies, ${MAJORS.length} majors, ${bad} unknown references`);

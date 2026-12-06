// Check that a PDF page can be rendered to PNG (used to show the AI an uploaded template).
import fs from "node:fs";
import { renderPageAsImage } from "unpdf";
(async () => {
  const buf = new Uint8Array(fs.readFileSync(process.argv[2]));
  const img = await renderPageAsImage(buf, 1, { canvasImport: () => import("@napi-rs/canvas"), scale: 1.5 });
  fs.writeFileSync(process.argv[3], Buffer.from(img));
  console.log("png bytes", img.byteLength);
})();

import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const vendor = new URL("../src/vendor/", import.meta.url);
const modules = new URL("../node_modules/", import.meta.url);
await mkdir(vendor, { recursive: true });

await build({
  stdin: { contents: "export { default as PostalMime } from 'postal-mime';", resolveDir: fileURLToPath(new URL("..", import.meta.url)) },
  bundle: true,
  format: "iife",
  globalName: "LettoreMime",
  minify: true,
  legalComments: "inline",
  outfile: fileURLToPath(new URL("postal-mime.js", vendor)),
});

for (const [source, target] of [
  ["pdfjs-dist/build/pdf.min.mjs", "pdf.min.mjs"],
  ["pdfjs-dist/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
  ["pdfjs-dist/LICENSE", "pdfjs-LICENSE.txt"],
  ["postal-mime/LICENSE.txt", "postal-mime-LICENSE.txt"],
  ["tesseract.js/dist/tesseract.min.js", "tesseract.min.js"],
  ["tesseract.js/dist/tesseract.min.js.LICENSE.txt", "tesseract.min.js.LICENSE.txt"],
  ["tesseract.js/dist/worker.min.js", "ocr-worker.min.js"],
  ["tesseract.js/dist/worker.min.js.LICENSE.txt", "ocr-worker.min.js.LICENSE.txt"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "ocr-core.wasm.js"],
  ["tesseract.js-core/LICENSE", "tesseract-core-LICENSE.txt"],
  ["@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz", "ita.traineddata.gz"],
]) await copyFile(new URL(source, modules), new URL(target, vendor));

import { mkdir, readFile, copyFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "extensions/gatree-capture");
const files = [
  "manifest.json",
  "background.js",
  "bridge.js",
  "extract.js",
  "popup.html",
  "popup.js",
  "popup.css",
];
const manifest = JSON.parse(
  await readFile(join(source, "manifest.json"), "utf8"),
);
if (
  manifest.permissions.join(",") !== "activeTab,scripting,storage" ||
  manifest.host_permissions
)
  throw Error("Unexpected extension permissions");
await mkdir(join(source, "icons"), { recursive: true });
for (const size of [16, 48, 128]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#191c13"/><path d="M36 56c0-16 11-26 26-26 16 0 27 11 27 26v29c0 17-10 26-28 26-10 0-19-3-25-9l8-12c4 4 10 6 17 6 9 0 13-4 13-11v-4c-4 5-10 8-17 8-13 0-21-12-21-25zm15 0v9c0 8 4 12 11 12s12-5 12-13v-8c0-8-4-13-12-13s-11 5-11 13z" fill="#f1d451"/><circle cx="102" cy="86" r="7" fill="#f1d451"/></svg>`;
  await sharp(Buffer.from(svg))
    .resize(size, size)
    .png()
    .toFile(join(source, `icons/${size}.png`));
}
const scratch = resolve(tmpdir(), `gatree-extension-package-${process.pid}`);
await mkdir(scratch, { recursive: true });
try {
  for (const file of [
    ...files,
    ...[16, 48, 128].map((size) => `icons/${size}.png`),
  ]) {
    await mkdir(join(scratch, "gatree-capture", file, ".."), {
      recursive: true,
    });
    await copyFile(join(source, file), join(scratch, "gatree-capture", file));
  }
  await mkdir(join(root, "public/downloads"), { recursive: true });
  const zip = join(root, "public/downloads/gatree-capture.zip");
  await rm(zip, { force: true });
  execFileSync("zip", ["-qr", zip, "gatree-capture"], { cwd: scratch });
  await writeFile(
    join(root, "public/downloads/gatree-capture-version.json"),
    JSON.stringify({ version: manifest.version }, null, 2) + "\n",
  );
  console.log(`Packaged Gatree Capture ${manifest.version}`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}

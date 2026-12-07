import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const roots = [".next/server/app", ".next/static"];
const extraFiles = ["src/data/career-public.json"];
const forbidden = [
  "/Users/",
  "/home/",
  "obsidian://",
  "vero-scans",
  "keypads.webp",
  "192.168.",
  "10.0.",
  "172.16.",
  ":3060",
];
const forbiddenPatterns = [
  { label: "US phone number", regex: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/ },
];

async function filesUnder(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(target));
    if (entry.isFile()) files.push(target);
  }
  return files;
}

// Server JavaScript and client-reference manifests contain compiler filesystem
// metadata and are never served. Scan every client asset plus prerendered HTML,
// RSC payloads and route bodies; do not mistake build metadata for public output.
const files = [
  ...(await Promise.all(roots.map(filesUnder))).flat().filter(file =>
    file.startsWith(".next/static/") || !/\.(?:js|map)$/.test(file)
  ),
  ...extraFiles,
];
const findings = [];

for (const file of files) {
  const details = await stat(file);
  if (details.size > 5_000_000) continue;
  const content = await readFile(file, "utf8");
  for (const token of forbidden) {
    if (content.includes(token)) findings.push(`${file}: contains ${token}`);
  }
  if (!file.startsWith(".next/static/")) {
    for (const { label, regex } of forbiddenPatterns) {
      if (regex.test(content)) findings.push(`${file}: matches ${label}`);
    }
  }
}

if (findings.length) {
  console.error(`[ERROR] public-output privacy gate failed:\n- ${findings.join("\n- ")}`);
  process.exit(1);
}

console.log(`[OK] scanned ${files.length} production files for ${forbidden.length} forbidden tokens`);

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const root = process.cwd();
const manifestPath = join(root, 'dist', '.vite', 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error('size:check: dist/.vite/manifest.json not found; run build first');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

// Build a map from output filename -> manifest entry
const byFile = new Map();
for (const [src, info] of Object.entries(manifest)) {
  byFile.set(info.file, { src, ...info });
}

const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
const entry = manifest[entryKey];

// Static closure following `imports` only (not dynamicImports)
const visited = new Set();
const closure = [];
function visit(key) {
  const info = manifest[key];
  if (!info || visited.has(info.file)) return;
  visited.add(info.file);
  closure.push(info.file);
  for (const imp of info.imports || []) {
    // imports are source keys in manifest
    const childKey = Object.keys(manifest).find((k) => manifest[k].file === imp || k === imp);
    if (childKey) visit(childKey);
    else {
      // imp may be a source key directly
      if (manifest[imp]) visit(imp);
    }
  }
}
visit(entryKey);

// Resolve closure file list to actual files; also include css? JS only.
const jsFiles = closure.filter((f) => f.endsWith('.js'));
let totalGzip = 0;
const rows = [];
for (const f of jsFiles) {
  const buf = readFileSync(join(root, 'dist', f));
  const gz = gzipSync(buf, { level: 9 }).length;
  totalGzip += gz;
  rows.push({ file: f, raw: buf.length, gzip: gz });
}

// Route dynamic chunks: files referenced by dynamicImports of entry
const routeChunks = new Set();
for (const di of entry.dynamicImports || []) {
  // resolve to file
  const info = manifest[di];
  if (info) routeChunks.add(info.file);
  else {
    // maybe di is a key
    const k = Object.keys(manifest).find((x) => manifest[x].file === di);
    if (k) routeChunks.add(manifest[k].file);
  }
}

// Fail if any route dynamic chunk is reachable from entry static graph
const reachableRouteChunks = jsFiles.filter((f) => routeChunks.has(f));
let failed = false;
if (reachableRouteChunks.length) {
  console.error('size:check: route dynamic chunks reachable from entry static graph:');
  for (const f of reachableRouteChunks) console.error('  ' + f);
  failed = true;
}

// Per-chunk gzip limit
for (const r of rows) {
  if (r.gzip > 250 * 1024) {
    console.error(`size:check: chunk exceeds 250 kB gzip: ${r.file} (${r.gzip} bytes)`);
    failed = true;
  }
}

// Total initial gzip limit
console.log('Chunk            raw        gzip');
for (const r of rows) {
  console.log(`${r.file.padEnd(40)} ${String(r.raw).padStart(8)} ${String(r.gzip).padStart(8)}`);
}
console.log(`TOTAL initial gzip: ${totalGzip} bytes (${(totalGzip / 1024).toFixed(2)} kB)`);
console.log(`limit: 300 kB gzip`);

if (totalGzip > 300 * 1024) {
  console.error(`size:check: initial JS ${totalGzip} bytes exceeds 300 kB gzip`);
  failed = true;
}

// Write bundle.json
const bundle = {
  totalInitialGzip: totalGzip,
  limit: 300 * 1024,
  chunks: rows,
  routeChunksReachable: reachableRouteChunks,
};
writeFileSync(
  join(root, 'artifacts', 'audit', 'bundle.json'),
  JSON.stringify(bundle, null, 2) + '\n',
);

if (failed) process.exit(1);
console.log('size:check: PASS');
process.exit(0);

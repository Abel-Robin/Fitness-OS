import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const baseline = JSON.parse(
  readFileSync(join(root, 'artifacts', 'audit', 'api-surface.json'), 'utf8'),
);

// regenerate current surface same way as gen-surface
function extract(src) {
  const names = new Set();
  const re =
    /export\s+(?:async\s+)?(?:function|const|let|class|type|interface|enum)\s+([A-Za-z0-9_]+)/g;
  let m;
  while ((m = re.exec(src))) names.add(m[1]);
  const re2 = /export\s*\{([^}]+)\}/g;
  while ((m = re2.exec(src))) {
    for (const part of m[1].split(',')) {
      const t = part.trim();
      if (!t) continue;
      const as = t.split(/\s+as\s+/);
      names.add(as[as.length - 1].trim());
    }
  }
  if (/export\s+default/.test(src)) names.add('default');
  return [...names].sort();
}

import { readdirSync } from 'node:fs';
function walk(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(ts|tsx)$/.test(e.name)) acc.push(p);
  }
  return acc;
}
const files = ['src/lib/store.ts', 'src/lib/auth.ts', 'src/lib/crypto.ts'];
for (const d of ['src/lib/data', 'src/lib/backend']) walk(d, files);

let failed = false;
for (const f of files) {
  const rel = f.replace(/\\/g, '/');
  const src = readFileSync(join(root, f), 'utf8');
  const cur = extract(src);
  const base = baseline[rel] || [];
  const missing = base.filter((n) => !cur.includes(n));
  if (missing.length) {
    console.error(`surface:check: ${rel} missing exports: ${missing.join(', ')}`);
    failed = true;
  }
}
// also ensure baseline files still exist
for (const rel of Object.keys(baseline)) {
  if (!existsSync(join(root, rel))) {
    console.error(`surface:check: baseline file removed: ${rel}`);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log('surface:check: PASS');
process.exit(0);

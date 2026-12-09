import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const files = [];
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
  }
}
const targets = ['src/lib/store.ts', 'src/lib/auth.ts', 'src/lib/crypto.ts'];
// data/* and backend/*
for (const d of ['src/lib/data', 'src/lib/backend']) walk(d);
for (const t of targets) files.unshift(t);

const surface = {};
for (const f of files) {
  const rel = relative(root, f).replace(/\\/g, '/');
  const src = readFileSync(f, 'utf8');
  const names = new Set();
  // export function name / export async function name / export const name / export class / export type / export interface / export default
  const re =
    /export\s+(?:async\s+)?(?:function|const|let|class|type|interface|enum)\s+([A-Za-z0-9_]+)/g;
  let m;
  while ((m = re.exec(src))) names.add(m[1]);
  // export { a, b as c }
  const re2 = /export\s*\{([^}]+)\}/g;
  while ((m = re2.exec(src))) {
    for (const part of m[1].split(',')) {
      const t = part.trim();
      if (!t) continue;
      const as = t.split(/\s+as\s+/);
      names.add(as[as.length - 1].trim());
    }
  }
  // export default
  if (/export\s+default/.test(src)) names.add('default');
  surface[rel] = [...names].sort();
}
mkdirSync('artifacts/audit', { recursive: true });
writeFileSync('artifacts/audit/api-surface.json', JSON.stringify(surface, null, 2) + '\n');
console.log('wrote', Object.keys(surface).length, 'files');

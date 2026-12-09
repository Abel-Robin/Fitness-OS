import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
let failed = false;

// 1. no .skip/.todo/.only/fixme/xit in test files
const testFiles = [];
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.test\.(ts|tsx)$/.test(e.name)) testFiles.push(p);
  }
}
if (existsSync(join(root, 'src'))) walk(join(root, 'src'));
if (existsSync(join(root, 'e2e'))) walk(join(root, 'e2e'));
const bad = ['.skip', '.todo', '.only', 'fixme', 'xit('];
for (const f of testFiles) {
  const src = readFileSync(f, 'utf8');
  for (const b of bad) {
    if (src.includes(b)) {
      console.error(`audit:tests: forbidden token "${b}" in ${f}`);
      failed = true;
    }
  }
}

// 2. no @ts-ignore / @ts-expect-error / eslint-disable added in src/lib (scan all)
function walkAll(dir, cb) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkAll(p, cb);
    else if (/\.(ts|tsx)$/.test(e.name)) cb(p);
  }
}
walkAll(join(root, 'src', 'lib'), (f) => {
  const src = readFileSync(f, 'utf8');
  for (const tok of ['@ts-ignore', '@ts-expect-error', 'eslint-disable']) {
    if (src.includes(tok)) {
      console.error(`audit:tests: forbidden "${tok}" in ${f}`);
      failed = true;
    }
  }
  // empty catch blocks
  if (/\bcatch\s*\([^)]*\)\s*\{\s*\}/.test(src)) {
    console.error(`audit:tests: empty catch block in ${f}`);
    failed = true;
  }
  // TODO/FIXME
  if (/\b(TODO|FIXME)\b/.test(src)) {
    console.error(`audit:tests: TODO/FIXME in ${f}`);
    failed = true;
  }
});

// 3. Math.random in crypto/auth
for (const f of ['src/lib/crypto.ts', 'src/lib/auth.ts']) {
  const src = readFileSync(join(root, f), 'utf8');
  if (src.includes('Math.random')) {
    console.error(`audit:tests: Math.random in ${f}`);
    failed = true;
  }
}

// 4. service-role key / dotenv committed
const secretPatterns = [/service_role/i, /SUPABASE_SERVICE_ROLE/];
function walkTracked(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
      if (e.name === 'functions' && p.includes('supabase')) continue;
      walkTracked(p);
    } else {
      if (/\.(env|env\.local|env\.production)$/.test(e.name)) {
        console.error(`audit:tests: committed env file ${p}`);
        failed = true;
      }
      if (/\.(ts|tsx|js|json|sql|md)$/.test(e.name)) {
        const src = readFileSync(p, 'utf8');
        for (const pat of secretPatterns) {
          if (pat.test(src)) {
            console.error(`audit:tests: possible service-role reference in ${p}`);
            failed = true;
          }
        }
      }
    }
  }
}
walkTracked(root);

if (failed) process.exit(1);
console.log('audit:tests: PASS');
process.exit(0);

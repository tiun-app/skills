#!/usr/bin/env node
//
// Grades one eval case against the app an agent produced.
//
//   node evals/check-case.mjs <case.json> <app-dir> [--skip-build] [--json <out.json>]
//
// Exit code 1 when any check fails. No dependencies.

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', '.nuxt', '.output', 'dist', 'build', '.agents', '.claude']);
// Source files, plus the env files a bundler actually loads (not .env.example, Rule 17).
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|astro)$|^\.env(\.(development|production))?(\.local)?$/;

export function sourceFiles(dir) {
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d)) {
      if (SKIP_DIRS.has(entry)) continue;
      const path = join(d, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (SOURCE.test(entry)) files.push(path);
    }
  };
  walk(dir);
  return files;
}

export function grade(spec, appDir, { skipBuild = false } = {}) {
  const files = sourceFiles(appDir).map((path) => ({ path, rel: relative(appDir, path), text: readFileSync(path, 'utf8') }));
  const anyMatch = (re) => files.find((f) => re.test(f.text));

  const run = {
    grep: (c) => {
      const hit = anyMatch(new RegExp(c.pattern));
      return hit ? { ok: true, detail: hit.rel } : { ok: false, detail: `no file matches /${c.pattern}/` };
    },
    'grep-all': (c) => {
      const missing = c.patterns.filter((p) => !anyMatch(new RegExp(p)));
      return missing.length ? { ok: false, detail: `missing: ${missing.join(', ')}` } : { ok: true };
    },
    'not-grep': (c) => {
      const hit = anyMatch(new RegExp(c.pattern));
      return hit ? { ok: false, detail: `found in ${hit.rel}` } : { ok: true };
    },
    'file-glob': (c) => {
      const hit = files.find((f) => new RegExp(c.pattern).test(f.rel));
      return hit ? { ok: true, detail: hit.rel } : { ok: false, detail: `no file matches /${c.pattern}/` };
    },
    'init-client-only': () => {
      const inits = files.filter((f) => /\btiun\.init\(/.test(f.text));
      if (inits.length === 0) return { ok: false, detail: 'tiun.init() not found' };
      // 'use client' alone doesn't count: Next.js still renders client components on the server.
      // The call must sit in a *.client.* file, or come after a mount hook in its file.
      const hookBeforeInit = (text) => {
        const hook = text.search(/\b(useEffect|onMounted|onMount)\(/);
        return hook !== -1 && hook < text.search(/\btiun\.init\(/);
      };
      const server = inits.filter((f) => !/\.client\./.test(f.rel) && !hookBeforeInit(f.text));
      return server.length ? { ok: false, detail: `may run on the server: ${server.map((f) => f.rel).join(', ')}` } : { ok: true };
    },
    build: () => {
      if (skipBuild) return { ok: true, skipped: true, detail: 'skipped' };
      const res = spawnSync('npm', ['run', 'build'], {
        cwd: appDir,
        env: { ...process.env, ...(spec.buildEnv ?? {}) },
        encoding: 'utf8',
        timeout: 10 * 60 * 1000,
      });
      if (res.status === 0) return { ok: true };
      const tail = `${res.stdout ?? ''}${res.stderr ?? ''}`.trim().split('\n').slice(-5).join(' | ');
      return { ok: false, detail: tail || `exit ${res.status}` };
    },
  };

  return spec.checks.map((c) => {
    const fn = run[c.type];
    const result = fn ? fn(c) : { ok: false, detail: `unknown check type '${c.type}'` };
    return { id: c.id, ...result };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [casePath, appDir, ...rest] = process.argv.slice(2);
  if (!casePath || !appDir) {
    console.error('usage: node evals/check-case.mjs <case.json> <app-dir> [--skip-build] [--json <out.json>]');
    process.exit(2);
  }
  const spec = JSON.parse(readFileSync(casePath, 'utf8'));
  const results = grade(spec, appDir, { skipBuild: rest.includes('--skip-build') });
  for (const r of results) console.log(`${r.skipped ? 'SKIP' : r.ok ? 'ok  ' : 'FAIL'}  ${r.id}${r.detail && !r.ok ? `: ${r.detail}` : ''}`);
  const passed = results.filter((r) => r.ok && !r.skipped).length;
  const total = results.filter((r) => !r.skipped).length;
  console.log(`${spec.id}: ${passed}/${total}`);

  const jsonAt = rest.indexOf('--json');
  if (jsonAt !== -1 && rest[jsonAt + 1]) {
    writeFileSync(rest[jsonAt + 1], JSON.stringify({ id: spec.id, framework: spec.framework, passed, total, results }, null, 2));
  }
  process.exit(passed === total ? 0 : 1);
}

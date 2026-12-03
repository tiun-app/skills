#!/usr/bin/env node
//
// Repository checks for the tiun skills. No dependencies: run with `node scripts/check.mjs`.
//
// Each check takes the repo root and returns a list of error strings, so the tests in
// check.test.mjs can run them against small fixture repos.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_SKILL_LINES = 500;
// SKILL.md is loaded whole whenever the skill triggers. Detail belongs in references/.
// Estimated as body bytes / 4 after collapsing whitespace.
export const MAX_SKILL_TOKENS = 6500;
export const MAX_DESCRIPTION_CHARS = 1024;
export const MCP_URL_PREFIX = 'https://mcp.tiun.business';

// Rules that must survive every docs sync. A missing pattern means a rule was dropped or
// reworded past recognition: check the diff before relaxing the pattern.
export const INVARIANTS = [
  { file: 'SKILL.md', id: 'no baseUrl in init', pattern: /Do not pass `baseUrl`/ },
  { file: 'SKILL.md', id: 'never window.tiun', pattern: /Never assign the SDK to `window\.tiun`/ },
  { file: 'SKILL.md', id: 'checkout for purchases', pattern: /buying a product or plan → `tiun\.checkout\(\{ productId \}\)`/ },
  { file: 'SKILL.md', id: 'init runs on the client', pattern: /`tiun\.init\(\{ snippetId, language \}\)` runs on the client/ },
  { file: 'SKILL.md', id: 'sandbox and live prefixes', pattern: /`p-live-\.\.\.` vs `p-test-\.\.\.`/ },
  { file: 'SKILL.md', id: 'no renewal for one-time', pattern: /Do not generate renewal, cancellation, or trial handling for a one-time product/ },
  { file: 'SKILL.md', id: 'hosted UI is a black box', pattern: /hosted UI is a black box/ },
  { file: 'SKILL.md', id: 'mode not inferred from inventory', pattern: /Do not infer integration mode from the account's product inventory/ },
  { file: 'SKILL.md', id: 'server verification endpoint', pattern: /POST \/live_api\/s2s\/v2\/users\/verification/ },
  { file: 'SKILL.md', id: 'stay upstream-faithful', pattern: /Stay upstream-faithful/ },
];

// ---------------------------------------------------------------------------------------------

const read = (path) => readFileSync(path, 'utf8');
const isDir = (path) => existsSync(path) && statSync(path).isDirectory();

export function listSkills(root) {
  const dir = join(root, 'skills');
  if (!isDir(dir)) return [];
  return readdirSync(dir).filter((name) => isDir(join(dir, name)));
}

export function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { data: null, body: text };
  const data = {};
  let parent = null;
  for (const line of match[1].split('\n')) {
    const nested = line.match(/^\s+([\w-]+):\s*(.*)$/);
    const top = line.match(/^([\w-]+):\s*(.*)$/);
    if (top) {
      parent = top[1];
      data[parent] = top[2] === '' ? {} : top[2].replace(/^["']|["']$/g, '');
    } else if (nested && parent && typeof data[parent] === 'object') {
      data[parent][nested[1]] = nested[2].replace(/^["']|["']$/g, '');
    }
  }
  return { data, body: text.slice(match[0].length) };
}

export const estimateTokens = (text) => Math.round(text.replace(/\s+/g, ' ').trim().length / 4);

// GitHub's heading anchors: lowercase, drop punctuation, spaces to hyphens, -1/-2 for repeats.
export function headingSlugs(markdown) {
  const slugs = new Set();
  const seen = new Map();
  for (const line of stripFencedBlocks(markdown).split('\n')) {
    const match = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
    if (!match) continue;
    const base = match[1]
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.add(count === 0 ? base : `${base}-${count}`);
  }
  return slugs;
}

const stripFencedBlocks = (markdown) => markdown.replace(/^```[\s\S]*?^```/gm, '');
// Also blanks inline code, so example links like `[x](y)` aren't checked.
const stripCodeFences = (markdown) => stripFencedBlocks(markdown).replace(/`[^`\n]*`/g, '``');

// Markdown links and HTML src/href attributes that point inside the repo.
export function localLinks(markdown) {
  const text = stripCodeFences(markdown);
  const targets = [];
  for (const m of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) targets.push(m[1]);
  for (const m of text.matchAll(/\s(?:src|href)="([^"]+)"/g)) targets.push(m[1]);
  return targets.filter((t) => !/^(?:[a-z]+:|\/\/)/i.test(t));
}

function markdownFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      if (['.git', 'node_modules', 'dist'].includes(entry)) continue;
      const path = join(dir, entry);
      if (isDir(path)) walk(path);
      else if (entry.endsWith('.md')) files.push(path);
    }
  };
  walk(root);
  return files;
}

// Links in a skill's routing table: | task | [references/x.md](references/x.md) |
function routingTableTargets(markdown, heading) {
  const start = markdown.indexOf(heading);
  if (start === -1) return null;
  const rest = markdown.slice(start + heading.length);
  const end = rest.search(/\n## /);
  const section = end === -1 ? rest : rest.slice(0, end);
  const targets = new Set();
  for (const line of section.split('\n')) {
    if (!line.startsWith('|')) continue;
    for (const m of line.matchAll(/\]\(([^)#\s]+)/g)) targets.add(m[1].split('/').pop());
  }
  return targets;
}

// ---------------------------------------------------------------------------------------------

export function checkSkills(root) {
  const errors = [];
  const skills = listSkills(root);
  if (skills.length === 0) errors.push('skills/: no skills found');

  for (const name of skills) {
    const path = join(root, 'skills', name, 'SKILL.md');
    if (!existsSync(path)) {
      errors.push(`skills/${name}: no SKILL.md`);
      continue;
    }
    const text = read(path);
    const { data, body } = parseFrontmatter(text);
    const where = `skills/${name}/SKILL.md`;

    if (!data) {
      errors.push(`${where}: no frontmatter`);
      continue;
    }
    if (data.name !== name) errors.push(`${where}: name is '${data.name}', folder is '${name}'`);
    if (!data.description) errors.push(`${where}: no description`);
    else if (data.description.length > MAX_DESCRIPTION_CHARS) {
      errors.push(`${where}: description is ${data.description.length} chars (max ${MAX_DESCRIPTION_CHARS})`);
    }
    if (!/^\d+\.\d+\.\d+$/.test(data.metadata?.version ?? '')) {
      errors.push(`${where}: metadata.version must be a semver like 1.0.0`);
    }

    const lines = text.split('\n').length;
    if (lines > MAX_SKILL_LINES) errors.push(`${where}: ${lines} lines (max ${MAX_SKILL_LINES})`);
    const tokens = estimateTokens(body);
    if (tokens > MAX_SKILL_TOKENS) {
      errors.push(`${where}: about ${tokens} tokens (max ${MAX_SKILL_TOKENS}). Move detail into references/`);
    }

    // Every reference file is reachable from the routing table, and vice versa.
    const refsDir = join(root, 'skills', name, 'references');
    const routed = routingTableTargets(text, '## When to do what');
    if (routed === null) errors.push(`${where}: no "## When to do what" routing table`);
    else if (isDir(refsDir)) {
      for (const file of readdirSync(refsDir).filter((f) => f.endsWith('.md'))) {
        if (!routed.has(file)) errors.push(`${where}: references/${file} is missing from the routing table`);
      }
    }
  }
  return errors;
}

export function checkLinks(root) {
  const errors = [];
  for (const file of markdownFiles(root)) {
    const text = read(file);
    const rel = relative(root, file);
    for (const target of localLinks(text)) {
      const [pathPart, anchor] = target.split('#');
      const dest = pathPart ? resolve(dirname(file), decodeURI(pathPart.split('?')[0])) : file;
      // Paths that leave the repo (like ../../issues/new) are GitHub-relative URLs, not files.
      if (relative(root, dest).startsWith('..')) continue;
      if (pathPart && !existsSync(dest)) {
        errors.push(`${rel}: broken link '${target}'`);
        continue;
      }
      if (anchor && dest.endsWith('.md') && !headingSlugs(read(dest)).has(anchor)) {
        errors.push(`${rel}: link '${target}' points at a heading that doesn't exist`);
      }
    }
  }
  return errors;
}

export function checkManifests(root) {
  const errors = [];
  const load = (rel) => {
    const path = join(root, rel);
    if (!existsSync(path)) {
      errors.push(`${rel}: missing`);
      return null;
    }
    try {
      return JSON.parse(read(path));
    } catch (e) {
      errors.push(`${rel}: invalid JSON (${e.message})`);
      return null;
    }
  };

  const claude = load('.claude-plugin/plugin.json');
  const cursor = load('.cursor-plugin/plugin.json');
  const market = load('.claude-plugin/marketplace.json');
  const mcp = load('.mcp.json');
  const entry = market?.plugins?.find((p) => p.name === claude?.name);

  if (claude && cursor) {
    for (const field of ['name', 'description', 'license', 'homepage', 'repository']) {
      if (claude[field] !== cursor[field]) errors.push(`plugin manifests disagree on '${field}'`);
    }
  }
  const sameKeywords = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  if (claude && cursor && !sameKeywords(claude.keywords, cursor.keywords)) {
    errors.push(`plugin manifests disagree on 'keywords'`);
  }
  if (claude && market) {
    if (!entry) errors.push(`.claude-plugin/marketplace.json: no plugin named '${claude.name}'`);
    else if (!sameKeywords(claude.keywords, entry.keywords)) {
      errors.push(`.claude-plugin/marketplace.json: keywords differ from plugin.json`);
    }
  }

  if (cursor) {
    for (const field of ['skills', 'commands']) {
      if (cursor[field] && !isDir(join(root, cursor[field]))) {
        errors.push(`.cursor-plugin/plugin.json: '${field}' points at missing ${cursor[field]}`);
      }
    }
    if (cursor.mcpServers && !existsSync(join(root, cursor.mcpServers))) {
      errors.push(`.cursor-plugin/plugin.json: 'mcpServers' points at missing ${cursor.mcpServers}`);
    }
  }

  const url = mcp?.mcpServers?.tiun?.url;
  if (mcp && !url?.startsWith(MCP_URL_PREFIX)) errors.push(`.mcp.json: tiun server must point at ${MCP_URL_PREFIX}`);

  const commandsDir = join(root, 'commands');
  if (isDir(commandsDir)) {
    for (const file of readdirSync(commandsDir).filter((f) => f.endsWith('.md'))) {
      if (!parseFrontmatter(read(join(commandsDir, file))).data?.description) {
        errors.push(`commands/${file}: no description in frontmatter`);
      }
    }
  }
  return errors;
}

export function checkInvariants(root) {
  const errors = [];
  for (const name of listSkills(root)) {
    for (const { file, id, pattern } of INVARIANTS) {
      const path = join(root, 'skills', name, file);
      if (!existsSync(path)) {
        errors.push(`skills/${name}/${file}: missing (needed for rule '${id}')`);
      } else if (!pattern.test(read(path))) {
        errors.push(`skills/${name}/${file}: rule '${id}' is missing`);
      }
    }
  }
  return errors;
}

// The README's coverage table must list the same reference files as the skill's routing table.
export function checkReadmeCoverage(root) {
  const errors = [];
  const readmePath = join(root, 'README.md');
  if (!existsSync(readmePath)) return ['README.md: missing'];
  const readme = routingTableTargets(read(readmePath), '## What the skill covers');
  if (readme === null) return ['README.md: no "## What the skill covers" table'];

  const routed = new Set();
  for (const name of listSkills(root)) {
    const path = join(root, 'skills', name, 'SKILL.md');
    if (existsSync(path)) for (const t of routingTableTargets(read(path), '## When to do what') ?? []) routed.add(t);
  }
  for (const t of routed) if (!readme.has(t)) errors.push(`README.md: coverage table is missing ${t}`);
  for (const t of readme) if (!routed.has(t)) errors.push(`README.md: coverage table lists ${t}, which the skill doesn't route to`);
  return errors;
}

export const CHECKS = {
  skills: checkSkills,
  links: checkLinks,
  manifests: checkManifests,
  invariants: checkInvariants,
  readme: checkReadmeCoverage,
};

export function runAll(root) {
  return Object.entries(CHECKS).map(([name, check]) => ({ name, errors: check(root) }));
}

// ---------------------------------------------------------------------------------------------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  let failed = 0;
  for (const { name, errors } of runAll(root)) {
    if (errors.length === 0) {
      console.log(`ok    ${name}`);
      continue;
    }
    failed += errors.length;
    console.log(`FAIL  ${name}`);
    for (const e of errors) console.log(`      ${e}`);
  }
  if (failed > 0) {
    console.log(`\n${failed} problem(s)`);
    process.exit(1);
  }
}

// Tests for check.mjs. Run with `node --test scripts/`.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  checkInvariants,
  checkLinks,
  checkManifests,
  checkReadmeCoverage,
  checkSkills,
  headingSlugs,
  INVARIANTS,
  localLinks,
  MAX_SKILL_LINES,
  parseFrontmatter,
  runAll,
} from './check.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// A minimal repo that passes every check. Tests break one thing at a time.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'tiun-skills-check-'));
  const write = (rel, content) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  };
  const invariantText = (file) =>
    INVARIANTS.filter((i) => i.file === file)
      .map((i) => i.pattern.source.replace(/\\/g, ''))
      .join('\n\n');

  write(
    'skills/demo/SKILL.md',
    `---\nname: demo\ndescription: Use when testing.\nmetadata:\n  version: 1.0.0\n---\n\n# Demo\n\n## When to do what\n\n| Task | Route to |\n|---|---|\n| Discovery | [references/discovery.md](references/discovery.md) |\n| MCP | [references/mcp.md](references/mcp.md) |\n\n## Rules\n\n${invariantText('SKILL.md')}\n`,
  );
  write('skills/demo/references/discovery.md', `# Discovery\n\n## Platform\n\n${invariantText('references/discovery.md')}\n`);
  write('skills/demo/references/mcp.md', `# MCP\n\n${invariantText('references/mcp.md')}\n\nSee [discovery](discovery.md#platform).\n`);
  write(
    'README.md',
    `# Demo\n\n## What the skill covers\n\n| Topic | Reference |\n|---|---|\n| Discovery | [discovery.md](skills/demo/references/discovery.md) |\n| MCP | [mcp.md](skills/demo/references/mcp.md) |\n`,
  );
  write('commands/doctor.md', `---\ndescription: Run the doctor\n---\n\nRun it.\n`);
  const manifest = { name: 'demo', description: 'Demo plugin', license: 'MIT', homepage: 'https://tiun.io', repository: 'https://github.com/tiun-app/skills', keywords: ['tiun'] };
  write('.claude-plugin/plugin.json', JSON.stringify(manifest));
  write('.cursor-plugin/plugin.json', JSON.stringify({ ...manifest, skills: './skills/', commands: './commands/', mcpServers: './.mcp.json' }));
  write('.claude-plugin/marketplace.json', JSON.stringify({ name: 'demo', plugins: [{ name: 'demo', source: './', keywords: ['tiun'] }] }));
  write('.mcp.json', JSON.stringify({ mcpServers: { tiun: { type: 'http', url: 'https://mcp.tiun.business' } } }));
  return { root, write, read: (rel) => readFileSync(join(root, rel), 'utf8') };
}

let fx;
beforeEach(() => {
  fx = fixture();
});
afterEach(() => rmSync(fx.root, { recursive: true, force: true }));

describe('fixture', () => {
  test('passes every check', () => {
    for (const { name, errors } of runAll(fx.root)) assert.deepEqual(errors, [], name);
  });
});

describe('the real repo', () => {
  test('passes every check', () => {
    for (const { name, errors } of runAll(REPO)) assert.deepEqual(errors, [], name);
  });
});

describe('checkSkills', () => {
  test('flags a name that does not match the folder', () => {
    fx.write('skills/demo/SKILL.md', fx.read('skills/demo/SKILL.md').replace('name: demo', 'name: other'));
    assert.match(checkSkills(fx.root).join('\n'), /name is 'other', folder is 'demo'/);
  });

  test('flags a missing version', () => {
    fx.write('skills/demo/SKILL.md', fx.read('skills/demo/SKILL.md').replace(/metadata:\n {2}version: 1.0.0\n/, ''));
    assert.match(checkSkills(fx.root).join('\n'), /metadata.version/);
  });

  test('flags a SKILL.md over the line limit', () => {
    fx.write('skills/demo/SKILL.md', fx.read('skills/demo/SKILL.md') + '\n'.repeat(MAX_SKILL_LINES));
    assert.match(checkSkills(fx.root).join('\n'), /lines \(max/);
  });

  test('flags a SKILL.md over the token budget', () => {
    fx.write('skills/demo/SKILL.md', fx.read('skills/demo/SKILL.md') + 'word '.repeat(6000));
    assert.match(checkSkills(fx.root).join('\n'), /tokens \(max/);
  });

  test('flags a reference file the routing table does not mention', () => {
    fx.write('skills/demo/references/orphan.md', '# Orphan\n');
    assert.match(checkSkills(fx.root).join('\n'), /orphan.md is missing from the routing table/);
  });
});

describe('checkLinks', () => {
  test('flags a broken relative link', () => {
    fx.write('skills/demo/references/mcp.md', fx.read('skills/demo/references/mcp.md') + '\n[gone](nope.md)\n');
    assert.match(checkLinks(fx.root).join('\n'), /broken link 'nope.md'/);
  });

  test('flags a link to a missing heading', () => {
    fx.write('skills/demo/references/mcp.md', fx.read('skills/demo/references/mcp.md') + '\n[x](discovery.md#no-such-heading)\n');
    assert.match(checkLinks(fx.root).join('\n'), /heading that doesn't exist/);
  });

  test('ignores links inside code', () => {
    fx.write('skills/demo/references/mcp.md', fx.read('skills/demo/references/mcp.md') + '\n```\n[x](nope.md)\n```\n\n`[y](nope.md)`\n');
    assert.deepEqual(checkLinks(fx.root), []);
  });

  test('flags a missing image in an HTML tag', () => {
    fx.write('README.md', fx.read('README.md') + '\n<img src="assets/missing.png">\n');
    assert.match(checkLinks(fx.root).join('\n'), /broken link 'assets\/missing.png'/);
  });
});

describe('checkManifests', () => {
  test('flags plugin manifests that disagree', () => {
    const cursor = JSON.parse(fx.read('.cursor-plugin/plugin.json'));
    fx.write('.cursor-plugin/plugin.json', JSON.stringify({ ...cursor, description: 'Something else' }));
    assert.match(checkManifests(fx.root).join('\n'), /disagree on 'description'/);
  });

  test('flags keywords that drift in the marketplace', () => {
    fx.write('.claude-plugin/marketplace.json', JSON.stringify({ plugins: [{ name: 'demo', keywords: ['other'] }] }));
    assert.match(checkManifests(fx.root).join('\n'), /keywords differ/);
  });

  test('flags a wrong MCP URL', () => {
    fx.write('.mcp.json', JSON.stringify({ mcpServers: { tiun: { url: 'https://example.com' } } }));
    assert.match(checkManifests(fx.root).join('\n'), /must point at/);
  });

  test('flags a command without a description', () => {
    fx.write('commands/bad.md', 'No frontmatter.\n');
    assert.match(checkManifests(fx.root).join('\n'), /commands\/bad.md: no description/);
  });
});

describe('checkInvariants', () => {
  test('flags a dropped rule', () => {
    fx.write('skills/demo/SKILL.md', fx.read('skills/demo/SKILL.md').replace('Never assign the SDK to `window.tiun`', 'Use window.tiun freely'));
    assert.match(checkInvariants(fx.root).join('\n'), /rule 'never window.tiun' is missing/);
  });
});

describe('checkReadmeCoverage', () => {
  test('flags a reference the README does not list', () => {
    fx.write('README.md', fx.read('README.md').replace(/\| MCP .*\n/, ''));
    assert.match(checkReadmeCoverage(fx.root).join('\n'), /missing mcp.md/);
  });

  test('flags a README row the skill does not route to', () => {
    fx.write('README.md', fx.read('README.md') + '| Extra | [extra.md](skills/demo/references/extra.md) |\n');
    assert.match(checkReadmeCoverage(fx.root).join('\n'), /lists extra.md/);
  });
});

describe('helpers', () => {
  test('headingSlugs follows GitHub', () => {
    const slugs = headingSlugs('## Where to put `snippetId` per host\n## `userChangeEvent` — what changed\n## Same\n## Same\n');
    assert.ok(slugs.has('where-to-put-snippetid-per-host'));
    assert.ok(slugs.has('userchangeevent--what-changed'));
    assert.ok(slugs.has('same') && slugs.has('same-1'));
  });

  test('localLinks skips external links', () => {
    assert.deepEqual(localLinks('[a](https://x.io) [b](b.md) [c](mailto:x@y.z) <img src="i.png">'), ['b.md', 'i.png']);
  });

  test('parseFrontmatter reads nested metadata', () => {
    const { data } = parseFrontmatter('---\nname: x\nmetadata:\n  version: 1.2.3\n---\nbody');
    assert.equal(data.metadata.version, '1.2.3');
  });
});

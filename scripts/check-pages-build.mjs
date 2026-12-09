import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileStory } from '../LMC3206/scripts/story.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.resolve(root, process.argv[2] || 'dist');

// Check case even on Windows: GitHub Pages serves case-sensitive paths.
async function requireFile(relative) {
  const parts = relative.split('/');
  assert.ok(parts.every(part => part && part !== '..'), `Invalid build path: ${relative}`);
  let directory = output;
  for (const part of parts) {
    const entries = await readdir(directory);
    assert.ok(entries.includes(part), `Missing published file (check case): ${relative}`);
    directory = path.join(directory, part);
  }
  assert.ok((await stat(directory)).isFile(), `Expected a file: ${relative}`);
  return directory;
}

// Publishing the whole build keeps the portfolio and other projects available.
for (const entry of ['index.html', 'library.html', 'pokemon-tcg-tracker/index.html', 'LMC4730/index.html', 'LMC4730/map-editor.html']) {
  await requireFile(entry);
}
const page = await readFile(await requireFile('LMC3206/index.html'), 'utf8');
assert.match(page, /id="begin-button"/);
assert.match(page, /<script\b[^>]*type="module"[^>]*src=/);
const pageURL = new URL('https://pages.invalid/LMC3206/');
let assets = 0;
for (const [, reference] of page.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
  if (reference.startsWith('#')) continue;
  const target = new URL(reference, pageURL);
  if (target.origin !== pageURL.origin) continue;
  await requireFile(decodeURIComponent(target.pathname.slice(1)));
  assets++;
}
assert.ok(assets > 0, 'No local assets found in the built story page');

const data = await Promise.all(['home', 'school', 'identity', 'research', 'glossary'].map(async name => {
  const relative = `LMC3206/data/${name}.json`;
  const built = JSON.parse(await readFile(await requireFile(relative), 'utf8'));
  const source = JSON.parse(await readFile(path.join(root, relative), 'utf8'));
  assert.deepEqual(built, source, `Published story data is stale: ${relative}`);
  return built;
}));
const story = compileStory(data.slice(0, 3), data[3], data[4]);
assert.equal(story.episodes.length, 3);
console.log(`Pages build verified: /LMC3206/, ${assets} asset references, five JSON files, three chapters.`);

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { compileStory } from '../scripts/story.js';
import * as stateTools from '../scripts/state.js';

// Event/DOM doubles exercise the real controller, not layout or browser focus.
// Browser and screen-reader checks are still required before submission.
const root = new URL('../', import.meta.url);
const episodes = await Promise.all(['home', 'school', 'identity'].map(name => readFile(new URL(`data/${name}.json`, root), 'utf8').then(JSON.parse)));
const research = JSON.parse(await readFile(new URL('data/research.json', root), 'utf8'));
const glossary = JSON.parse(await readFile(new URL('data/glossary.json', root), 'utf8'));
const story = compileStory(episodes, research, glossary);
const html = await readFile(new URL('index.html', root), 'utf8');
const controller = (await readFile(new URL('scripts/game.js', root), 'utf8')).replace(/^import .*;\r?\n/gm, '').replaceAll('import.meta.url', JSON.stringify(new URL('scripts/game.js', root).href));

class Element {
  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase(); this.events = {}; this.children = [];
    this.dataset = {}; this.hidden = false; this.disabled = false; this.open = false;
    this.textContent = ''; this.firstChild = { textContent: '' };
  }
  append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  addEventListener(name, callback) { this.events[name] = callback; }
  click() { if (!this.disabled) this.events.click?.({ target: this }); }
  focus() { this.focused = true; }
  setAttribute(name, value) { this[name] = value; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() {}
  closest() { return this.parent; }
}

async function boot({ saved = new Map(), blocked = false, failLoad = false } = {}) {
  const elements = new Map();
  for (const match of html.matchAll(/<(\w+)\b([^>]*)>/g)) {
    const id = match[2].match(/\bid="([^"]+)"/)?.[1];
    if (!id) continue;
    const el = new Element(match[1]);
    el.hidden = /\bhidden\b/.test(match[2]);
    el.disabled = /\bdisabled\b/.test(match[2]);
    elements.set(id, el);
  }
  const dialogs = [...elements.values()].filter(el => el.tagName === 'DIALOG');
  const document = {
    baseURI: 'https://example.test/LMC3206/', body: new Element('body'),
    getElementById: id => { assert.ok(elements.has(id), `Unknown DOM id ${id}`); return elements.get(id); },
    createElement: tag => new Element(tag),
    querySelectorAll: selector => selector === 'dialog' ? dialogs : [],
    querySelector: selector => selector === 'dialog[open]' ? dialogs.find(el => el.open) : null,
    addEventListener(name, callback) { this[name] = callback; }
  };
  const storage = new Map(saved);
  const context = vm.createContext({
    ...stateTools, document, URL, Blob, setTimeout: callback => callback(),
    window: { scrollTo() {} },
    loadStory: async () => { if (failLoad) throw new Error('Could not load home.json (HTTP 404).'); return story; },
    localStorage: {
      getItem(key) { if (blocked) throw new Error('Blocked'); return storage.get(key) ?? null; },
      setItem(key, value) { if (blocked) throw new Error('Blocked'); storage.set(key, value); }
    }
  });
  await vm.runInContext(`(async () => { ${controller}\n })()`, context);
  const el = id => elements.get(id);
  return { el, storage, document, dialogs };
}

test('real controller completes all episodes, renders journal, and handles replay confirmation', async () => {
  const { el } = await boot();
  assert.equal(el('begin-button').disabled, false);
  el('begin-button').click();
  el('introduction-start').click();
  let decisions = 0;
  for (let steps = 0; steps < 200 && el('end-screen').hidden; steps++) {
    if (el('lookup-dialog').open) el('lookup-dialog').close();
    const choices = el('choices').children;
    if (choices.length) { choices[decisions++ % 3].click(); }
    else el('next-button').click();
  }
  assert.equal(decisions, 9);
  assert.equal(el('end-screen').hidden, false);
  assert.equal(el('end-journal').children.length, 9);
  el('journal-button').click();
  assert.equal(el('journal-dialog').open, true);
  assert.equal(el('journal-entries').children.length, 9);
  assert.ok(el('transcript-entries').children.length > 50);
  el('journal-dialog').close();
  el('replay-button').click();
  assert.equal(el('restart-dialog').open, true);
  el('confirm-restart').click();
  assert.equal(el('restart-dialog').open, false);
  assert.equal(el('introduction-dialog').open, true);
  el('introduction-start').click();
  assert.equal(el('journal-count').textContent, '00');
  assert.equal(el('play-screen').hidden, false);
});

test('translations, context notes, title and resume work through their controls', async () => {
  const first = await boot();
  const { el } = first;
  el('begin-button').click();
  el('introduction-start').click();
  el('next-button').click();
  el('next-button').click();
  assert.equal(el('dialogue-text').lang, 'vi');
  assert.equal(el('translation-wrap').hidden, false);
  el('translations').events.change({ target: { checked: false } });
  assert.equal(el('translation-wrap').hidden, true);
  el('reveal-translation').click();
  assert.equal(el('translation-wrap').hidden, false);
  el('home-button').click();
  assert.equal(el('title-screen').hidden, false);
  assert.equal(el('resume-button').hidden, false);
  el('resume-button').click();
  assert.equal(el('dialogue-text').lang, 'vi');
  const reloaded = await boot({ saved: first.storage });
  assert.equal(reloaded.el('resume-button').hidden, false);
  assert.equal(reloaded.el('translations').checked, false);
  reloaded.el('resume-button').click();
  assert.equal(reloaded.el('introduction-dialog').open, false, 'Resume goes straight to the saved conversation');
  assert.equal(reloaded.el('dialogue-text').textContent, el('dialogue-text').textContent);
  while (!el('choices').children.length) el('next-button').click();
  el('context-button').click();
  assert.equal(el('context-dialog').open, true);
  assert.match(el('context-text').textContent, /Cơm/);
  assert.equal(el('context-research').hidden, false);
  assert.equal(el('context-sources').children[0].children[0].href, research.sources[0].url);
});

test('arrow keys do not skip choices or progress behind an open dialog', async () => {
  const { el, document } = await boot();
  el('begin-button').click();
  el('introduction-start').click();
  const key = value => document.keydown({ key: value, target: new Element(), preventDefault() {} });
  while (!el('choices').children.length) key('ArrowRight');
  const prompt = el('dialogue-text').textContent;
  key('ArrowRight');
  assert.equal(el('dialogue-text').textContent, prompt);
  el('choices').children[0].click();
  el('about-button').click();
  assert.equal(el('research-entries').children.length, research.sources.length);
  const text = el('dialogue-text').textContent;
  key('ArrowRight');
  assert.equal(el('dialogue-text').textContent, text);
  el('about-dialog').close();
  key('ArrowLeft');
  assert.equal(el('dialogue-text').textContent, prompt);
  assert.equal(el('journal-count').textContent, '00');
});

test('word lookup preserves position, opens from a choice, and remains available after resume', async () => {
  const first = await boot();
  const { el, storage, document } = first;
  el('begin-button').click();
  el('introduction-start').click();
  assert.equal(el('lookup-button').hidden, false);
  el('lookup-button').click();
  assert.deepEqual(el('lookup-entries').children.map(entry => entry.children[0].textContent), ['cơm', 'con']);
  el('lookup-dialog').close();
  for (let steps = 0; steps < 100; steps++) {
    const state = JSON.parse(storage.get(stateTools.SAVE_KEY));
    if (state.trail.at(-1) === 'school.word.choice') break;
    if (el('choices').children.length) el('choices').children[0].click();
    else el('next-button').click();
  }
  assert.equal(JSON.parse(storage.get(stateTools.SAVE_KEY)).trail.at(-1), 'school.word.choice');
  assert.equal(el('lookup-button').hidden, false);
  const beforeLookup = storage.get(stateTools.SAVE_KEY);
  el('lookup-button').click();
  assert.equal(el('lookup-dialog').open, true);
  assert.equal(el('lookup-entries').children[0].children[0].textContent, 'ngại');
  assert.equal(el('lookup-entries').children.length, 2);
  const links = el('lookup-entries').children[0].children.filter(node => node.tagName === 'A');
  assert.equal(links[0].href, glossary.entries[0].sources[0].url);
  assert.equal(links[0].rel, 'noopener noreferrer');
  assert.equal(storage.get(stateTools.SAVE_KEY), beforeLookup);
  el('lookup-dialog').close();
  el('choices').children[2].click();
  assert.equal(el('lookup-dialog').open, true);
  assert.equal(el('lookup-entries').children.length, 1, 'A lookup choice opens only its selected word');
  const afterChoice = storage.get(stateTools.SAVE_KEY);
  document.keydown({ key: 'ArrowRight', target: new Element(), preventDefault() {} });
  assert.equal(storage.get(stateTools.SAVE_KEY), afterChoice);
  el('lookup-dialog').close();
  assert.match(el('dialogue-text').textContent, /Hesitant is closer/);
  const reloaded = await boot({ saved: storage });
  reloaded.el('resume-button').click();
  reloaded.el('lookup-button').click();
  assert.equal(reloaded.el('lookup-dialog').open, true);
  el('back-button').click();
  assert.equal(storage.get(stateTools.SAVE_KEY), beforeLookup);
  assert.equal(el('journal-count').textContent, '03');
});

test('blocked storage keeps the story playable and reports temporary progress', async () => {
  const { el } = await boot({ blocked: true });
  el('begin-button').click();
  el('introduction-start').click();
  assert.equal(el('play-screen').hidden, false);
  assert.match(el('save-status').textContent, /Saving unavailable/);
  el('next-button').click();
  assert.equal(el('back-button').disabled, false);
});

test('invalid saves and data-load failures are visible without crashing', async () => {
  const invalid = await boot({ saved: new Map([[stateTools.SAVE_KEY, '{bad']]) });
  assert.equal(invalid.el('load-error').hidden, false);
  assert.equal(invalid.el('resume-button').hidden, true);
  invalid.el('begin-button').click();
  invalid.el('introduction-start').click();
  assert.equal(invalid.el('play-screen').hidden, false);
  const missing = await boot({ failLoad: true });
  assert.equal(missing.el('begin-button').disabled, true);
  assert.equal(missing.el('load-error').hidden, false);
  assert.match(missing.el('load-error').textContent, /404/);
});

test('begin presents the cast before dialogue and cancelling introduction preserves the save', async () => {
  const { el, storage } = await boot();
  el('begin-button').click();
  assert.equal(el('introduction-dialog').open, true);
  assert.equal(el('introduction-heading').textContent, story.introduction.title);
  assert.equal(el('introduction-characters').children.length, 3);
  assert.equal(el('play-screen').hidden, true);
  assert.equal(storage.has(stateTools.SAVE_KEY), false);
  el('introduction-start').click();
  assert.equal(el('introduction-dialog').open, false);
  el('next-button').click();
  const saved = storage.get(stateTools.SAVE_KEY);
  el('home-button').click();
  el('begin-button').click();
  el('confirm-restart').click();
  el('introduction-dialog').close();
  assert.equal(storage.get(stateTools.SAVE_KEY), saved);
  el('resume-button').click();
  assert.equal(el('dialogue-text').textContent, story.nodes[JSON.parse(saved).trail.at(-1)].text);
});

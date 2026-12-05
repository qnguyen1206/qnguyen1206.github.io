const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const journalKey = 'mh-field-journal-v1';
const expeditionKey = 'mh-field-expedition-v1';
// State/event doubles; layout, native forms, focus and images need browser tests.
class Element {
  constructor(tagName = 'div', id = '') {
    Object.assign(this, { tagName, id, dataset: {}, style: {}, children: [], events: new Map(), attributes: new Map(), classes: new Set(), textContent: '', open: false, hidden: false });
    this.classList = {
      add: (...names) => names.forEach(name => this.classes.add(name)),
      remove: (...names) => names.forEach(name => this.classes.delete(name)),
      contains: name => this.classes.has(name),
      toggle: (name, enabled = !this.classes.has(name)) => { if (enabled) this.classes.add(name); else this.classes.delete(name); return enabled; },
    };
  }
  set className(value) { this.classes = new Set(value.split(/\s+/).filter(Boolean)); }
  get className() { return [...this.classes].join(' '); }
  append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  addEventListener(name, handler) { if (!this.events.has(name)) this.events.set(name, []); this.events.get(name).push(handler); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  dispatch(name, extra = {}) { (this.events.get(name) || []).forEach(handler => handler({ target: this, preventDefault() {}, ...extra })); }
  click() { if (!this.disabled) this.dispatch('click'); }
  focus() { this.focused = true; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch('close'); }
  closest(selector) {
    if (selector === '[data-region-shape]' && this.dataset.regionShape) return this;
    if (selector.split(',').map(tag => tag.trim()).includes(this.tagName)) return this;
    return this.parent?.closest(selector) || null;
  }
}
const walk = node => [node, ...node.children.flatMap(walk)];
function boot({ saved = new Map(), blocked = false, mobile = false, editContent } = {}) {
  const storage = new Map(saved), elements = new Map(), controls = [], events = new Map();
  const mediaListeners = [];
  const media = { matches: mobile, addEventListener(name, listener) { if (name === 'change') mediaListeners.push(listener); } };
  for (const [, tag, attributes] of readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<(\w+)\b([^>]*)>/g)) {
    const id = attributes.match(/\bid="([^"]+)"/)?.[1];
    const control = attributes.match(/\bdata-(open|close)="([^"]+)"/);
    if (!id && !control) continue;
    const node = new Element(tag, id || '');
    node.className = attributes.match(/\bclass="([^"]+)"/)?.[1] || '';
    node.hidden = /\bhidden\b/.test(attributes);
    if (id) elements.set(id, node);
    if (control) { node.dataset[control[1]] = control[2]; controls.push(node); }
  }
  const get = id => [...elements.values()].flatMap(walk).find(node => node.id === id);
  const document = {
    querySelector: selector => selector.startsWith('#') ? get(selector.slice(1)) || null : null,
    querySelectorAll: selector => controls.filter(node => Object.hasOwn(node.dataset, selector.slice(6, -1))),
    createElement: tag => new Element(tag),
    addEventListener(name, handler) { if (!events.has(name)) events.set(name, []); events.get(name).push(handler); },
  };
  const context = vm.createContext({ window: { matchMedia: () => media }, document, localStorage: {
    getItem(key) { if (blocked) throw new Error('Unavailable'); return storage.get(key) ?? null; },
    setItem(key, value) { if (blocked) throw new Error('Unavailable'); storage.set(key, String(value)); },
  } });
  for (const file of ['regions.js', 'evidence.js', 'research.js']) vm.runInContext(readFileSync(path.join(root, 'data', file), 'utf8'), context);
  editContent?.(context.window);
  vm.runInContext(readFileSync(path.join(root, 'atlas.js'), 'utf8'), context);
  const notes = { ...context.window.MYTHICAL_HUNT_EVIDENCE, ...context.window.MYTHICAL_HUNT_REGION_ENTRIES };
  const research = context.window.MYTHICAL_HUNT_RESEARCH;
  const open = id => {
    if (get('archive').open) get('archive').close();
    const marker = [...get('map-regions').children, ...get('map-creatures').children]
      .find(node => (node.dataset.region ? `region:${node.dataset.region}` : `species:${node.dataset.species}`) === id);
    assert.ok(marker, `No map marker for ${id}`);
    marker.click();
  };
  const resize = mobile => { media.matches = mobile; mediaListeners.forEach(listener => listener(media)); };
  const card = id => get('archive-grid').children.find(node => node.dataset.evidence === id);
  function start(id) {
    const note = notes[id];
    open(note.kind === 'region' ? `region:${note.region}` : `species:${note.species}`);
    const button = walk(card(id)).find(node => node.dataset.research === id);
    assert.ok(button, `No research button for ${id}`);
    button.click();
  }
  function answer(index) {
    if (index !== null) walk(get('research-panel')).find(node => node.tagName === 'input' && node.value === String(index)).dispatch('change');
    get('research-panel').dispatch('submit');
  }
  function keydown(key, target = get('archive'), extra = {}) {
    let prevented = false;
    (events.get('keydown') || []).forEach(handler => handler({ key, target, preventDefault() { prevented = true; }, ...extra }));
    return prevented;
  }
  return { get, storage, controls, notes, research, open, card, start, answer, keydown, resize, read: key => JSON.parse(storage.get(key) || '{}') };
}

test('six region labels and nine creature icons open exactly their own spread', () => {
  const game = boot();
  assert.equal(game.get('archive').open, false);
  assert.equal(game.get('map-regions').children.length, 6);
  assert.equal(game.get('map-creatures').children.length, 9);
  for (const button of [...game.get('map-regions').children, ...game.get('map-creatures').children]) {
    button.click();
    assert.equal(game.get('archive').open, true);
    assert.equal(game.get('journal-species-name').textContent, button.children[1].textContent);
    assert.equal(game.get('journal-book').dataset.entry, button.dataset.region ? `region:${button.dataset.region}` : `species:${button.dataset.species}`);
    game.get('archive').close();
  }
  game.open('species:Kitsune');
  assert.equal(game.get('journal-region').textContent, 'Region not yet assigned');
  assert.equal(game.storage.size, 0);
});
test('clicking the land opens a region; fifteen spreads give thirty bounded pages', () => {
  const game = boot(), shape = new Element('path');
  shape.dataset.regionShape = 'sea';
  game.get('world-map').dispatch('click', { target: shape });
  assert.equal(game.get('journal-book').dataset.entry, 'region:sea');
  game.open('region:forest');
  const visited = new Set();
  assert.equal(game.get('journal-prev').disabled, true);
  game.get('journal-prev').click();
  for (let i = 0; i < 15; i++) {
    visited.add(game.get('journal-book').dataset.entry);
    assert.equal(game.get('journal-info-number').textContent, String(i * 2 + 1));
    assert.equal(game.get('journal-image-number').textContent, String(i * 2 + 2));
    assert.match(game.get('journal-position').textContent, /of 30$/);
    game.get('journal-next').click();
  }
  assert.equal(visited.size, 15);
  assert.equal(game.get('journal-next').disabled, true);
  assert.equal(game.get('journal-species-name').textContent, 'Kitsune');
});
test('blank and wrong answers keep information locked, give hints, and allow retry', () => {
  const game = boot();
  game.open('species:Goblin');
  assert.ok(game.card('goblin_species').classList.contains('locked'));
  assert.notEqual(game.card('goblin_species').children[2].textContent, game.notes.goblin_species.description);
  game.start('goblin_species'); game.answer(null);
  assert.match(game.get('research-feedback').textContent, /Choose an answer first/);
  game.answer(0);
  assert.match(game.get('research-feedback').textContent, /still locked/);
  assert.ok(game.get('research-feedback').textContent.includes(game.research.goblin_species.hint));
  assert.equal(game.storage.size, 0);
  game.get('research-back').click();
  assert.ok(game.card('goblin_species').classList.contains('locked'));
  game.start('goblin_species'); game.answer(1);
  assert.match(game.get('research-feedback').textContent, /unlocked/);
});
test('a correct answer unlocks only its note, deduplicates, and survives reload', () => {
  const game = boot();
  game.start('goblin_groups'); game.answer(2); game.answer(2);
  assert.deepEqual(game.read(journalKey).found, ['goblin_groups']);
  assert.equal(game.get('research-submit').disabled, true);
  assert.ok(walk(game.get('research-panel')).filter(node => node.tagName === 'input').every(input => input.disabled));
  game.get('research-back').click();
  assert.equal(game.card('goblin_groups').children[2].textContent, game.notes.goblin_groups.description);
  assert.ok(game.card('goblin_species').classList.contains('locked'));
  assert.equal(game.get('map-creatures').children.find(node => node.dataset.species === 'Goblin').children[2].textContent, '1 / 7 researched');
  const reload = boot({ saved: game.storage }); reload.open('species:Goblin');
  assert.ok(reload.card('goblin_groups').classList.contains('recorded'));
});
test('all ten research challenges complete, while nineteen drafts remain pending', () => {
  const game = boot();
  for (const [id, question] of Object.entries(game.research)) { game.start(id); game.answer(question.answer); }
  assert.equal(game.read(journalKey).found.length, 10);
  assert.equal(game.get('map-progress').textContent, '10 / 10 research notes unlocked');
  assert.ok(game.get('map-creatures').children.find(node => node.dataset.species === 'Goblin').classList.contains('is-complete'));
  const drafts = Object.entries(game.notes).filter(([, note]) => note.status === 'draft');
  assert.equal(drafts.length, 19);
  for (const [id, note] of drafts) {
    game.open(note.kind === 'region' ? `region:${note.region}` : `species:${note.species}`);
    assert.ok(game.card(id).classList.contains('pending'));
    assert.ok(!game.card(id).children.some(node => node.tagName === 'button'));
  }
});
test('invalid or missing questions stay pending rather than providing free unlocks', () => {
  for (const question of [undefined, { observation: 'x', prompt: 'x', hint: 'x', options: ['a', 'b'], answer: 9 }]) {
    const game = boot({ editContent(window) { window.MYTHICAL_HUNT_RESEARCH.goblin_species = question; } });
    game.open('species:Goblin');
    assert.ok(game.card('goblin_species').classList.contains('pending'));
    assert.equal(game.get('map-progress').textContent, '0 / 9 research notes unlocked');
  }
});
test('page changes and closing invalidate unfinished questions without preventing a retry', () => {
  for (const close of [false, true]) {
    const game = boot(); game.start('goblin_species');
    const form = game.get('research-panel');
    walk(form).find(node => node.tagName === 'input' && node.value === '1').dispatch('change');
    if (close) game.get('archive').close(); else game.get('journal-next').click();
    form.dispatch('submit'); assert.equal(game.storage.size, 0);
    game.start('goblin_species'); game.answer(1);
    assert.deepEqual(game.read(journalKey).found, ['goblin_species']);
  }
});
test('keyboard arrows do not hijack radios, selectors, research, or closed dialogs', () => {
  const game = boot(); assert.equal(game.keydown('ArrowRight'), false);
  game.get('map-regions').children[0].click(); assert.equal(game.keydown('ArrowRight'), true);
  assert.equal(game.get('journal-species-name').textContent, 'Goblin');
  assert.equal(game.keydown('ArrowRight', new Element('select')), false);
  game.start('goblin_species');
  assert.equal(game.keydown('ArrowRight', new Element('input')), false);
  assert.equal(game.keydown('ArrowRight'), false);
  assert.ok(game.get('research-panel'));
});
test('mobile turns through every information and image page with bounded controls', () => {
  const game = boot({ mobile: true }); game.open('region:forest');
  assert.equal(game.get('journal-prev').disabled, true);
  const visited = new Set();
  for (let i = 0; i < 30; i++) {
    const book = game.get('journal-book');
    visited.add(`${book.dataset.entry}:${book.dataset.mobilePage}`);
    assert.equal(book.dataset.mobilePage, i % 2 ? 'images' : 'information');
    assert.equal(game.get('journal-info-number').textContent, String(Math.floor(i / 2) * 2 + 1));
    assert.equal(game.get('journal-next').disabled, i === 29);
    game.get('journal-next').click();
  }
  assert.equal(visited.size, 30);
  assert.equal(game.get('journal-book').dataset.entry, 'species:Kitsune');
  for (let i = 29; i >= 0; i--) {
    assert.equal(game.get('journal-book').dataset.mobilePage, i % 2 ? 'images' : 'information');
    assert.equal(game.get('journal-prev').disabled, i === 0);
    game.get('journal-prev').click();
  }
  assert.equal(game.get('journal-book').dataset.entry, 'region:forest');
});
test('mobile research survives looking at its illustration page; map clicks reset to information', () => {
  const game = boot({ mobile: true }); game.start('goblin_species');
  const form = game.get('research-panel');
  walk(form).find(node => node.tagName === 'input' && node.value === '1').dispatch('change');
  game.get('journal-next').click();
  assert.equal(game.get('journal-book').dataset.mobilePage, 'images');
  assert.equal(game.get('journal-book').dataset.entry, 'species:Goblin');
  game.get('journal-prev').click();
  assert.equal(game.get('research-panel'), form);
  form.dispatch('submit');
  assert.deepEqual(game.read(journalKey).found, ['goblin_species']);
  game.get('journal-next').click();
  game.get('archive').close(); game.get('map-regions').children[0].click();
  assert.equal(game.get('journal-book').dataset.mobilePage, 'information');
});
test('resizing the book updates mobile page bounds without losing the current entry', () => {
  const game = boot(); game.open('species:Kitsune');
  assert.equal(game.get('journal-next').disabled, true);
  game.resize(true);
  assert.equal(game.get('journal-book').dataset.entry, 'species:Kitsune');
  assert.equal(game.get('journal-next').disabled, false);
  game.get('journal-next').click();
  assert.equal(game.get('journal-next').disabled, true);
  game.resize(false);
  assert.equal(game.get('journal-next').disabled, true);
  game.get('journal-prev').click();
  assert.notEqual(game.get('journal-book').dataset.entry, 'species:Kitsune');
});

test('map has no toolbar and keeps research status accessible without visible captions', () => {
  const game = boot();
  for (const id of ['open-journal', 'help-button', 'map-reset']) assert.equal(game.get(id), undefined);
  assert.ok(game.get('map-progress').classList.contains('sr-only'));
  for (const marker of [...game.get('map-regions').children, ...game.get('map-creatures').children]) {
    assert.ok(marker.children[2].classList.contains('sr-only'));
    assert.match(marker.getAttribute('aria-label'), /Open journal/);
  }
});

test('the book has no external interface and its close control returns to the map', () => {
  const game = boot(); game.open('species:Goblin');
  for (const id of ['journal-species-select', 'journal-show-info', 'journal-show-images', 'archive-summary', 'help', 'credits']) {
    assert.equal(game.get(id), undefined);
  }
  assert.ok(game.get('journal-title').classList.contains('sr-only'));
  assert.ok(game.get('journal-position').classList.contains('sr-only'));
  game.get('journal-close').click();
  assert.equal(game.get('archive').open, false);
});
test('only a click that starts and ends outside the book dismisses it', () => {
  const game = boot(); game.open('species:Goblin');
  const archive = game.get('archive'), book = game.get('journal-book');
  archive.dispatch('pointerdown', { target: book });
  archive.dispatch('click', { target: book });
  assert.equal(archive.open, true);
  archive.dispatch('pointerdown', { target: book });
  archive.dispatch('click');
  assert.equal(archive.open, true, 'Dragging from a page to the backdrop must not close it');
  archive.dispatch('pointerdown');
  archive.dispatch('click', { target: book });
  assert.equal(archive.open, true);
  archive.dispatch('pointerdown');
  archive.dispatch('click');
  assert.equal(archive.open, false);
});
test('existing discoveries migrate without touching legacy or expedition saves', () => {
  const saved = new Map([
    [journalKey, JSON.stringify({ found: ['goblin_species', 'goblin_species', 'chupa_species', 'constructor'], expeditions: 3 })],
    [expeditionKey, JSON.stringify({ evidence: ['goblin_groups', 'removed'] })],
    ['mh-meta', '{"found":["curator"]}'], ['mh-vn', '{"scene":"throne_hostile"}'],
  ]);
  const game = boot({ saved });
  assert.equal(game.get('map-progress').textContent, '2 / 10 research notes unlocked');
  game.start('region_forest'); game.answer(0);
  assert.deepEqual(game.read(journalKey).found, ['goblin_species', 'goblin_groups', 'region_forest']);
  assert.equal(game.read(journalKey).expeditions, 3);
  for (const key of [expeditionKey, 'mh-meta', 'mh-vn']) assert.equal(game.storage.get(key), saved.get(key));
});
test('malformed or blocked storage does not prevent research in this session', () => {
  for (const options of [{ saved: new Map([[journalKey, '{bad json']]) }, { blocked: true }]) {
    const game = boot(options); game.start('goblin_species'); game.answer(1); game.get('research-back').click();
    assert.ok(game.card('goblin_species').classList.contains('recorded'));
    if (options.blocked) assert.equal(game.get('save-notice').hidden, false);
  }
});
test('region and creature image pages preserve supplied art and missing-image fallbacks', () => {
  const game = boot(); game.open('region:forest'); assert.equal(game.get('journal-images').children.length, 2);
  assert.equal(game.get('journal-image-credits').hidden, false);
  game.open('species:Goblin'); assert.equal(game.get('journal-images').children.length, 3);
  assert.equal(game.get('journal-image-credits').hidden, false);
  const figure = game.get('journal-images').children[0]; figure.children[0].dispatch('error');
  assert.equal(figure.children[0].className, 'journal-missing-image');
  game.open('region:sky'); assert.equal(game.get('journal-images').children[0].className, 'journal-empty-art');
  assert.equal(game.get('journal-image-credits').hidden, true);
  assert.equal(game.storage.size, 0);
});

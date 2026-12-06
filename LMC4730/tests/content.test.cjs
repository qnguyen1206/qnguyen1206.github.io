const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const gameDirectory = path.resolve(__dirname, '..');
const context = vm.createContext({ window: {} });
for (const filename of ['regions.js', 'evidence.js', 'research.js']) {
  vm.runInContext(readFileSync(path.join(gameDirectory, 'data', filename), 'utf8'), context, { filename });
}
const {
  MYTHICAL_HUNT_REGIONS: regions,
  MYTHICAL_HUNT_EVIDENCE: evidence,
  MYTHICAL_HUNT_JOURNAL_ART: journalArt,
  MYTHICAL_HUNT_MAP: map,
  MYTHICAL_HUNT_REGION_ENTRIES: regionEntries,
  MYTHICAL_HUNT_RESEARCH: questions,
} = context.window;
const gateIds = ['forest', 'dead', 'sea', 'sky', 'fire', 'swamp'];
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const html = readFileSync(path.join(gameDirectory, 'index.html'), 'utf8');

function assertLocalFile(relativePath, baseDirectory = gameDirectory) {
  assert.ok(hasText(relativePath), 'A local file reference must not be empty.');
  const absolutePath = path.resolve(baseDirectory, relativePath);
  assert.ok(absolutePath.startsWith(`${gameDirectory}${path.sep}`), `${relativePath} must stay inside the game.`);
  assert.ok(existsSync(absolutePath), `Missing local file: ${relativePath}`);
}

test('region names describe only the six Gates, without obsolete scene configuration', () => {
  assert.deepEqual(new Set(Object.keys(regions)), new Set(gateIds));
  for (const [id, region] of Object.entries(regions)) {
    assert.ok(hasText(region.name), `${id} needs a readable name.`);
    assert.deepEqual(Object.keys(region), ['name'], `${id}: put journal images in REGION_ENTRIES, not scene data.`);
  }
  assert.equal(context.window.MYTHICAL_HUNT_CREATURE_ART, undefined);
  assert.equal(context.window.MYTHICAL_HUNT_DIALOGUE, undefined);
});

test('evidence uses structured species and habit records with explicit draft status', () => {
  assert.ok(Object.keys(evidence).length, 'The field journal needs entries.');
  for (const [id, record] of Object.entries(evidence)) {
    assert.ok(hasText(record.species), `${id} must name its species.`);
    assert.ok(hasText(record.title), `${id} must have a title.`);
    assert.ok(['species', 'habit'].includes(record.kind), `${id} must describe a species or habit.`);
    assert.ok(['ready', 'draft'].includes(record.status), `${id} needs a ready/draft status.`);
    assert.ok(record.region === null || regions[record.region], `${id} has an unknown region.`);
    if (record.status === 'draft') assert.equal(record.description, '', `${id}: leave unfinished lore blank.`);
    else {
      assert.ok(hasText(record.description), `${id}: ready entries need descriptions.`);
      assert.ok(regions[record.region], `${id}: ready entries need known regions.`);
    }
  }
});

test('GDD species remain in assigned Gates and Kitsune stays unassigned', () => {
  const assignment = {
    Goblin: 'forest', Chupacabra: 'forest', Troll: 'forest', Golem: 'forest', Erlking: 'forest',
    Jiangshi: 'dead', Mermaid: 'sea', Leviathan: 'sea', Kitsune: null,
  };
  for (const [species, region] of Object.entries(assignment)) {
    const entries = Object.values(evidence).filter(record => record.species === species);
    assert.ok(entries.length, `${species} needs an entry or a clearly marked placeholder.`);
    for (const record of entries) assert.equal(record.region, region, `${species} has the wrong Gate.`);
  }
});

test('all six region pages preserve unfinished lore and valid art references', () => {
  assert.deepEqual(new Set(Object.keys(regionEntries)), new Set(gateIds.map(id => `region_${id}`)));
  for (const [id, entry] of Object.entries(regionEntries)) {
    assert.equal(id, `region_${entry.region}`);
    assert.ok(regions[entry.region]);
    assert.equal(entry.kind, 'region');
    assert.ok(hasText(entry.title));
    assert.ok(['ready', 'draft'].includes(entry.status));
    if (entry.status === 'draft') assert.equal(entry.description, '', `${id}: leave unfinished lore blank.`);
    else assert.ok(hasText(entry.description));
    assert.ok(Array.isArray(entry.images), `${id} needs an image list, even if empty.`);
    for (const image of entry.images) {
      assert.ok(hasText(image.alt) && hasText(image.caption));
      assertLocalFile(image.image);
    }
  }
});

test('every creature has an editable journal art list with valid local images', () => {
  const species = new Set(Object.values(evidence).map(record => record.species));
  assert.deepEqual(new Set(Object.keys(journalArt)), species);
  for (const [name, illustrations] of Object.entries(journalArt)) {
    assert.ok(Array.isArray(illustrations), `${name} needs an image list, even if empty.`);
    for (const art of illustrations) {
      assert.ok(hasText(art.alt), `${name} illustration needs alternative text.`);
      assert.ok(hasText(art.caption), `${name} illustration needs a caption.`);
      assertLocalFile(art.image);
    }
  }
});

test('map artwork is optional and its configured image and alternative text are valid', () => {
  assert.equal(typeof map.image, 'string', 'Use an empty image path to keep the illustrated map.');
  if (hasText(map.image)) {
    assertLocalFile(map.image.trim());
    assert.ok(hasText(map.imageAlt), 'Custom map artwork needs a description.');
  }
  assert.match(html, /<img\b[^>]*id="map-image"[^>]*hidden/);
});

test('map markers cover all regions and species with valid positions and local art', () => {
  assert.deepEqual(new Set(Object.keys(map.regions)), new Set(gateIds));
  assert.deepEqual(new Set(Object.keys(map.creatures)), new Set(Object.values(evidence).map(note => note.species)));
  for (const marker of [...Object.values(map.regions), ...Object.values(map.creatures)]) {
    assert.ok(Number.isFinite(marker.x) && Number.isFinite(marker.y));
    assert.ok(marker.x >= 0 && marker.x <= 100 && marker.y >= 0 && marker.y <= 100);
    if (marker.image) assertLocalFile(marker.image);
  }
  for (const marker of Object.values(map.regions)) assert.ok(hasText(marker.symbol));
  for (const marker of Object.values(map.creatures)) assert.ok(hasText(marker.mark));
});

test('every ready note has a valid research challenge; drafts have no questions', () => {
  const notes = { ...evidence, ...regionEntries };
  for (const [id, note] of Object.entries(notes)) {
    const question = questions[id];
    if (note.status === 'draft') {
      assert.equal(question, undefined, `${id}: do not quiz players on unfinished lore.`);
      continue;
    }
    assert.ok(question, `Missing question for ${id}`);
    for (const field of ['observation', 'prompt', 'hint']) assert.ok(hasText(question[field]), `${id}.${field} is blank.`);
    assert.ok(Array.isArray(question.options) && question.options.length >= 2 && question.options.every(hasText));
    assert.equal(new Set(question.options).size, question.options.length, `${id} has duplicate answers.`);
    assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length);
  }
  for (const id of Object.keys(questions)) assert.equal(notes[id]?.status, 'ready', `${id} quizzes an unknown or unfinished note.`);
});

test('active field research does not retain the old Curator conflict', () => {
  assert.doesNotMatch(JSON.stringify({ evidence, regionEntries, questions }),
    /curator|clause 19|illegal guild|root covenant|reversible petrification/i);
});

test('journal markup provides exactly two pages and accessible in-book controls', () => {
  assert.equal([...html.matchAll(/class="journal-page journal-page--/g)].length, 2);
  assert.match(html, /href="data\/journal-book\.css"/);
  assert.match(html, /id="journal-title"[^>]*class="sr-only"/);
  assert.match(html, /id="journal-position"[^>]*aria-live="polite"/);
  assert.match(html, /id="journal-prev"[^>]*aria-label="Previous page"/);
  assert.match(html, /id="journal-next"[^>]*aria-label="Next page"/);
  assert.match(html, /id="journal-close"[^>]*data-close="archive"/);
  assert.match(html, /id="journal-image-credits"/);
  assert.doesNotMatch(html, /journal-toolbar|journal-index|journal-species-select|journal-page-tabs|journal-show-info|journal-show-images|archive-summary|journal-navigation|journal-resources|id="help"|id="credits"/);
});

test('fullscreen map markup has no surrounding controls or explanatory copy', () => {
  const mapMarkup = html.match(/<main id="game">([\s\S]*?)<\/main>/)[1];
  assert.doesNotMatch(mapMarkup, /<button|<h[1-6]|atlas-toolbar|atlas-intro|atlas-status|map-controls|map-cartouche/);
  assert.match(mapMarkup, /id="map-viewport"[^>]*tabindex="0"/);
  assert.match(mapMarkup, /id="atlas" class="screen active"/);
});

test('the page loads only the current local game scripts and styles', () => {
  const scripts = [...html.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map(match => match[1]);
  const styles = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts, ['data/regions.js', 'data/evidence.js', 'data/research.js', 'atlas.js']);
  assert.deepEqual(styles, ['styles.css', 'data/journal-book.css', 'data/atlas.css']);
  for (const filename of [...scripts, ...styles]) assertLocalFile(filename);
  assert.doesNotMatch(html, /game\.js|dialogue\.js|gate-themes\.css|content-layer\.css|id="dialogue"|id="new-game"/);
});

test('current CSS has no missing or removed asset dependencies', () => {
  for (const filename of ['styles.css', 'data/journal-book.css', 'data/atlas.css']) {
    const css = readFileSync(path.join(gameDirectory, filename), 'utf8');
    assert.doesNotMatch(css, /forest-far\.png|forest-near\.png|assets\/cave\.png/);
    for (const [, asset] of css.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)) {
      if (/^(?:[a-z]+:|\/\/|#)/i.test(asset)) continue;
      assertLocalFile(asset, path.dirname(path.join(gameDirectory, filename)));
    }
  }
});

test('the build copies active data and art without obsolete scene files', () => {
  const config = readFileSync(path.join(gameDirectory, '..', 'vite.config.js'), 'utf8');
  for (const filename of ['LMC4730/atlas.js', 'LMC4730/data/*.js', 'LMC4730/assets']) {
    assert.ok(config.includes(`src: '${filename}'`), `The build must copy ${filename}.`);
  }
  assert.doesNotMatch(config, /LMC4730\/(?:game\.js|gate-themes\.css|data\/(?:dialogue\.js|content-layer\.css))/);
  for (const filename of ['game.js', 'gate-themes.css', 'data/dialogue.js', 'data/content-layer.css']) {
    assert.equal(existsSync(path.join(gameDirectory, filename)), false, `${filename} is obsolete.`);
  }
});

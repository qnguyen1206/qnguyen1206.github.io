const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const gameDirectory = path.resolve(__dirname, '..');
const context = vm.createContext({ window: {} });
for (const filename of ['regions.js', 'evidence.js', 'dialogue.js', 'research.js']) {
  vm.runInContext(readFileSync(path.join(gameDirectory, 'data', filename), 'utf8'), context, { filename });
}
const regions = context.window.MYTHICAL_HUNT_REGIONS;
const evidence = context.window.MYTHICAL_HUNT_EVIDENCE;
const scenes = context.window.MYTHICAL_HUNT_DIALOGUE;
const creatureArt = context.window.MYTHICAL_HUNT_CREATURE_ART;
const journalArt = context.window.MYTHICAL_HUNT_JOURNAL_ART;
const hasText = value => typeof value === 'string' && value.trim().length > 0;

function reachableFrom(start) {
  const visited = new Set();
  const pending = [start];
  while (pending.length) {
    const id = pending.pop();
    if (visited.has(id)) continue;
    visited.add(id);
    for (const choice of scenes[id]?.choices || []) if (choice.next) pending.push(choice.next);
  }
  return visited;
}

test('each scene exposes its editable setting, dialogue, and choices', () => {
  for (const id of ['briefing', 'gate_map', 'report']) assert.ok(scenes[id], `Missing ${id} scene.`);
  for (const [id, scene] of Object.entries(scenes)) {
    for (const key of ['chapter', 'location', 'objective']) {
      assert.ok(hasText(scene[key]), `${id}.${key} must contain readable text.`);
    }
    assert.ok(regions[scene.region], `${id} uses unknown region ${scene.region}.`);
    assert.ok(Array.isArray(scene.lines) && scene.lines.length, `${id} needs dialogue.`);
    for (const line of scene.lines) {
      assert.equal(line.length, 2, `${id} lines use [speaker, dialogue].`);
      assert.ok(line.every(hasText), `${id} has an empty speaker or dialogue line.`);
    }
    assert.ok(Array.isArray(scene.choices) && scene.choices.length, `${id} needs a way forward.`);
    for (const choice of scene.choices) {
      assert.ok(hasText(choice.label), `${id} has an unnamed choice.`);
      assert.ok(hasText(choice.detail), `${id}/${choice.label} needs a description.`);
      assert.notEqual(Boolean(choice.next), choice.action === 'complete',
        `${id}/${choice.label} must have exactly one destination or completion action.`);
      if (choice.next) assert.ok(scenes[choice.next], `${id} links to missing scene ${choice.next}.`);
      if (choice.action) assert.equal(choice.action, 'complete', `${id} uses an unsupported action.`);
    }
  }
});

test('all scenes and all six gates are reachable from the introduction', () => {
  const reachable = reachableFrom('briefing');
  for (const id of Object.keys(scenes)) assert.ok(reachable.has(id), `${id} is disconnected.`);
  for (const region of ['forest', 'dead', 'sea', 'sky', 'fire', 'swamp']) {
    assert.ok([...reachable].some(id => scenes[id]?.region === region), `${region} is not explorable.`);
  }
});

test('every branch can return to the map and revisit missed observations', () => {
  for (const id of Object.keys(scenes)) {
    assert.ok(reachableFrom(id).has('gate_map'), `${id} traps the player away from the map.`);
  }
  assert.ok(reachableFrom('gate_map').has('report'), 'Players must be able to submit a report.');
  assert.ok(scenes.report.choices.some(choice => choice.action === 'complete'),
    'The report must provide an explicit finish choice.');
});

test('evidence uses structured species and habit records with explicit draft status', () => {
  assert.ok(Object.keys(evidence).length, 'The field journal needs entries.');
  for (const [id, record] of Object.entries(evidence)) {
    assert.ok(hasText(record.species), `${id} must name its species.`);
    assert.ok(hasText(record.title), `${id} must have a title.`);
    assert.ok(['species', 'habit'].includes(record.kind), `${id} must describe a species or habit.`);
    assert.ok(['ready', 'draft'].includes(record.status), `${id} needs a ready/draft status.`);
    if (record.status === 'draft') {
      assert.equal(record.description, '', `${id}: leave unfinished lore blank.`);
      assert.ok(record.region === null || regions[record.region], `${id} has an invalid draft region.`);
    } else {
      assert.ok(hasText(record.description), `${id}: ready entries need descriptions.`);
      assert.ok(regions[record.region], `${id}: ready entries need known regions.`);
    }
  }
});

test('only ready evidence can be awarded, and every ready entry can be discovered', () => {
  const awarded = new Set();
  for (const [sceneId, scene] of Object.entries(scenes)) {
    for (const choice of scene.choices) {
      if (!choice.evidence) continue;
      const record = evidence[choice.evidence];
      assert.ok(record, `${sceneId} awards unknown evidence ${choice.evidence}.`);
      assert.equal(record.status, 'ready', `${sceneId} awards unfinished evidence ${choice.evidence}.`);
      assert.equal(record.region, scene.region === 'cave' ? 'forest' : scene.region,
        `${sceneId} awards evidence from another gate.`);
      awarded.add(choice.evidence);
    }
  }
  for (const [id, record] of Object.entries(evidence)) {
    if (record.status === 'ready') assert.ok(awarded.has(id), `${id} cannot be discovered.`);
    else assert.ok(!awarded.has(id), `${id} is a draft, not a collectible.`);
  }
});

test('GDD species remain in assigned gates and Kitsune stays unassigned', () => {
  const assignment = {
    Goblin: 'forest', Chupacabra: 'forest', Troll: 'forest', Golem: 'forest', Erlking: 'forest',
    Jiangshi: 'dead', Mermaid: 'sea', Leviathan: 'sea', Kitsune: null,
  };
  for (const [species, region] of Object.entries(assignment)) {
    const entries = Object.values(evidence).filter(record => record.species === species);
    assert.ok(entries.length, `${species} needs an entry or a clearly marked placeholder.`);
    for (const record of entries) assert.equal(record.region, region, `${species} has the wrong gate.`);
  }
});

test('region backgrounds point to existing assets and live scenes', () => {
  function assertAsset(relativePath) {
    if (!relativePath) return;
    const absolutePath = path.resolve(gameDirectory, relativePath);
    assert.ok(absolutePath.startsWith(`${gameDirectory}${path.sep}`), 'Art must stay inside the game.');
    assert.ok(existsSync(absolutePath), `Missing art asset: ${relativePath}`);
  }
  const forestImages = new Set([regions.forest.image, ...Object.values(regions.forest.sceneImages || {})]);
  for (const filename of ['forest.jpg', 'forest-1.jpg', 'forest-2.jpg']) {
    assert.ok(forestImages.has(`assets/${filename}`), `${filename} should still be used in the forest.`);
  }
  for (const [regionId, region] of Object.entries(regions)) {
    assertAsset(region.image);
    for (const [sceneId, relativePath] of Object.entries(region.sceneImages || {})) {
      assert.ok(scenes[sceneId], `${regionId} assigns art to deleted scene ${sceneId}.`);
      assert.equal(scenes[sceneId].region, regionId, `${sceneId} art is attached to the wrong region.`);
      assertAsset(relativePath);
    }
  }
});

test('the exploration story does not retain the old Curator conflict', () => {
  assert.doesNotMatch(JSON.stringify({ scenes, evidence }),
    /curator|clause 19|illegal guild|root covenant|reversible petrification/i);
});

test('creature art uses existing supplied images and live scene IDs', () => {
  for (const [sceneId, portrait] of Object.entries(creatureArt)) {
    assert.ok(scenes[sceneId], `Portrait assigned to missing scene ${sceneId}.`);
    assert.ok(hasText(portrait.alt), `${sceneId} needs descriptive alternative text.`);
    const file = path.resolve(gameDirectory, portrait.image);
    assert.ok(file.startsWith(`${gameDirectory}${path.sep}`));
    assert.ok(existsSync(file), `Missing creature image: ${portrait.image}`);
  }
  assert.equal(creatureArt.goblin_sighting.image, 'assets/goblin.jpg');
  assert.equal(creatureArt.goblin_queen.image, 'assets/goblin-1.jpg');
  assert.equal(creatureArt.chupa_gate.image, 'assets/chupa.jpg');
});

test('styles do not request removed forest layers or the removed cave image', () => {
  for (const filename of ['styles.css', 'data/content-layer.css', 'data/journal-book.css', 'data/atlas.css']) {
    const css = readFileSync(path.join(gameDirectory, filename), 'utf8');
    assert.doesNotMatch(css, /forest-far\.png|forest-near\.png|assets\/cave\.png/);
    for (const [, asset] of css.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)) {
      if (!asset.includes('assets/')) continue;
      assert.ok(existsSync(path.resolve(gameDirectory, path.dirname(filename), asset)), `Missing CSS asset: ${asset}`);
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
      const file = path.resolve(gameDirectory, art.image);
      assert.ok(file.startsWith(`${gameDirectory}${path.sep}`));
      assert.ok(existsSync(file), `Missing journal image: ${art.image}`);
    }
  }
});

test('journal markup provides exactly two pages and accessible book controls', () => {
  const html = readFileSync(path.join(gameDirectory, 'index.html'), 'utf8');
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

test('active game is the atlas, not the archived novel engine', () => {
  const html = readFileSync(path.join(gameDirectory, 'index.html'), 'utf8');
  assert.match(html, /id="atlas" class="screen active"/);
  assert.match(html, /src="atlas\.js"/);
  assert.match(html, /src="data\/research\.js"/);
  assert.doesNotMatch(html, /src="(?:game\.js|data\/dialogue\.js)"|id="dialogue"|id="new-game"/);
});
test('map markers have valid coordinates, known regions, and existing images', () => {
  const map = context.window.MYTHICAL_HUNT_MAP;
  assert.deepEqual(new Set(Object.keys(map.regions)), new Set(['forest', 'dead', 'sea', 'sky', 'fire', 'swamp']));
  assert.deepEqual(new Set(Object.keys(map.creatures)), new Set(Object.values(evidence).map(note => note.species)));
  for (const marker of [...Object.values(map.regions), ...Object.values(map.creatures)]) {
    assert.ok(marker.x >= 0 && marker.x <= 100 && marker.y >= 0 && marker.y <= 100);
    if (marker.image) assert.ok(existsSync(path.resolve(gameDirectory, marker.image)));
  }
});

test('fullscreen map markup contains no surrounding controls or explanatory copy', () => {
  const html = readFileSync(path.join(gameDirectory, 'index.html'), 'utf8');
  const map = html.match(/<main id="game">([\s\S]*?)<\/main>/)[1];
  assert.doesNotMatch(map, /<button|<h[1-6]|atlas-toolbar|atlas-intro|atlas-status|map-controls|map-cartouche/);
  assert.match(map, /id="map-viewport"[^>]*tabindex="0"/);
});
test('all six region pages preserve unfinished lore and valid art references', () => {
  const entries = context.window.MYTHICAL_HUNT_REGION_ENTRIES;
  assert.equal(Object.keys(entries).length, 6);
  for (const entry of Object.values(entries)) {
    assert.ok(regions[entry.region]); assert.equal(entry.kind, 'region');
    if (entry.status === 'draft') assert.equal(entry.description, '');
    else assert.ok(hasText(entry.description));
    for (const image of entry.images) {
      assert.ok(hasText(image.alt) && hasText(image.caption));
      assert.ok(existsSync(path.resolve(gameDirectory, image.image)));
    }
  }
});
test('ready notes have answerable challenges and drafts have no questions', () => {
  const notes = { ...evidence, ...context.window.MYTHICAL_HUNT_REGION_ENTRIES };
  const questions = context.window.MYTHICAL_HUNT_RESEARCH;
  for (const [id, note] of Object.entries(notes)) {
    const question = questions[id];
    if (note.status === 'draft') { assert.equal(question, undefined); continue; }
    assert.ok(question, `Missing question for ${id}`);
    for (const field of ['observation', 'prompt', 'hint']) assert.ok(hasText(question[field]));
    assert.ok(question.options.length >= 2 && question.options.every(hasText));
    assert.equal(new Set(question.options).size, question.options.length);
    assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length);
  }
  assert.ok(Object.keys(questions).every(id => notes[id]?.status === 'ready'));
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = readFileSync(path.join(root, 'data/regions.js'), 'utf8');
const gameHtml = readFileSync(path.join(root, 'index.html'), 'utf8');
const editorHtml = readFileSync(path.join(root, 'map-editor.html'), 'utf8');
const context = vm.createContext({ window: {} });
vm.runInContext(source, context);
vm.runInContext(readFileSync(path.join(root, 'data/map-config.js'), 'utf8'), context);
const helpers = context.window.MYTHICAL_HUNT_MAP_CONFIG;
const plain = value => JSON.parse(JSON.stringify(value));
const mapCopy = () => plain(context.window.MYTHICAL_HUNT_MAP);
const START = '// MAP CONFIG START';
const END = '// MAP CONFIG END';

test('the editor helper exposes only the frozen shared authoring API', () => {
  assert.deepEqual(Object.keys(helpers), ['coordinate', 'pointToPercent', 'serializeMap', 'replaceMapSource', 'previewDocument']);
  assert.equal(Object.isFrozen(helpers), true);
});

test('coordinate normalization keeps finite percentages and clamps only invalid boundaries', () => {
  for (const [input, expected] of [[0, 0], [100, 100], [12.345, 12.345], [-1, 0], [101, 100],
    [NaN, 50], [Infinity, 50], [-Infinity, 50], ['20', 50], [undefined, 50], [null, 50]]) {
    assert.equal(helpers.coordinate(input), expected);
  }
});

test('pointer coordinates use the entire panned map and retain the original grab offset', () => {
  const rect = { left: -300, top: -50, width: 2000, height: 1000 };
  assert.deepEqual(plain(helpers.pointToPercent(700, 450, rect)), { x: 50, y: 50 });
  assert.deepEqual(plain(helpers.pointToPercent(720, 440, rect, 20, -10)), { x: 50, y: 50 });
  assert.deepEqual(plain(helpers.pointToPercent(1120, 640, rect, 20, -10)), { x: 70, y: 70 });
  assert.deepEqual(plain(helpers.pointToPercent(-900, 2000, rect)), { x: 0, y: 100 });
  assert.deepEqual(plain(helpers.pointToPercent(123.46, 987.64, { left: 0, top: 0, width: 1000, height: 1000 })),
    { x: 12.35, y: 98.76 });
});

test('coordinate calculations reject missing or nonpositive map dimensions', () => {
  for (const [width, height] of [[0, 100], [100, 0], [-100, 100], [100, -100], [NaN, 100], [100, NaN]]) {
    assert.throws(() => helpers.pointToPercent(10, 10, { left: 0, top: 0, width, height }), /map has not loaded/);
  }
});

test('serialization round-trips every setting without mutating the editable map', () => {
  const map = mapCopy();
  map.image = 'assets/regions/my-map.png';
  map.imageAlt = 'My map';
  Object.assign(map.regions.forest, { image: 'assets/forest-1.jpg', x: 12.35, y: 98.76 });
  Object.assign(map.creatures.Goblin, { image: 'assets/goblin-2.jpg', x: 0, y: 100 });
  const before = JSON.stringify(map);
  assert.deepEqual(JSON.parse(helpers.serializeMap(map)), map);
  assert.equal(JSON.stringify(map), before);
});

test('serialization prevents closing a preview script without changing the data', () => {
  const map = mapCopy();
  map.imageAlt = 'A </script><script>alert("preview")</script> map\u2028with\u2029lines';
  map.regions.forest.image = 'assets/<test> & "quoted".png';
  const output = helpers.serializeMap(map);
  assert.doesNotMatch(output, /<|\u2028|\u2029/);
  assert.match(output, /\\u003c\/script>/);
  assert.match(output, /\\u2028/);
  assert.match(output, /\\u2029/);
  assert.deepEqual(JSON.parse(output), map);
});

test('serialization rejects malformed map fields, groups, coordinates, and icon paths', () => {
  const invalidEdits = [
    map => { map.image = null; },
    map => { map.imageAlt = 9; },
    map => { delete map.regions; },
    map => { map.creatures = []; },
    map => { map.regions = null; },
    map => { map.creatures.Goblin = null; },
    ...[-1, 101, NaN, Infinity, '20', null, undefined].flatMap(value => [
      map => { map.regions.forest.x = value; },
      map => { map.creatures.Goblin.y = value; },
    ]),
    map => { map.creatures.Goblin.image = 10; },
    map => { map.regions.forest.image = {}; },
  ];
  for (const edit of invalidEdits) {
    const map = mapCopy(); edit(map);
    assert.throws(() => helpers.serializeMap(map), /must be text|Missing .* markers|coordinates must be numbers/);
  }
  assert.throws(() => helpers.serializeMap(null), /must be text/);
  const optionalImage = mapCopy(); delete optionalImage.regions.forest.image;
  assert.doesNotThrow(() => helpers.serializeMap(optionalImage));
});

test('export changes only the marked map block and retains every book page and other setting', () => {
  const map = mapCopy();
  map.image = 'assets/new-map.jpg';
  Object.assign(map.creatures.Goblin, { x: 27.34, y: 61.22, image: 'assets/new-icon.png' });
  const output = helpers.replaceMapSource(source, map);
  assert.equal(output.slice(0, output.indexOf(START)), source.slice(0, source.indexOf(START)));
  assert.equal(output.slice(output.indexOf(END) + END.length), source.slice(source.indexOf(END) + END.length));
  const exported = vm.createContext({ window: {} });
  vm.runInContext(output, exported);
  assert.deepEqual(plain(exported.window.MYTHICAL_HUNT_MAP), map);
  for (const key of Object.keys(context.window).filter(key => !['MYTHICAL_HUNT_MAP', 'MYTHICAL_HUNT_MAP_CONFIG'].includes(key))) {
    assert.deepEqual(plain(exported.window[key]), plain(context.window[key]), `${key} must not change during map export.`);
  }
  assert.equal(helpers.replaceMapSource(output, map), output, 'Repeated export must not duplicate or damage markers.');
});

test('export preserves LF and CRLF files and all source text outside the explicit markers', () => {
  for (const newline of ['\n', '\r\n']) {
    const prefix = `// Keep this leading comment: \u2028${newline}window.other = "unchanged";${newline}`;
    const suffix = `${newline}// Keep book images here.${newline}window.book = ["art.jpg"];${newline}`;
    const original = `${prefix}${START}${newline}window.MYTHICAL_HUNT_MAP = {};${newline}${END}${suffix}`;
    const output = helpers.replaceMapSource(original, mapCopy());
    assert.ok(output.startsWith(prefix + START + newline));
    assert.ok(output.endsWith(END + suffix));
    if (newline === '\r\n') assert.doesNotMatch(output, /(?<!\r)\n/);
    else assert.doesNotMatch(output, /\r/);
  }
});

test('export refuses missing, duplicated, reversed, or unsafe configuration boundaries', () => {
  for (const invalid of [
    '', 'window.MYTHICAL_HUNT_MAP = {};', START, END,
    `${END}\n${START}`, `${START}\n${START}\n${END}`, `${START}\n${END}\n${END}`,
  ]) assert.throws(() => helpers.replaceMapSource(invalid, mapCopy()), /Cannot safely export/);
  const invalidMap = mapCopy(); invalidMap.creatures.Goblin.x = -1;
  assert.throws(() => helpers.replaceMapSource(source, invalidMap), /coordinates must be numbers/);
});

test('the preview overrides map data after regions.js and before the unchanged game renderer', () => {
  const map = mapCopy(); map.imageAlt = 'A </script> test map';
  const preview = helpers.previewDocument(gameHtml, map, 'http://localhost:4178/LMC4730/');
  const override = '<script>window.MYTHICAL_HUNT_MAP = ';
  assert.ok(preview.indexOf('<script src="data/regions.js"></script>') < preview.indexOf(override));
  assert.ok(preview.indexOf(override) < preview.indexOf('<script src="atlas.js"></script>'));
  assert.equal([...preview.matchAll(/<script\b/g)].length, [...gameHtml.matchAll(/<script\b/g)].length + 2);
  const assignment = preview.match(/<script>(window\.MYTHICAL_HUNT_MAP = [\s\S]*?;)<\/script>/)[1];
  const sandbox = vm.createContext({ window: {} }); vm.runInContext(assignment, sandbox);
  assert.deepEqual(plain(sandbox.window.MYTHICAL_HUNT_MAP), map);
  assert.match(preview, /<base href="http:\/\/localhost:4178\/LMC4730\/">/);
  assert.match(preview, /\.map-region,\.creature-pin\{touch-action:none/);
  assert.match(preview, /#archive\{display:none!important\}/);
});

test('preview starts without external fonts and reports DOM readiness before image load', () => {
  const preview = helpers.previewDocument(gameHtml, mapCopy(), 'http://localhost:4178/LMC4730/');
  assert.doesNotMatch(preview, /<link\b[^>]*fonts\.(googleapis|gstatic)\.com/);
  assert.match(gameHtml, /fonts\.googleapis\.com/, 'The game retains its typography');
  const bootstrap = preview.match(/<script>([\s\S]*?)<\/script>/)[1];
  const listeners = new Map(), messages = [];
  vm.runInNewContext(bootstrap, {
    window: { addEventListener: (event, handler) => listeners.set(event, handler) },
    parent: { postMessage: message => messages.push(plain(message)) },
  });
  assert.ok(!listeners.has('load'), 'Readiness must not wait for images or fonts');
  listeners.get('DOMContentLoaded')();
  assert.deepEqual(messages.pop(), { type: 'lmc4730:preview-ready' });
  listeners.get('error')({ target: { tagName: 'SCRIPT', src: 'http://localhost:4178/LMC4730/atlas.js' } });
  assert.match(messages.pop().message, /Could not load .*atlas\.js/);
  listeners.get('error')({ message: 'Renderer failed' });
  assert.deepEqual(messages.pop(), { type: 'lmc4730:preview-error', message: 'Renderer failed' });
  listeners.get('error')({ target: { tagName: 'IMG' } });
  assert.equal(messages.length, 0, 'Missing artwork uses the existing image fallback');
});

test('preview base URLs are attribute-escaped and missing or ambiguous templates fail safely', () => {
  const preview = helpers.previewDocument(gameHtml, mapCopy(), 'http://localhost/map/?a=1&b="<test>');
  assert.match(preview, /<base href="http:\/\/localhost\/map\/\?a=1&amp;b=&quot;&lt;test>">/);
  const anchor = '<script src="data/regions.js"></script>';
  for (const invalid of [gameHtml.replace('<head>', ''), gameHtml.replace(anchor, ''), gameHtml + anchor]) {
    assert.throws(() => helpers.previewDocument(invalid, mapCopy(), '/LMC4730/'), /preview template is unavailable/);
  }
});

test('the separate editor provides labelled keyboard alternatives and an explicit download workflow', () => {
  assert.match(editorHtml, /<iframe\b[^>]*id="editor-preview"[^>]*title="Interactive map preview"/);
  for (const id of ['editor-map-image', 'editor-map-alt', 'editor-target', 'editor-icon-image', 'editor-x', 'editor-y']) {
    assert.ok(editorHtml.includes(`for="${id}"`), `${id} needs a visible label.`);
    assert.ok(editorHtml.includes(`id="${id}"`), `${id} needs an editable control.`);
  }
  for (const axis of ['x', 'y']) {
    assert.match(editorHtml, new RegExp(`<input id="editor-${axis}"[^>]*type="number"[^>]*min="0"[^>]*max="100"[^>]*step="0\\.01"`));
  }
  assert.match(editorHtml, /id="editor-status"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(editorHtml, /id="editor-export"[^>]*>Download regions\.js</);
  assert.match(editorHtml, /id="editor-save"[^>]*>Save now</);
  assert.match(editorHtml, /id="editor-save-status"[^>]*role="status"/);
  assert.doesNotMatch(gameHtml, /<a\b[^>]*href="map-editor\.html"/,
    'The map editor link belongs to the final book page, not the surrounding map interface.');
  assert.match(editorHtml, /<a href="\.\/">Back to map<\/a>/);
  assert.doesNotMatch(gameHtml, /editor-workspace|editor-target/);
});

test('the editor entry point, runtime, and shared data helper are included in the site build', () => {
  const config = readFileSync(path.join(root, '..', 'vite.config.js'), 'utf8');
  assert.ok(config.includes("resolve(__dirname, 'LMC4730/map-editor.html')"));
  assert.ok(config.includes("src: 'LMC4730/map-editor.js'"));
  assert.ok(config.includes("src: 'LMC4730/data/*.js'"));
  const scripts = [...editorHtml.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map(match => match[1]);
  const styles = [...editorHtml.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts, ['data/regions.js', 'data/map-config.js', 'data/map-autosave.js', 'map-editor.js']);
  for (const file of [...scripts, ...styles]) assert.ok(existsSync(path.join(root, file)), `Missing editor asset: ${file}`);
});

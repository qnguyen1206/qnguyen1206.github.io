import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compileStory, loadStory } from '../scripts/story.js';
import { newState, currentNode, advance, goBack, restore, getJournal } from '../scripts/state.js';

const episodes = await Promise.all(['home', 'school', 'identity'].map(name => readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8').then(JSON.parse)));
const research = JSON.parse(await readFile(new URL('../data/research.json', import.meta.url), 'utf8'));
const glossary = JSON.parse(await readFile(new URL('../data/glossary.json', import.meta.url), 'utf8'));
const story = compileStory(episodes, research, glossary);

test('all 19,683 combinations reach an ending with nine choices and three episodes', () => {
  let endings = 0;
  const reached = new Set();
  function walk(id, decisions, episodeIds, ancestors) {
    assert.ok(!ancestors.has(id), `Cycle at ${id}`);
    const node = story.nodes[id];
    assert.ok(node, `Broken link: ${id}`);
    reached.add(id);
    const visited = new Set(ancestors).add(id);
    const covered = new Set(episodeIds).add(node.episodeIndex);
    if (node.ending) {
      assert.equal(decisions, 9);
      assert.equal(covered.size, 3);
      endings++;
      return;
    }
    if (node.choices) node.choices.forEach(choice => walk(choice.next, decisions + 1, covered, visited));
    else walk(node.next, decisions, covered, visited);
  }
  walk(story.start, 0, new Set(), new Set());
  assert.equal(endings, 3 ** 9);
  assert.equal(reached.size, Object.keys(story.nodes).length, 'Unreachable story content');
});

test('all non-English dialogue has an English translation; all choices have different reactions', () => {
  for (const node of Object.values(story.nodes)) {
    if (node.lang && node.lang !== 'en') assert.ok(node.translation?.trim());
    if (node.choices) {
      assert.equal(new Set(node.choices.map(choice => choice.next)).size, node.choices.length);
      assert.equal(new Set(node.choices.map(choice => choice.reflection)).size, node.choices.length);
    }
  }
});

test('save/resume preserves each state, including the ending, on three complete playthroughs', () => {
  for (let branch = 0; branch < 3; branch++) {
    let state = newState(story);
    while (!currentNode(story, state).ending) {
      state = advance(story, state, branch);
      assert.deepEqual(restore(story, JSON.stringify(state)), state);
    }
    assert.equal(getJournal(story, state).length, 9);
    assert.equal(advance(story, state), state, 'Ending cannot advance');
  }
});

test('backtracking removes a discarded decision and replaces its journal entry', () => {
  let state = newState(story);
  while (!currentNode(story, state).choices) state = advance(story, state);
  const choiceState = state;
  assert.equal(advance(story, state), state, 'Cannot skip a decision');
  assert.equal(advance(story, state, 9), state, 'Cannot choose a missing option');
  state = advance(story, state, 0);
  assert.equal(getJournal(story, state)[0].label, currentNode(story, choiceState).choices[0].label);
  state = goBack(state);
  assert.equal(getJournal(story, state).length, 0);
  state = advance(story, state, 2);
  assert.equal(getJournal(story, state).length, 1);
  assert.equal(getJournal(story, state)[0].label, currentNode(story, choiceState).choices[2].label);
  assert.deepEqual(goBack(newState(story)), newState(story));
});

test('corrupt, obsolete, and impossible saves are rejected', () => {
  for (const raw of ['{', 'null', '{}', '[]', JSON.stringify({ version: 2, trail: [story.start] }), JSON.stringify({ version: 1, trail: ['end'] }), JSON.stringify({ version: 1, trail: [story.start, 'end'] }), JSON.stringify({ version: 1, trail: [story.start, '__proto__'] }), JSON.stringify({ version: 1, trail: [story.start, 'removed.line'] })]) assert.equal(restore(story, raw), null);
});

test('editable JSON mistakes produce actionable errors', () => {
  const mutate = callback => { const copy = structuredClone(episodes); callback(copy); return () => compileStory(copy, research, glossary); };
  assert.throws(mutate(data => { data[0].scenes[0].choices[0].reaction = []; }), /No reaction/);
  assert.throws(mutate(data => { delete data[0].scenes[0].lines[2].translation; }), /English translation/);
  assert.throws(mutate(data => { data[0].scenes[1].id = data[0].scenes[0].id; }), /Duplicate scene/);
  assert.throws(mutate(data => { data[0].scenes[0].choices[1].id = data[0].scenes[0].choices[0].id; }), /Duplicate choice/);
  assert.throws(mutate(data => { data[0].scenes[0].choices.pop(); data[0].scenes[0].choices.pop(); }), /two or three/);
});

test('introduction and every bibliography entry are connected to the editable story', () => {
  assert.match(story.introduction.title, /An/);
  assert.deepEqual(story.introduction.characters.map(person => person.name), ['Mom · Mai', 'Jules', 'Minh']);
  const used = new Set(story.scenes.flatMap(scene => scene.note.sources));
  assert.equal(used.size, 8);
  assert.deepEqual([...used].sort(), [...story.sources.keys()].sort());
  for (const scene of story.scenes) for (const id of scene.note.sources) assert.ok(story.sources.has(id));
});

test('invalid introduction and source references fail with useful errors', () => {
  const copy = structuredClone(episodes);
  copy[0].introduction.characters[0].description = '';
  assert.throws(() => compileStory(copy, research, glossary), /introduction character description/);
  const unknown = structuredClone(episodes);
  unknown[0].scenes[0].note.sources = ['nonexistent'];
  assert.throws(() => compileStory(unknown, research, glossary), /unknown research source nonexistent/);
  const unsafe = structuredClone(research);
  unsafe.sources[0].url = 'javascript:alert(1)';
  assert.throws(() => compileStory(episodes, unsafe, glossary), /HTTPS/);
});

test('loader reports missing files and malformed JSON', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 404 }));
  await assert.rejects(loadStory(new URL('https://example.test/data/')), /home.json.*404/);
  globalThis.fetch = async () => ({ ok: true, json: async () => { throw new SyntaxError(); } });
  await assert.rejects(loadStory(new URL('https://example.test/data/')), /not valid JSON/);
});

test('word notes validate editable references and safe source links', () => {
  assert.equal(story.words.size, 12);
  const reachableWords = new Set(story.scenes.flatMap(scene => scene.words || []));
  assert.deepEqual([...reachableWords].sort(), [...story.words.keys()].sort(), 'Every glossary entry is available from a scene');
  assert.deepEqual(story.nodes['school.word.line.0'].words, ['ngai', 'ne']);
  const copy = structuredClone(episodes);
  copy[1].scenes[0].words = ['missing'];
  assert.throws(() => compileStory(copy, research, glossary), /unknown glossary word missing/);
  copy[1].scenes[0].words = ['ngai'];
  copy[1].scenes[0].choices[2].lookup = 'thuong';
  assert.throws(() => compileStory(copy, research, glossary), /lookup must name a word in this scene/);
  const unsafe = structuredClone(glossary);
  unsafe.entries[0].sources[0].url = 'javascript:alert(1)';
  assert.throws(() => compileStory(episodes, research, unsafe), /HTTPS/);
  const duplicate = structuredClone(glossary);
  duplicate.entries.push(duplicate.entries[0]);
  assert.throws(() => compileStory(episodes, research, duplicate), /Duplicate glossary word/);
});

test('loader fetches and compiles the separate glossary JSON', async t => {
  const files = { home: episodes[0], school: episodes[1], identity: episodes[2], research, glossary };
  t.mock.method(globalThis, 'fetch', async url => ({ ok: true, json: async () => files[url.pathname.split('/').at(-1).replace('.json', '')] }));
  const loaded = await loadStory(new URL('https://example.test/data/'));
  assert.equal(loaded.words.get('ngai').term, 'ngại');
  assert.equal(loaded.nodes['identity.feedback.choice'].choices[1].lookup, 'tui_than');
});

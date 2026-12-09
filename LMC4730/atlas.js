// Map -> journal spread -> observation challenge -> saved field note.
// Edit content in data/regions.js, evidence.js, and research.js.
(() => {
  'use strict';
  const regions = window.MYTHICAL_HUNT_REGIONS || {};
  const evidence = window.MYTHICAL_HUNT_EVIDENCE || {};
  const regionEntries = window.MYTHICAL_HUNT_REGION_ENTRIES || {};
  const research = window.MYTHICAL_HUNT_RESEARCH || {};
  const art = window.MYTHICAL_HUNT_JOURNAL_ART || {};
  const map = window.MYTHICAL_HUNT_MAP || { regions: {}, creatures: {} };
  const notes = { ...evidence, ...regionEntries };
  const $ = selector => document.querySelector(selector);
  const hasText = value => typeof value === 'string' && Boolean(value.trim());
  const key = 'mh-field-journal-v1';

  function validQuestion(question) {
    return question && ['observation', 'prompt', 'hint'].every(field => hasText(question[field]))
      && Array.isArray(question.options) && question.options.length >= 2
      && question.options.every(hasText) && new Set(question.options).size === question.options.length
      && Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length;
  }
  const isReady = id => Object.hasOwn(notes, id) && notes[id].status === 'ready'
    && hasText(notes[id].description) && Object.hasOwn(research, id) && validQuestion(research[id]);
  const available = Object.keys(notes).filter(isReady);
  const cleanNotes = list => Array.isArray(list) ? [...new Set(list.filter(isReady))] : [];
  function readSave(storageKey) {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (error) {
      if (!(error instanceof SyntaxError)) $('#save-notice').hidden = false;
      return {};
    }
  }
  const previous = readSave(key);
  // Import earned observations, leaving old expedition/confrontation saves alone.
  const expedition = readSave('mh-field-expedition-v1');
  const journal = {
    found: [...new Set([...cleanNotes(previous.found), ...cleanNotes(expedition.evidence)])],
    expeditions: Number.isSafeInteger(previous.expeditions) && previous.expeditions >= 0 ? previous.expeditions : 0,
  };
  function save() {
    try { localStorage.setItem(key, JSON.stringify(journal)); }
    catch { $('#save-notice').hidden = false; }
  }

  const groups = new Map();
  for (const [id, note] of Object.entries(evidence)) {
    if (!groups.has(note.species)) groups.set(note.species, []);
    groups.get(note.species).push([id, note]);
  }
  const spreads = [{ id: 'legend', kind: 'legend', name: 'Map legend', entries: [], images: [] }];
  const addCreature = (species, entries) => spreads.push({
    id: `species:${species}`, kind: 'species', name: species,
    region: entries[0][1].region, entries, images: art[species] || [],
  });
  for (const region of Object.keys(map.regions)) {
    const entries = Object.entries(regionEntries).filter(([, entry]) => entry.region === region);
    spreads.push({ id: `region:${region}`, kind: 'region', region,
      name: regions[region]?.name || region, entries, images: entries.flatMap(([, entry]) => entry.images || []) });
    for (const [species, entries] of groups) if (entries[0][1].region === region) addCreature(species, entries);
  }
  for (const [species, entries] of groups) if (!Object.hasOwn(map.regions, entries[0][1].region)) addCreature(species, entries);
  spreads.push({ id: 'tools', kind: 'tools', name: 'Map tools', entries: [], images: [] });
  let journalIndex = 0;
  let sheetIndex = 0;
  let pageCounts = { information: 1, images: 1 };
  let flows = {};
  let researchSession = null;
  const markers = new Map();
  const singlePage = window.matchMedia('(max-width: 700px)');

  function element(tag, className = '', text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }
  function progressFor(spread) {
    const ready = spread.entries.filter(([id]) => isReady(id));
    return { total: ready.length, found: ready.filter(([id]) => journal.found.includes(id)).length };
  }
  const isPendingCreature = spread => spread.kind === 'species' && !spread.entries.some(([id]) => isReady(id));
  function updateProgress() {
    $('#map-progress').textContent = `${journal.found.length} / ${available.length} research notes unlocked`;
    for (const spread of spreads) {
      const marker = markers.get(spread.id);
      if (!marker) continue;
      const { total, found } = progressFor(spread);
      const status = total ? `${found} / ${total} researched` : isPendingCreature(spread) ? 'Content coming soon' : 'Research pending';
      marker.status.textContent = spread.region === null ? `Unassigned · ${status}` : status;
      marker.button.classList.toggle('is-complete', total > 0 && found === total);
      marker.button.setAttribute('aria-label', `${spread.name} ${spread.kind === 'region' ? 'region' : 'creature'} — ${status}. Open journal.`);
    }
  }

  function configureMapArtwork() {
    const canvas = $('#world-map');
    const viewport = $('#map-viewport');
    const image = $('#map-image');
    let imageRatio = null;

    function restoreIllustratedMap() {
      imageRatio = null;
      image.hidden = true;
      canvas.dataset.artwork = 'illustrated';
      canvas.style.width = '';
      canvas.style.height = '';
    }
    function resizeArtwork() {
      if (imageRatio === null) return;
      // Preserve the entire image's coordinate system. Overflow can be panned;
      // never crop or stretch the art independently of its percentage markers.
      const width = Math.max(1100, viewport.clientWidth, viewport.clientHeight * imageRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${width / imageRatio}px`;
    }

    restoreIllustratedMap();
    if (!hasText(map.image)) return;
    image.alt = hasText(map.imageAlt) ? map.imageAlt : 'World map of the six Gates';
    image.addEventListener('load', () => {
      if (!(Number.isFinite(image.naturalWidth) && image.naturalWidth > 0
        && Number.isFinite(image.naturalHeight) && image.naturalHeight > 0)) {
        restoreIllustratedMap();
        return;
      }
      imageRatio = image.naturalWidth / image.naturalHeight;
      resizeArtwork();
      canvas.dataset.artwork = 'custom';
      image.hidden = false;
    });
    image.addEventListener('error', restoreIllustratedMap);
    if (window.ResizeObserver) new window.ResizeObserver(resizeArtwork).observe(viewport);
    else window.addEventListener('resize', resizeArtwork);
    image.src = map.image.trim();
  }

  const mapCoordinate = value => Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;
  const pinFor = spread => spread.kind === 'region' ? map.regions[spread.region]
    : spread.kind === 'species' ? map.creatures[spread.name] : null;
  function createIcon(spread) {
    const isRegion = spread.kind === 'region';
    const pin = pinFor(spread) || {};
    const fallback = (isRegion ? pin.symbol : pin.mark) || spread.name.charAt(0);
    const badge = element('span', isRegion ? 'map-region-symbol' : 'creature-medallion', fallback);
    badge.setAttribute('aria-hidden', 'true');
    if (hasText(pin.image)) {
      const image = element('img');
      image.alt = '';
      // Reserve icon dimensions before the full-resolution image loads.
      image.width = 48;
      image.height = 48;
      image.decoding = 'async';
      image.draggable = false;
      badge.classList.add('has-image');
      image.addEventListener('error', () => {
        badge.classList.remove('has-image');
        badge.replaceChildren(element('span', '', fallback));
      }, { once: true });
      image.src = pin.image.trim();
      badge.replaceChildren(image);
    }
    return badge;
  }
  function addPendingLock(button, spread) {
    if (!isPendingCreature(spread)) return;
    const lock = element('span', 'creature-lock');
    lock.setAttribute('aria-hidden', 'true');
    button.classList.add('is-pending');
    button.setAttribute('title', 'Content coming soon');
    button.append(lock);
  }
  function renderMap() {
    $('#map-regions').replaceChildren();
    $('#map-creatures').replaceChildren();
    for (const spread of spreads) {
      const isRegion = spread.kind === 'region';
      const pin = pinFor(spread);
      if (!pin) continue;
      const button = element('button', isRegion ? 'map-region' : 'creature-pin');
      button.type = 'button';
      button.style.left = `${mapCoordinate(pin.x)}%`;
      button.style.top = `${mapCoordinate(pin.y)}%`;
      if (isRegion) button.dataset.region = spread.region;
      else button.dataset.species = spread.name;
      const badge = createIcon(spread);
      // Retain names for assistive technology and the editor's drag controls.
      const label = element('strong', 'sr-only', spread.name);
      const status = element('small', 'sr-only');
      button.append(badge, label, status);
      addPendingLock(button, spread);
      button.addEventListener('click', () => openJournal(spread.id));
      $(isRegion ? '#map-regions' : '#map-creatures').append(button);
      markers.set(spread.id, { button, status });
    }
    updateProgress();
  }

  function showJournalPage(page) {
    $('#journal-book').dataset.mobilePage = page;
    updateJournalNavigation();
  }
  const pageRoot = side => $(side === 'information' ? '#archive-grid' : '#journal-images');
  const paperWidth = root => root.getBoundingClientRect?.().width || root.clientWidth || 0;
  function pageSlots() {
    const slots = [];
    for (let sheet = 0; sheet < Math.max(...Object.values(pageCounts)); sheet++) {
      for (const side of ['information', 'images']) if (sheet < pageCounts[side]) slots.push({ sheet, side });
    }
    return slots;
  }
  function slotIndex(side = $('#journal-book').dataset.mobilePage) {
    return pageSlots().findIndex(slot => slot.sheet === sheetIndex && slot.side === side);
  }
  function wrapPages() {
    flows = {};
    for (const side of ['information', 'images']) {
      const root = pageRoot(side);
      const flow = element('div', 'journal-flow');
      flow.append(...Array.from(root.children));
      root.replaceChildren(flow);
      flows[side] = flow;
    }
  }
  function visibleIn(node, root) {
    if (!node.getClientRects || !root.getBoundingClientRect) return true;
    const box = root.getBoundingClientRect();
    return Array.from(node.getClientRects()).some(rect => rect.width > 0 && rect.height > 0
      && rect.right > box.left + 1 && rect.left < box.right - 1 && rect.bottom > box.top && rect.top < box.bottom);
  }
  function paintPages() {
    const book = $('#journal-book');
    book.classList.remove('is-turning');
    book.dataset.sheet = String(sheetIndex);
    for (const side of ['information', 'images']) {
      const root = pageRoot(side), flow = flows[side];
      if (!flow) continue;
      flow.style.transform = `translateX(${-sheetIndex * (paperWidth(root) + 32)}px)`;
      const visible = sheetIndex < pageCounts[side] && (!singlePage.matches || book.dataset.mobilePage === side);
      flow.inert = !visible;
      flow.setAttribute('aria-hidden', String(!visible));
      for (const child of flow.children) {
        const onPage = visible && visibleIn(child, root);
        child.inert = !onPage;
        child.setAttribute('aria-hidden', String(!onPage));
      }
      // Off-page links and answers must not receive keyboard focus through the clipped paper.
      for (const control of flow.querySelectorAll?.('a, button, input, select, textarea') || []) {
        control.inert = !visible || !visibleIn(control, root);
      }
    }
    updateJournalNavigation();
  }
  function layoutPages() {
    if (!$('#archive').open || !flows.information) return;
    const book = $('#journal-book');
    book.classList.remove('is-turning');
    const side = book.dataset.mobilePage || 'information';
    // Measure both leaves even when a narrow screen displays only one at a time.
    for (const name of ['information', 'images']) {
      book.dataset.mobilePage = name;
      const root = pageRoot(name), flow = flows[name];
      flow.style.transform = 'none';
      if (root.clientWidth > 0 && root.clientHeight > 0) {
        const width = paperWidth(root);
        flow.style.columnWidth = `${width}px`;
        pageCounts[name] = Math.max(1, Math.ceil(((flow.scrollWidth || width) + 32 - 1) / (width + 32)));
      } else pageCounts[name] = 1;
    }
    sheetIndex = Math.min(sheetIndex, Math.max(...Object.values(pageCounts)) - 1);
    book.dataset.mobilePage = sheetIndex < pageCounts[side] ? side : side === 'information' ? 'images' : 'information';
    paintPages();
  }
  function revealPageFor(node, side = 'information') {
    $('#journal-book').classList.remove('is-turning');
    const root = pageRoot(side);
    const rect = node?.getClientRects?.()[0];
    if (rect && root.clientWidth > 0) {
      const width = paperWidth(root);
      const offset = rect.left - root.getBoundingClientRect().left + sheetIndex * (width + 32);
      sheetIndex = Math.max(0, Math.min(pageCounts[side] - 1, Math.floor((offset + 1) / (width + 32))));
    }
    $('#journal-book').dataset.mobilePage = side;
    paintPages();
  }
  function updateJournalNavigation() {
    const book = $('#journal-book');
    const images = singlePage.matches && book.dataset.mobilePage === 'images';
    const slots = pageSlots();
    const current = Math.max(0, slotIndex());
    const spread = spreads[journalIndex];
    const pageName = spread.kind === 'legend' ? (images ? 'Creatures' : 'Regions')
      : spread.kind === 'tools' ? (images ? 'Map tools' : 'Field journal') : (images ? 'Illustrations' : 'Observations');
    const first = singlePage.matches ? current === 0 : sheetIndex === 0;
    const last = singlePage.matches ? current === slots.length - 1 : sheetIndex === Math.max(...Object.values(pageCounts)) - 1;
    $('#journal-prev').disabled = journalIndex === 0 && first;
    $('#journal-next').disabled = journalIndex === spreads.length - 1 && last;
    const numbers = ['information', 'images'].map(side => slots.findIndex(slot => slot.sheet === sheetIndex && slot.side === side) + 1);
    $('#journal-info-number').textContent = numbers[0] ? String(numbers[0]) : '';
    $('#journal-image-number').textContent = numbers[1] ? String(numbers[1]) : '';
    const shown = numbers.filter(Boolean);
    $('#journal-position').textContent = singlePage.matches
      ? `${spread.name} · ${pageName} · Page ${current + 1} of ${slots.length}`
      : `${spread.name} · ${shown.length > 1 ? `Pages ${shown.join('–')}` : `Page ${shown[0]}`} of ${slots.length}`;
    $('#journal-title').textContent = `Field journal — ${spread.name}`;
    const section = spread.kind === 'tools' ? 'tools' : spread.kind === 'species' ? 'creatures'
      : spread.kind === 'region' ? 'regions' : book.dataset.mobilePage === 'images' ? 'creatures' : 'regions';
    for (const name of ['regions', 'creatures', 'tools']) $('#journal-' + name).setAttribute('aria-current', section === name ? 'page' : 'false');
    if (document.activeElement === $('#journal-prev') && $('#journal-prev').disabled) $('#journal-next').focus();
    if (document.activeElement === $('#journal-next') && $('#journal-next').disabled) $('#journal-prev').focus();
  }
  function animateSpread(direction = 1) {
    const book = $('#journal-book');
    book.classList.remove('is-turning');
    book.dataset.turn = direction < 0 ? 'backward' : 'forward';
    // Restart the paper animation, including consecutive turns in the same direction.
    void book.offsetWidth;
    book.classList.add('is-turning');
  }
  function openJournal(id = spreads[journalIndex]?.id, side = 'information', direction = 1) {
    const index = spreads.findIndex(spread => spread.id === id);
    if (index < 0) return;
    journalIndex = index;
    sheetIndex = 0;
    pageCounts = { information: 1, images: 1 };
    researchSession = null;
    $('#journal-book').dataset.mobilePage = side;
    if (!$('#archive').open) $('#archive').showModal();
    renderJournal();
    animateSpread(direction);
  }
  function turnJournal(direction) {
    if (!$('#archive').open || (direction !== -1 && direction !== 1)) return;
    const slots = pageSlots();
    const next = singlePage.matches ? slotIndex() + direction : sheetIndex + direction;
    const count = singlePage.matches ? slots.length : Math.max(...Object.values(pageCounts));
    if (next >= 0 && next < count) {
      sheetIndex = singlePage.matches ? slots[next].sheet : next;
      if (singlePage.matches) $('#journal-book').dataset.mobilePage = slots[next].side;
      paintPages();
      animateSpread(direction);
      return;
    }
    const index = journalIndex + direction;
    if (index < 0 || index >= spreads.length) return;
    openJournal(spreads[index].id, direction < 0 ? 'images' : 'information', direction);
    if (direction < 0) {
      const last = pageSlots().at(-1);
      sheetIndex = last.sheet;
      $('#journal-book').dataset.mobilePage = last.side;
      paintPages();
    }
  }
  function renderJournal() {
    const spread = spreads[journalIndex];
    if (!spread) return;
    const isLegend = spread.kind === 'legend';
    const isTools = spread.kind === 'tools';
    updateProgress();
    $('#journal-info-eyebrow').textContent = isLegend ? 'MAP LEGEND' : isTools ? 'END OF THE BOOK' : 'FIELD OBSERVATIONS';
    $('#journal-species-name').textContent = isLegend ? 'Regions' : isTools ? 'Field journal' : spread.name;
    $('#journal-region').hidden = isLegend || isTools;
    $('#journal-region').textContent = spread.kind === 'region' ? 'REGION RESEARCH' : regions[spread.region]?.name || 'Region not yet assigned';
    $('#journal-image-eyebrow').textContent = isLegend ? 'MAP LEGEND' : isTools ? 'ATLAS' : 'ILLUSTRATION PLATES';
    $('#journal-image-title').textContent = isLegend ? 'Creatures' : isTools ? 'Map tools' : 'Visual references';
    $('#journal-image-subtitle').hidden = isLegend || isTools;
    $('#journal-image-page').setAttribute('aria-label', isLegend ? 'Creature map legend' : isTools ? 'Map tools' : 'Region or creature images');
    $('#journal-images').setAttribute('aria-label', isLegend ? 'Creature icons and names' : isTools ? 'Map tools' : 'Reference image collection');
    $('#archive-grid').setAttribute('aria-label', isLegend ? 'Region icons and names' : 'Information and research challenges');
    $('#journal-book').dataset.entry = spread.id;
    const grid = $('#archive-grid');
    grid.replaceChildren();
    if (isLegend) renderLegend();
    for (const [id, note] of spread.entries) {
      const found = journal.found.includes(id);
      const pending = !isReady(id);
      const card = element('article', `archive-entry ${pending ? 'pending' : found ? 'recorded' : 'locked'}`);
      card.dataset.evidence = id;
      const title = element('h4', '', note.title);
      const label = element('small', '', `${note.kind.toUpperCase()} · ${pending ? 'RESEARCH PENDING' : found ? 'UNLOCKED' : 'LOCKED'}`);
      const description = element('p', '', pending
        ? 'This entry is reserved for future research. Information and questions will be added when they are ready.'
        : found ? note.description : 'Study an observation and answer its research question to unlock this note.');
      card.append(title, label, description);
      if (!pending && !found) {
        const start = element('button', 'research-start', 'Research this note');
        start.dataset.research = id;
        start.setAttribute('aria-label', `Research this note: ${note.title}`);
        start.addEventListener('click', () => startResearch(id));
        card.append(start);
      }
      grid.append(card);
    }
    if (isTools) renderTools();
    else if (!isLegend) {
      if (!spread.entries.length) grid.append(element('p', '', 'Research notes will be added here.'));
      renderImages(spread);
    }
    wrapPages();
    layoutPages();
  }
  function renderLegend() {
    const gallery = $('#journal-images');
    gallery.replaceChildren();
    gallery.dataset.count = '0';
    $('#journal-image-credits').hidden = true;
    $('#journal-image-credits').textContent = '';
    for (const spread of spreads) {
      if (!['region', 'species'].includes(spread.kind)) continue;
      const entry = element('button', 'legend-entry');
      entry.type = 'button';
      entry.dataset.entry = spread.id;
      entry.append(createIcon(spread), element('span', 'legend-name', spread.name));
      addPendingLock(entry, spread);
      entry.setAttribute('aria-label', `${spread.name}${isPendingCreature(spread) ? ' — Content coming soon' : ''}. Open journal entry.`);
      entry.addEventListener('click', () => {
        openJournal(spread.id);
        $('#archive-grid').focus({ preventScroll: true });
      });
      $(spread.kind === 'region' ? '#archive-grid' : '#journal-images').append(entry);
    }
    gallery.scrollTop = 0;
  }
  function renderTools() {
    $('#archive-grid').append(element('p', '', `${journal.found.length} of ${available.length} research notes recorded.`));
    const gallery = $('#journal-images');
    gallery.replaceChildren();
    gallery.dataset.count = '0';
    $('#journal-image-credits').hidden = true;
    const tools = element('div', 'journal-tools');
    const link = element('a', 'journal-editor-link', 'Edit map');
    link.href = 'map-editor.html';
    tools.append(link);
    gallery.append(tools);
  }
  function renderImages(spread) {
    const gallery = $('#journal-images');
    gallery.replaceChildren();
    const images = (Array.isArray(spread.images) ? spread.images : []).filter(item => hasText(item?.image));
    gallery.dataset.count = String(images.length);
    const credits = $('#journal-image-credits');
    credits.hidden = !images.length;
    credits.textContent = images.length ? 'Project-supplied reference art; no open-license claim.' : '';
    if (images.some(item => item.image === 'assets/goblin.jpg')) credits.textContent += ' Goblin portrait retains its Adobe Stock watermark.';
    for (const art of images) {
      const figure = element('figure', 'journal-figure');
      figure.setAttribute('title', `Source: ${art.image}`);
      const image = element('img');
      image.alt = art.alt || `${spread.name} reference illustration`;
      image.loading = 'lazy';
      image.decoding = 'async';
      const caption = element('figcaption', '', art.caption || image.alt);
      image.addEventListener('error', () => figure.replaceChildren(element('p', 'journal-missing-image', 'Image unavailable. Check its path in data/regions.js.'), caption), { once: true });
      image.src = art.image;
      figure.append(image, caption);
      gallery.append(figure);
    }
    if (!images.length) {
      const placeholder = element('div', 'journal-empty-art');
      placeholder.append(element('span', '', 'An illustration belongs here'), element('p', '', `This page is reserved for ${spread.name} images. Add artwork in data/regions.js when it is ready.`));
      gallery.append(placeholder);
    }
    gallery.scrollTop = 0;
  }

  function startResearch(id) {
    const spread = spreads[journalIndex];
    if (!$('#archive').open || !isReady(id) || journal.found.includes(id) || !spread.entries.some(([noteId]) => noteId === id)) return;
    const question = research[id];
    const session = { id, selected: null, solved: false };
    researchSession = session;
    showJournalPage('information');
    const grid = $('#archive-grid');
    const form = element('form', 'research-panel');
    form.id = 'research-panel';
    const observation = element('div', 'research-observation');
    observation.append(element('p', 'research-eyebrow', 'STUDY THE OBSERVATION'), element('p', '', question.observation));
    const prompt = element('h4', 'research-question', question.prompt);
    prompt.id = 'research-question';
    const answers = element('fieldset', 'research-answers');
    answers.append(element('legend', 'sr-only', 'Choose the conclusion supported by the observation'));
    const inputs = [];
    for (const [index, option] of question.options.entries()) {
      const label = element('label', 'research-answer');
      const input = element('input');
      input.type = 'radio';
      input.name = 'research-answer';
      input.value = String(index);
      input.addEventListener('change', () => { session.selected = index; });
      inputs.push(input);
      label.append(input, element('span', '', option));
      answers.append(label);
    }
    const feedback = element('p');
    feedback.id = 'research-feedback';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');
    const submit = element('button', '', 'Check answer');
    submit.id = 'research-submit';
    submit.type = 'submit';
    const back = element('button', '', 'Back to this entry');
    back.id = 'research-back';
    back.type = 'button';
    back.addEventListener('click', () => {
      researchSession = null;
      renderJournal();
      const card = Array.from(flows.information.children).find(node => node.dataset.evidence === id);
      revealPageFor(card);
      grid.focus({ preventScroll: true });
    });
    form.append(observation, prompt, answers, feedback, submit, back);
    form.setAttribute('aria-labelledby', 'research-question');
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!$('#archive').open || researchSession !== session || session.solved || !isReady(id)) return;
      if (session.selected === null) {
        feedback.className = 'retry';
        feedback.textContent = 'Choose an answer first. Take as much time as you need.';
      } else if (session.selected !== question.answer) {
        feedback.className = 'retry';
        feedback.textContent = `Not quite — this note is still locked. ${question.hint} You can try again.`;
        submit.textContent = 'Try this answer';
      } else {
        session.solved = true;
        if (!journal.found.includes(id)) journal.found.push(id);
        save();
        updateProgress();
        feedback.className = 'success';
        feedback.textContent = `Research complete — ${notes[id].title} unlocked. ${notes[id].description}`;
        submit.disabled = true;
        submit.textContent = 'Note unlocked';
        inputs.forEach(input => { input.disabled = true; });
        back.textContent = 'Read the unlocked note';
      }
      layoutPages();
      revealPageFor(feedback);
    });
    sheetIndex = 0;
    flows.information.replaceChildren(form);
    layoutPages();
    grid.focus({ preventScroll: true });
  }

  $('#map-legend').addEventListener('click', () => openJournal('legend'));
  $('#journal-regions').addEventListener('click', () => openJournal('legend', 'information', -1));
  $('#journal-creatures').addEventListener('click', () => openJournal('legend', 'images', -1));
  $('#journal-tools').addEventListener('click', () => openJournal('tools', 'images'));
  $('#journal-prev').addEventListener('click', () => turnJournal(-1));
  $('#journal-next').addEventListener('click', () => turnJournal(1));
  singlePage.addEventListener('change', () => {
    if (singlePage.matches && document.activeElement?.closest('#journal-image-page')) showJournalPage('images');
    layoutPages();
  });
  window.addEventListener('resize', layoutPages);
  document.fonts?.ready.then(layoutPages);
  let backdropPress = false;
  $('#archive').addEventListener('pointerdown', event => { backdropPress = event.target === $('#archive'); });
  $('#archive').addEventListener('click', event => {
    if (backdropPress && event.target === $('#archive')) $('#archive').close();
    backdropPress = false;
  });
  $('#archive').addEventListener('close', () => { researchSession = null; backdropPress = false; });
  $('#world-map').addEventListener('click', event => {
    // These outlines belong only to the built-in map. Region icons still open
    // their pages when a custom map image replaces the original geography.
    if ($('#world-map').dataset.artwork === 'custom') return;
    const region = event.target.closest('[data-region-shape]')?.dataset.regionShape;
    if (region && Object.hasOwn(map.regions, region)) openJournal(`region:${region}`);
  });
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $('#' + button.dataset.close).close()));
  document.addEventListener('keydown', event => {
    // Radio buttons retain native arrow-key behavior while answering.
    if (!$('#archive').open || researchSession || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      turnJournal(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  configureMapArtwork();
  renderMap();
})();

# Map, journal, and research content

The game is one fullscreen world map. Clicking a region or creature opens its
journal entry: information on the left and images on the right.
Map icons have no nameplates. Creature icons have circular borders; region
icons have no frames. **Map legend** opens the
book's first section, with region icons and names on the left and creatures on
the right. Each legend entry opens its journal entry. The **Regions** and
**Creatures** bookmarks along the top jump to their respective indexes from
anywhere in the book. The legend uses the current map icon data.
Creatures with no ready research notes show a small lock on the map and in the
legend. It disappears when at least one note has its description, valid research
question, and `ready` status. Their journal pages and editor markers still open.
A research question unlocks one information note at a time. Wrong answers keep
the note locked and give a hint; retries are unlimited. Draft notes never count
toward completion. Correct answers and existing journal discoveries are saved.

The journal appears as just an open book. Turn pages using its bottom corners
or the keyboard arrow keys. Close with the small mark in its upper corner,
Escape, or a click outside the book. Long notes and image collections continue
onto additional pages; turn through those pages before moving to the next
entry. Page contents do not scroll. On phones, each turn displays one page;
swipe the map to reach other markers. Page turns animate unless the device's
reduced-motion setting is enabled.

## Drag-and-drop map editor

Open the book and select its **Map tools** bookmark, then click **Edit map**
on the final page. The editor opens as a normal page on the same website,
including GitHub Pages. Use **Back to map** to return. No separate editor
server or special port is needed.

On GitHub Pages, use **Download regions.js** when finished and replace the
project's `LMC4730/data/regions.js` with the download before publishing.
When using the local development server, edits save to that file automatically.

1. Put the map and icon files inside `LMC4730/assets` first.
2. Enter the map image path, such as `assets/regions/my-map.jpg`, and a short
   description. Leave the path blank to keep the original map.
3. Select a region or creature, then enter its icon image path. These paths
   are relative to `LMC4730/index.html`, just like the data-file examples below.
   Finish editing a field (Tab or click outside it), or use **Apply image
   changes**, to refresh the artwork and save it.
4. Drag an icon to place it. For precise positioning, use the X and Y fields.
   Coordinates are percentages of the entire map, not the preview window.
   Scroll or swipe the preview to reach other parts of the map.
5. Wait for **Saved** in the save status. On the local development server,
   positions save automatically after dropping an icon or pausing X/Y edits.
   **Save now** can also save immediately or retry a failed save.
6. The running game refreshes to show the new layout. The editor stays open.

Local saving updates only the map block in `LMC4730/data/regions.js`. All book
images, region information, and other file content are preserved. Before each
change, the previous file is saved as `LMC4730/data/regions.js.bak` (a rolling
one-save backup, ignored by Git). Copy that backup over `regions.js` if you need
to recover the previous version. No image files are uploaded or modified.

**Restore opening layout** restores the map settings this tab originally
loaded, with confirmation, and saves that restoration locally too. Research
progress is separate from map editing. If another tab or the IDE changes the
map block, saving pauses with a conflict message instead of overwriting it.
Download a copy of your unsaved layout before reloading to resolve a conflict.
Wait for confirmation before closing; failed saves retain your draft in the tab.

On a published site or `npm run preview`, direct file saving is unavailable.
Use **Download regions.js**, replace `LMC4730/data/regions.js` with the downloaded
file, then refresh/rebuild. The local save endpoint is not included in the
production site and accepts writes only from the same local development origin.

Book pictures remain in `regions.js`: section 3 for creatures and section 4
for regions. Changing an icon in the editor does not change its book pictures.
The following guide covers these image lists and direct data-file editing.

## Quick guide: map, icons, and book images

All four settings are in `LMC4730/data/regions.js`, in numbered sections.
Put your image files in `LMC4730/assets` or a folder inside it, then edit the
matching setting and refresh the game. All assets are copied into the build.
Paths are relative to `LMC4730/index.html`: use `assets/regions/my-map.jpg`,
not `../assets/...` or a Windows path. Match the filename's capitalization.

| What you want to change | Where to edit in `regions.js` |
| --- | --- |
| Whole map image | Section 1: `MYTHICAL_HUNT_MAP.image` |
| Region icon image and position | Section 1: `MYTHICAL_HUNT_MAP.regions.forest` (or another region) |
| Creature icon image and position | Section 1: `MYTHICAL_HUNT_MAP.creatures.Goblin` (or another species) |
| Region display name | Section 2: `MYTHICAL_HUNT_REGIONS.forest.name` |
| Creature images inside the book | Section 3: `MYTHICAL_HUNT_JOURNAL_ART.Goblin` |
| Region images inside the book | Section 4: `MYTHICAL_HUNT_REGION_ENTRIES.region_forest.images` |

These are independent: replacing the map image does not replace icons or book
images, and replacing an icon does not replace its creature's book pictures.
Use the existing entries; do not paste a second copy of a whole data object.

Map icons display at 48 × 48 px, including in the editor preview. Region images
fit within that space; creature images fill a circle with a centered crop.
You can supply 1024 × 1024 images directly; the original files stay intact.

### 1. Replace the world map

Put your map file at `LMC4730/assets/regions/my-map.jpg`. At the top of
`MYTHICAL_HUNT_MAP`, replace these two settings:

```js
image: "assets/regions/my-map.jpg",
imageAlt: "Describe your world map",
```

The custom image keeps its proportions and fills the screen. If the map and
screen have different shapes, pan to reach the rest of the image; the source
is never stretched or permanently cropped. Coordinates remain attached to the
same points on the image when the screen changes size. Use a reasonably sized
image to keep loading fast.

An empty `image: ""` or a failed image load falls back to the built-in map.
On a custom map, region icons open their pages. The built-in map's invisible
land shapes are disabled, so they cannot open the wrong region over your art.

### 2. Replace and position a map icon

For a creature, edit its existing entry in `MYTHICAL_HUNT_MAP.creatures`:

```js
Goblin: {
  image: "assets/goblin-icon.png",
  x: 25,
  y: 40,
  mark: "G",
},
```

For a region, edit its entry in `MYTHICAL_HUNT_MAP.regions`:

```js
forest: {
  image: "assets/regions/forest-icon.png",
  x: 30,
  y: 15,
  symbol: "♧",
},
```

The example icon files must be added before using those paths. An empty or
broken icon image displays the fallback `mark` (creature) or `symbol` (region).

- `x` and `y` are percentages from `0` to `100` of the entire map, not the
  visible portion of the screen. Larger `x` moves right; larger `y` moves down.
- `x: 50, y: 50` places the icon's center at map center.
- Keep some margin from the edges; a centered marker at `0` or `100` can clip.
- For a specific image pixel: `x = pixelX / imageWidth * 100` and
  `y = pixelY / imageHeight * 100`. Measure from the image's top-left corner.
- Moving a creature's icon does not change its assigned region. Assignments
  remain in `evidence.js`.

### 3. Replace pictures inside the book

Change a creature's image list in section 3, or a region's `images` list in
section 4. Each picture has `image`, `alt`, and `caption`. Add more objects to
show more pictures; use an empty list `[]` to reserve the illustration page.
The next two sections show examples.

## Region book images

In `../../data/regions.js`, find the region's entry under
`MYTHICAL_HUNT_REGION_ENTRIES` and add an object to its `images` list:

```js
images: [
  {
    image: "assets/regions/tree_of_life.jpg",
    alt: "Tree of Life regional map",
    caption: "Tree of Life — regional reference",
  },
  {
    image: "assets/forest.jpg",
    alt: "Sunlight among tall forest trees",
    caption: "Forest — environment reference",
  },
],
```

The Tree of Life currently uses `assets/regions/tree_of_life.jpg` and
`assets/forest.jpg`. Additional supplied images, including `assets/forest-1.jpg`
and `assets/forest-2.jpg`, are kept for future use. To display them, add them to
a region's `images` list. An empty list reserves the image page for later.

Do not add `image` to `MYTHICAL_HUNT_REGIONS.forest`: that section only controls
names. Region map icons belong in `MYTHICAL_HUNT_MAP.regions.forest.image`,
while region book pictures belong in the `images` list shown above.

## Creature book images

Edit each species' list under `MYTHICAL_HUNT_JOURNAL_ART` in
`../../data/regions.js`. Keys must match the `species` names in `evidence.js`.
For example:

```js
Troll: [
  {
    image: "assets/troll.jpg",
    alt: "Describe your Troll image",
    caption: "Troll reference",
  },
],
```

Goblin uses `goblin.jpg`, `goblin-1.jpg`, and `goblin-2.jpg`; Chupacabra uses
`chupa.jpg`. Other species have empty lists ready for artwork. Images are shown
whole without removing source markings. Attribution is printed on the image
page; source paths appear on hover. Browsing art does not unlock information.

Changing these book pictures never changes a creature's map icon. Edit that
separately in section 1 as shown in the quick guide.

## Information and research questions

There are currently 10 challenges: seven Goblin observations and three region
assignment notes (Tree of Life, Realm of the Dead, Deep Sea). Other species and
the other three region descriptions remain drafts until you write them.
Kitsune has no assigned region; sky, fire, and swamp species are intentionally
unassigned. The map and journal preserve those gaps rather than invent lore.

To finish a draft:

1. Write its `description` in `evidence.js` for a creature or
   `MYTHICAL_HUNT_REGION_ENTRIES` in `regions.js` for a region.
2. Add a question with the exact same note ID in `research.js`, such as
   `goblin_species` or `region_sky`.
3. Provide an `observation`, `prompt`, at least two distinct `options`, the
   correct `answer` index, and a retry `hint`. The answer index starts at zero:
   `0` means the first choice.
4. Change the note's `status` from `"draft"` to `"ready"`.

A ready note without a valid question still appears as pending. A question
unlocks only its matching note, not the entire creature or region.

## Other files

- `../../data/evidence.js`: creature identification and habit descriptions.
- `../../data/research.js`: observations, questions, choices, correct answers,
  and retry hints for each unlockable note.
- `../../atlas.js`: map interactions, book navigation, quizzes, and saving.
- `../../map-editor.html` and `../../map-editor.js`: the separate drag-and-drop
  editor and downloadable map configuration.
- `../../data/map-config.js`: shared map-image sizing and configuration helpers.
- `../../styles.css`: shared page defaults and typography.
- `../../data/atlas.css`: map and research challenge styling.
- `../../data/journal-book.css`: book layout, colors, and page controls.
- `../../data/map-editor.css`: authoring-page layout and controls.

The earlier scene engine, dialogue file, and scene-only styles were removed.
Their previous versions remain recoverable from Git history; they are not
inputs to the current game.

Run `npm run test:lmc4730` from the repository root to check map and journal
data, research questions, image paths, and gameplay behavior.

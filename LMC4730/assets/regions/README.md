# Map, journal, and research content

The active game is now one world map. Clicking a region or creature opens its
two-page journal spread. A research question unlocks one information note at a
time. Wrong answers keep the note locked and give a hint; retries are unlimited.
Existing journal discoveries are preserved. Drafts never count as completion.

The map fills the viewport with only region labels and creature markers. The
journal appears as just an open book, without a toolbar or surrounding panel.
Turn pages using its bottom corners or the keyboard arrow keys. Close with the
small mark in its upper corner, Escape, or a click outside the book. Artwork
attribution is printed on the illustration page; source paths appear on hover.

## What to edit now

- `../../data/regions.js`: map marker positions (`MYTHICAL_HUNT_MAP`), creature
  images (`MYTHICAL_HUNT_JOURNAL_ART`), and region notes/images
  (`MYTHICAL_HUNT_REGION_ENTRIES`). Coordinates are percentages on a schematic,
  not canonical world geography. Letter medallions are placeholders for art.
- `../../data/evidence.js`: creature identification and habit descriptions.
- `../../data/research.js`: the clue, question, choices, correct answer, and retry
  hint for each unlockable note. `answer` is zero-based: 0 = first choice.
- `../../atlas.js`: active map, book navigation, quizzes, and progress saving.
- `../../data/atlas.css`: map and quiz styling. `journal-book.css`: book styling.

To add research, write the note, add a question with the exact same note ID in
`research.js`, then set the note's status to `"ready"`. A ready note without a
valid question still displays as pending. Region notes use IDs such as
`region_forest`; creature notes use IDs such as `goblin_species`.

There are currently 10 challenges: seven Goblin observations plus three region
assignment notes (Tree of Life, Realm of the Dead, Deep Sea). Other species and
the other three region descriptions remain drafts until you write them.

Each of the six regions and nine creatures has two numbered pages. Browsing art
does not unlock research. On phones, turn from the information page to the image
page before continuing to the next entry. Swipe the map to reach other markers.
A correct answer and its unlocked note persist on reload.

The earlier `game.js` and `data/dialogue.js` are kept as unused reference files;
they are no longer loaded by the website. The notes below about scene backgrounds
describe that archived version, not active map navigation.

## Region images

Place your region images in this folder. Suggested names:

- `warden-base.jpg`
- `tree_of_life.jpg`
- `root-mine.jpg`
- `realm-of-the-dead.jpg`
- `deep-sea.jpg`
- `castle-in-the-sky.jpg`
- `land-of-fire.jpg`
- `mummelseekonig-swamp.jpg`

After adding an image, open `../../data/regions.js` and set its path, for example:

`forest: { name: "Tree of Life", image: "assets/regions/tree_of_life.jpg" }`

The current forest setup in `../../data/regions.js` uses:

- `assets/forest.jpg`: sunlit forest clearings and daylight shelter observations.
- `assets/forest-1.jpg`: dense woodland for creature encounters.
- `assets/forest-2.jpg`: the Goblin trail and identification observation.
- `assets/regions/tree_of_life.jpg`: the Tree of Life field maps.

Change `forest.image` for the default story background, or a path under
`forest.sceneImages` for one particular scene. Scene IDs match `dialogue.js`.
Use `forest.imagePositions` to adjust a photo's crop (for example, `center bottom`).
The title and ending use `forest.jpg`, selected in `../../data/content-layer.css`.
All files in `LMC4730/assets` are copied into the production build automatically.

## Story and field notes

Creature portraits are configured by scene under `MYTHICAL_HUNT_CREATURE_ART`
in `../../data/regions.js`: `goblin.jpg` for individual observations,
`goblin-1.jpg` for underground groups, and `chupa.jpg` for the Chupacabra page.
These illustrations do not unlock unfinished evidence. They are displayed whole,
without cropping or removing source markings.

## Field journal book

Each creature has exactly two numbered pages: information and habits on the left,
illustrations on the right. Previous/Next or the creature selector changes the
spread. On narrow screens, Information/Images switches between its two pages.
Long notes scroll within their page; the book controls stay in place.

Edit `MYTHICAL_HUNT_JOURNAL_ART` at the bottom of `../../data/regions.js` to
change the journal's images, independently of scene portraits. Each species name
matches `species` in `../../data/evidence.js`. Add objects with `image`, `alt`,
and `caption` inside its list. Example:

```js
Troll: [
  { image: "assets/troll.jpg", alt: "Describe your Troll image", caption: "Troll reference" },
],
```

An empty list keeps the image page reserved for later. Adding art does not record
evidence. Goblin currently uses `goblin.jpg`, `goblin-1.jpg`, and `goblin-2.jpg`;
Chupacabra uses `chupa.jpg`. The left page still reads from `evidence.js`, preserving
recorded, not-yet-recorded, and draft notes. Species order follows that file.

Book layout and colors are in `../../data/journal-book.css`.

- Edit every scene's narration, speakers, choices, and destinations in `../../data/dialogue.js`.
- Edit species descriptions and habits in `../../data/evidence.js`.
- Non-Goblin entries have a blank description and `status: "draft"`. They are visible as notes pending, not collectible evidence.
- To finish one: write the observation scene, fill the evidence description, change its status to `"ready"`, and add its evidence ID to a record choice. See the Goblin scenes as examples.
- Keep the `next` destination on that choice so the player can return and keep exploring. Kitsune has no assigned region until you choose one; sky, fire, and swamp species are intentionally unassigned.

Run `npm run test:lmc4730` from the repository root to check routes, evidence IDs, and image paths.

This version uses new field-journal saves. The older story's saves are left untouched but are not imported, because those clues do not describe species or habits.


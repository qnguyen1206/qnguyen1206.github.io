// REGION AND CREATURE ART
// Active map: MYTHICAL_HUNT_MAP below. Region book pages: MYTHICAL_HUNT_REGION_ENTRIES.
// The scene-specific artwork is retained for the archived dialogue, not the map.
// Put image files in LMC4730/assets (or assets/regions), then set their paths below.
// Paths are relative to LMC4730/index.html, not to this data file.
// Leave image as an empty string to keep the game's current illustrated background.
window.MYTHICAL_HUNT_REGIONS = {
  base:   { name: "Warden Base / Gate Nexus", image: "" },
  forest: {
    name: "Tree of Life",

    // Sunlit forest: default for forest clearings and shelter observations.
    image: "assets/forest.jpg",

    // Keep the trail visible when this portrait photo fills a wide screen.
    imagePositions: {
      "assets/forest-2.jpg": "center bottom"
    },

    // Each scene keeps the same background through dialogue and on replay.
    // A scene not listed here uses the default image above.
    sceneImages: {
      // The Tree of Life overview / search-zone map.
      tree_regions: "assets/regions/tree_of_life.jpg",

      // Forest paths and species identification.
      forest: "assets/forest-2.jpg",
      goblin_sighting: "assets/forest-2.jpg",

      // Dense woodland: Goblin observation sites and future species entries.
      goblin_group: "assets/forest-1.jpg",
      goblin_cap: "assets/forest-1.jpg",
      goblin_shapeshift: "assets/forest-1.jpg",
      chupa_gate: "assets/forest-1.jpg",
      troll_gate: "assets/forest-1.jpg",
      golem_gate: "assets/forest-1.jpg",
      erlking_gate: "assets/forest-1.jpg"
    }
  },
  cave:   { name: "Root-Mine",                image: "" },
  dead:   { name: "Realm of the Dead",        image: "" },
  sea:    { name: "The Deep Sea",             image: "" },
  sky:    { name: "Castle in the Sky",        image: "" },
  fire:   { name: "The Land of Fire",         image: "" },
  swamp:  { name: "Mummelseekonig Swamp",     image: "" }
};

// CREATURE ILLUSTRATIONS
// Match the scene IDs in dialogue.js. These are portraits, not backgrounds.
// Change `image` to replace the illustration; `alt` describes it accessibly.
// Adding art does not unlock draft species evidence or change the story.
window.MYTHICAL_HUNT_CREATURE_ART = {
  goblin_sighting: {
    image: "assets/goblin.jpg",
    alt: "An individual Goblin in a forest",
  },
  goblin_group: {
    image: "assets/goblin-1.jpg",
    alt: "A gathering of Goblins in an underground hall",
  },
  goblin_cap: {
    image: "assets/goblin.jpg",
    alt: "Goblin species reference illustration",
  },
  goblin_shelter: {
    image: "assets/goblin-1.jpg",
    alt: "Goblins gathered in their underground home",
  },
  goblin_shapeshift: {
    image: "assets/goblin.jpg",
    alt: "Goblin species reference illustration",
  },
  goblin_mining: {
    image: "assets/goblin-1.jpg",
    alt: "An underground Goblin gathering",
  },
  goblin_queen: {
    image: "assets/goblin-1.jpg",
    alt: "Goblins gathered around an underground throne",
  },
  chupa_gate: {
    image: "assets/chupa.jpg",
    alt: "Chupacabra reference illustration with a row of spines along its back",
  },
};

// FIELD JOURNAL — RIGHT-HAND IMAGE PAGES
// Each species has two pages: notes from evidence.js on the left, art here on
// the right. Keys must exactly match the `species` names in evidence.js.
// Add as many images as needed inside the creature's [ ... ] list:
//   { image: "assets/your-image.jpg", alt: "Describe the image", caption: "Your caption" },
// Paths are relative to LMC4730/index.html. Images stay whole, without cropping.
// An empty list [] leaves a reserved illustration page for you to fill later.
// Art is visible as reference material; it never unlocks evidence or adds lore.
window.MYTHICAL_HUNT_JOURNAL_ART = {
  Goblin: [
    {
      image: "assets/goblin.jpg",
      alt: "An individual Goblin in a forest",
      caption: "Goblin — individual reference",
    },
    {
      image: "assets/goblin-1.jpg",
      alt: "A gathering of Goblins in an underground hall",
      caption: "Goblin — underground gathering",
    },
    {
      image: "assets/goblin-2.jpg",
      alt: "A seated Goblin wearing a red cap and holding a blade",
      caption: "Goblin — red-cap illustration",
    },
  ],
  Chupacabra: [
    {
      image: "assets/chupa.jpg",
      alt: "Chupacabra reference illustration with a row of spines along its back",
      caption: "Chupacabra — species reference",
    },
  ],
  // Reserved image pages — add your illustrations inside the brackets.
  Troll: [],
  Golem: [],
  Erlking: [],
  Jiangshi: [],
  Mermaid: [],
  Leviathan: [],
  Kitsune: [],
};

// WORLD MAP — label/icon positions are percentages of the illustrated map.
// This is a schematic, not a claim about canonical distances or geography.
// Creature home regions still come from evidence.js. Kitsune remains unassigned.
window.MYTHICAL_HUNT_MAP = {
  regions: {
    forest: { x: 30, y: 15, symbol: "♧" },
    dead:   { x: 82, y: 17, symbol: "◇" },
    sea:    { x: 79, y: 64, symbol: "≈" },
    sky:    { x: 59, y: 11, symbol: "☁" },
    fire:   { x: 53, y: 66, symbol: "△" },
    swamp:  { x: 30, y: 75, symbol: "≋" },
  },
  creatures: {
    Goblin:     { x: 13, y: 32, mark: "G", image: "assets/goblin.jpg" },
    Chupacabra: { x: 29, y: 32, mark: "C", image: "assets/chupa.jpg" },
    Troll:      { x: 45, y: 32, mark: "T", image: "" },
    Golem:      { x: 20, y: 50, mark: "G", image: "" },
    Erlking:    { x: 39, y: 50, mark: "E", image: "" },
    Jiangshi:   { x: 82, y: 35, mark: "J", image: "" },
    Mermaid:    { x: 72, y: 80, mark: "M", image: "" },
    Leviathan:  { x: 88, y: 80, mark: "L", image: "" },
    Kitsune:    { x: 10, y: 84, mark: "K", image: "" },
  },
};

// REGION BOOK PAGES — one information page + one image page for each Gate.
// Ready notes describe only existing GDD assignments, not invented environments.
// To finish a draft: write description, add a question in research.js with this
// same entry ID (e.g. region_sky), then set status to "ready".
window.MYTHICAL_HUNT_REGION_ENTRIES = {
  region_forest: {
    region: "forest", kind: "region", title: "Species of the Tree of Life",
    description: "The Tree of Life is the assigned region for Goblin, Chupacabra, Troll, Golem, and Erlking. The Root-Mine is a subarea of this region. Goblin notes are available for research; the other species’ details are still being prepared.",
    status: "ready",
    images: [
      { image: "assets/regions/tree_of_life.jpg", alt: "Tree of Life regional map", caption: "Tree of Life — regional reference" },
      { image: "assets/forest.jpg", alt: "Sunlight among tall forest trees", caption: "Forest — environment reference" },
    ],
  },
  region_dead: {
    region: "dead", kind: "region", title: "Research destination: Jiangshi",
    description: "Jiangshi is assigned to the Realm of the Dead. Its identifying features, habits, and the region’s detailed environment have not been authored yet; these pages remain open for future research.",
    status: "ready", images: [],
  },
  region_sea: {
    region: "sea", kind: "region", title: "Species of the Deep Sea",
    description: "Mermaid and Leviathan are assigned to the Deep Sea. Their identifying features and habits have not been authored yet. These assignments identify where to research them without inventing details about their behavior.",
    status: "ready", images: [],
  },
  region_sky: {
    region: "sky", kind: "region", title: "Castle in the Sky · Region notes",
    description: "", status: "draft", images: [], // TODO: Add region information and images.
  },
  region_fire: {
    region: "fire", kind: "region", title: "The Land of Fire · Region notes",
    description: "", status: "draft", images: [], // TODO: Add region information and images.
  },
  region_swamp: {
    region: "swamp", kind: "region", title: "Mummelseekonig Swamp · Region notes",
    description: "", status: "draft", images: [], // TODO: Add region information and images.
  },
};


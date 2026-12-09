// MAP AND BOOK CUSTOMIZATION
// 1. World map image, map icon images, and icon positions
// 2. Region display names
// 3. Creature book images
// 4. Region book information and images
//
// Put your files in LMC4730/assets or a folder inside it. All image paths below
// are relative to LMC4730/index.html, so use "assets/my-image.jpg".
// Map artwork, map icons, and book images are independent settings. Changing
// one does not replace another. See assets/regions/README.md for examples.

// ============================================================================
// 1. WORLD MAP IMAGE AND ICONS
// ============================================================================
// image: replace "" with your map's path, e.g. "assets/regions/world-map.jpg".
// An empty or broken map image uses the built-in schematic map instead.
// The image keeps its original proportions. It fills the screen by allowing
// panning, not by stretching it or permanently cropping any part of the map.
// On your custom map, click region icons to open their book pages; the built-in
// schematic's clickable land shapes do not remain active underneath your image.
//
// ICON POSITIONS: x and y are numbers from 0 to 100 for the ENTIRE map image,
// not the visible screen. x increases to the right; y increases downward.
// x: 50, y: 50 places the icon's center at map center.
// Keep some margin from 0 and 100 so the icon does not get clipped.
// Resizing the screen keeps each marker on the same point of the map image.
//
// Each marker has its own image. "" or a broken image uses symbol/mark instead.
// Icons scale automatically to 48px. Creature images fill a circular center crop.
// Full-size files (including 1024x1024 PNGs) do not need manual resizing.
// Icon names appear in the book's map legend rather than on the map.
// Moving an icon does not change its assigned region in evidence.js.
// Current coordinates illustrate a schematic, not canonical world geography.
// MAP CONFIG START
window.MYTHICAL_HUNT_MAP = {
  "image": "assets/Map_Sketch_1.png",
  "imageAlt": "World map of the six Gates",
  "regions": {
    "forest": {
      "image": "assets/Tree_Of_Life_Icon.png",
      "x": 30.88,
      "y": 6.82,
      "symbol": "♧"
    },
    "dead": {
      "image": "assets/Land_Of_The_Dead_Icon.png",
      "x": 94.1,
      "y": 5.32,
      "symbol": "◇"
    },
    "sea": {
      "image": "assets/The_Deep_Sea_Icon.png",
      "x": 63.72,
      "y": 46.77,
      "symbol": "≈"
    },
    "sky": {
      "image": "assets/Castle_In_The_Sky_Icon.png",
      "x": 51.7,
      "y": 79.9,
      "symbol": "☁"
    },
    "fire": {
      "image": "assets/Land_Of_Fire_Icon.png",
      "x": 91.07,
      "y": 66.68,
      "symbol": "△"
    },
    "swamp": {
      "image": "assets/The_Swamp_Icon.png",
      "x": 8.9,
      "y": 58.55,
      "symbol": "≋"
    }
  },
  "creatures": {
    "Goblin": {
      "image": "assets/goblin.jpg",
      "x": 19.02,
      "y": 18.96,
      "mark": "G"
    },
    "Chupacabra": {
      "image": "assets/chupa.jpg",
      "x": 30.42,
      "y": 19.74,
      "mark": "C"
    },
    "Troll": {
      "image": "",
      "x": 38.04,
      "y": 15.75,
      "mark": "T"
    },
    "Golem": {
      "image": "",
      "x": 19.39,
      "y": 30.82,
      "mark": "G"
    },
    "Erlking": {
      "image": "",
      "x": 33.11,
      "y": 28.79,
      "mark": "E"
    },
    "Jiangshi": {
      "image": "",
      "x": 96.47,
      "y": 13.4,
      "mark": "J"
    },
    "Mermaid": {
      "image": "",
      "x": 60.64,
      "y": 57.81,
      "mark": "M"
    },
    "Leviathan": {
      "image": "",
      "x": 66.63,
      "y": 54.5,
      "mark": "L"
    },
    "Kitsune": {
      "image": "",
      "x": 25.55,
      "y": 37.97,
      "mark": "K"
    }
  }
};
// MAP CONFIG END

// ============================================================================
// 2. REGION DISPLAY NAMES
// ============================================================================
// Names only. Region icon images are in section 1; region book images are in 4.
window.MYTHICAL_HUNT_REGIONS = {
  forest: { name: "Tree of Life" },
  dead:   { name: "Realm of the Dead" },
  sea:    { name: "The Deep Sea" },
  sky:    { name: "Castle in the Sky" },
  fire:   { name: "The Land of Fire" },
  swamp:  { name: "Mummelseekonig Swamp" },
};

// ============================================================================
// 3. CREATURE BOOK IMAGES — RIGHT-HAND IMAGE PAGES
// ============================================================================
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

// ============================================================================
// 4. REGION BOOK INFORMATION AND IMAGES
// ============================================================================
// Each Gate has one information page + one image page.
// Edit images: [ ... ] here to change a region's book pictures. Add multiple
// { image: "assets/your-image.jpg", alt: "Description", caption: "Caption" }
// objects separated by commas. These pictures do not change the map or icons.
// Ready notes describe only existing GDD assignments, not invented environments.
// To finish a draft: write description, add a question in research.js with this
// same entry ID (e.g. region_sky), then set status to "ready".
window.MYTHICAL_HUNT_REGION_ENTRIES = {
  region_forest: {
    region: "forest",
    kind: "region",
    title: "Species of the Tree of Life",
    description: "The Tree of Life is the assigned region for Goblin, Chupacabra, Troll, Golem, and Erlking. The Root-Mine is a subarea of this region. Goblin notes are available for research; the other species’ details are still being prepared.",
    status: "ready",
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
  },
  region_dead: {
    region: "dead",
    kind: "region",
    title: "Research destination: Jiangshi",
    description: "Jiangshi is assigned to the Realm of the Dead. Its identifying features, habits, and the region’s detailed environment have not been authored yet; these pages remain open for future research.",
    status: "ready",
    images: [],
  },
  region_sea: {
    region: "sea",
    kind: "region",
    title: "Species of the Deep Sea",
    description: "Mermaid and Leviathan are assigned to the Deep Sea. Their identifying features and habits have not been authored yet. These assignments identify where to research them without inventing details about their behavior.",
    status: "ready",
    images: [],
  },
  region_sky: {
    region: "sky",
    kind: "region",
    title: "Castle in the Sky · Region notes",
    description: "", // TODO: Add region information.
    status: "draft",
    images: [], // Add book pictures here.
  },
  region_fire: {
    region: "fire",
    kind: "region",
    title: "The Land of Fire · Region notes",
    description: "", // TODO: Add region information.
    status: "draft",
    images: [], // Add book pictures here.
  },
  region_swamp: {
    region: "swamp",
    kind: "region",
    title: "Mummelseekonig Swamp · Region notes",
    description: "", // TODO: Add region information.
    status: "draft",
    images: [], // Add book pictures here.
  },
};


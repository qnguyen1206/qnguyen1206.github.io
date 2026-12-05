// RESEARCH MINI-GAME — edit all observations, questions, answers, and hints here.
// Keys match note IDs in evidence.js or MYTHICAL_HUNT_REGION_ENTRIES (regions.js).
// A question unlocks ONLY its matching note. Wrong answers never unlock it.
//   observation: the clue players can study BEFORE answering (no trivia required).
//   prompt:      the research question.
//   options:     at least two distinct answer strings.
//   answer:      correct option's index, counting from ZERO.
//   hint:        a gentle clue after a wrong answer; players can retry freely.
// A ready note without a complete question stays pending, not collectible.
// Draft species intentionally have no questions: author their lore first.
window.MYTHICAL_HUNT_RESEARCH = {
  goblin_species: {
    observation: "Your field sketch labels split hooves, a hunched back, rough brownish skin, and one eye noticeably larger than the other.",
    prompt: "Which identification note is supported by the sketch?",
    options: ["Both eyes are identical in size.", "It has cloven feet and one unusually large eye.", "Its skin is smooth and covered in feathers."],
    answer: 1,
    hint: "Compare the feet and eyes in the written sketch. Record features that are actually described.",
  },
  goblin_groups: {
    observation: "Several Goblins occupy the same underground space. You can see them together, rather than observing only one isolated individual.",
    prompt: "What can you record from this observation?",
    options: ["Goblins never share a home.", "Every Goblin lives above ground.", "Goblins can live in groups."],
    answer: 2,
    hint: "How many Goblins share the space? Avoid conclusions about places you have not observed.",
  },
  goblin_mining: {
    observation: "Inside the mine, Goblins handle tools while working. The activity takes place in their underground home.",
    prompt: "Which activity belongs in your field note?",
    options: ["Mining and tool use.", "Building boats on the sea.", "Working without any tools."],
    answer: 0,
    hint: "Focus on the objects they are holding and the place where they are working.",
  },
  goblin_red_hat: {
    observation: "A Goblin puts on a red hat and disappears from view. Your observation ends before you can establish how long the effect lasts.",
    prompt: "Which conclusion stays within the evidence?",
    options: ["The effect always lasts exactly one hour.", "Wearing the red hat is associated with invisibility; its limits are unknown.", "The hat makes every nearby creature disappear."],
    answer: 1,
    hint: "You observed a disappearance, but did not measure a duration or test other creatures.",
  },
  goblin_daylight: {
    observation: "The Goblins stay underground during daylight. Existing field notes warn that sunlight turns them to stone. You do not expose a Goblin to sunlight to test the warning.",
    prompt: "What is a responsible note to record?",
    options: ["Sunlight has been proven harmless.", "Turning to stone can definitely be reversed.", "They shelter underground by day; the warning was not tested."],
    answer: 2,
    hint: "Separate what you directly saw from an existing warning. No reversal was observed.",
  },
  goblin_shapeshift: {
    observation: "A Goblin changes shape and beckons you farther into a passage. Earlier notes describe shapeshifting lures. You stop instead of following it.",
    prompt: "Which statement describes the observation accurately?",
    options: ["A Goblin changed shape and beckoned; no trap was tested.", "The passage was proven completely safe.", "All shapeshifting is harmless."],
    answer: 0,
    hint: "You saw the transformation and invitation. You did not follow, so the destination remains untested.",
  },
  goblin_queen: {
    observation: "In an underground hall, the Goblin Queen sits on a throne and leads a group of miner Goblins. The Warden observes without a confrontation.",
    prompt: "Which subject does this encounter document?",
    options: ["A battle won by the Warden.", "Leadership within Goblin society.", "A new species unrelated to Goblins."],
    answer: 1,
    hint: "The Queen belongs to Goblin society. Pay attention to her role in the group.",
  },

  // REGION RESEARCH — based on existing assignments, not new creature lore.
  region_forest: {
    observation: "The Tree of Life map groups Goblin, Chupacabra, Troll, Golem, and Erlking together. The Root-Mine is marked as a subarea, not a separate Gate.",
    prompt: "How should the Root-Mine be indexed in your journal?",
    options: ["As part of the Tree of Life.", "As a seventh independent Gate.", "As a part of the Deep Sea."],
    answer: 0,
    hint: "Check whether the map labels the Root-Mine as a Gate or as a subarea.",
  },
  region_dead: {
    observation: "The region register pairs Jiangshi with the Realm of the Dead. Its behavior notes are still blank.",
    prompt: "What can you confirm without inventing a habit?",
    options: ["Jiangshi is assigned to the Deep Sea.", "Jiangshi has a confirmed nighttime feeding habit.", "Jiangshi is assigned to the Realm of the Dead."],
    answer: 2,
    hint: "The register confirms a region assignment, not a behavior.",
  },
  region_sea: {
    observation: "Two creature markers appear in the Deep Sea region: Mermaid and Leviathan. Their species and habit notes are still reserved for later.",
    prompt: "Which pair belongs in this region’s research index?",
    options: ["Goblin and Erlking.", "Mermaid and Leviathan.", "Troll and Jiangshi."],
    answer: 1,
    hint: "Use the two names marked in the Deep Sea. A location does not establish behavior.",
  },
};

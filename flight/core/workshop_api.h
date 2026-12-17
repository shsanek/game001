#pragma once
// GALAXY. CRAFT(Recipe, input SERIAL or -1, 0) reserves supplies immediately.
// CANCEL_CRAFT(CRAFT_ID,0,0) releases them. A job id never denotes another
// order after a cancellation or a completion. CARGO.IN_WORKSHOP flags a
// reserved item, still in its original slot until actually recycled.
// readGame(WORKSHOP,-1,...) for general information, Recipe for the catalogue,
// and queue position (0 first) for CRAFT_ID..CRAFT_REMAINING. Time is measured
// in flight ticks. Progress includes the fractional work of shipboard studies.
enum Recipe { CRAFT_CELL, CRAFT_MEDICINE, CRAFT_KIT, RECIPE_COUNT };
enum CraftBlock { CRAFT_OK, CRAFT_FULL, CRAFT_LOW_FOOD, CRAFT_LOW_KITS, CRAFT_LOW_AMMO,
                  CRAFT_NEED_CELL, CRAFT_STORAGE, CRAFT_STOPPED, CRAFT_LIMIT };
enum CraftKey {
    CRAFT_COUNT, CRAFT_CAPACITY, CRAFT_SPEED, CRAFT_HELD_FOOD, CRAFT_HELD_KITS,
    CRAFT_HELD_AMMO, CRAFT_HELD_CELLS, CRAFT_LAST_CELL,
    CRAFT_TICKS, CRAFT_FOOD, CRAFT_KITS, CRAFT_AMMO, CRAFT_CELLS, CRAFT_RESULT,
    CRAFT_BLOCK, CRAFT_COMPLETED,
    CRAFT_ID, CRAFT_RECIPE, CRAFT_SERIAL, CRAFT_PROGRESS, CRAFT_REMAINING
};

#pragma once
// UNIT.SPECIES is derived from the pending surface encounter. Positive
// values identify wildlife, even after it has left the board. A hidden
// unit's CELL remains -1. Ordinary enemies and crew return NO_SPECIES.
enum Species { NO_SPECIES, SPARKPAW, SHELLBACK, NEEDLEBLOOM, SUNCROWN };
// Extra keys for readGame(FLEET,id,...) on a planet. FLEET_SPECIES is the first living creature.
// KIND0..5 and KIND6..11 map FLEET_MASK bits to tactical slots BATTLE_LIMIT + bit.
// FOOT is a recent point on the actual trail, DX/DY/DZ its tangent heading.
// ALERT is the distance at which a roaming pack notices the ship.
// BASE_X/Y/Z are the home of this pack. RESULT persists after a victory.
// AVOID (0,0,0) dismisses a pending ground encounter before INTERCEPT.

// FLEET_FORM0..11 follow the same stable bits as FLEET_MASK. Ordinary
// animals also occur in saved packs from before the regional families.
// UNIT.WILD_PHASE is visible only with the animal. WILD_FOLLOW is a
// visible ally slot or -1. No position can be inferred from those keys.
enum WildForm { WILD_COMMON, WILD_YOUNG, WILD_ELDER, WILD_SPECIAL };
enum WildPhase { WILD_IDLE, WILD_WARNING, WILD_RELEASE };

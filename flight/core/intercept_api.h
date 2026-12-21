#pragma once
// readGame(FLEET,-1,key) returns FLEET_PENDING and FLEET_TRACK (-1 for
// none), or the pending encounter's SITE, LOCATION, SEED and TICK below.
// All remaining keys take a stable id in [0,GROUPS). A hidden or disbanded
// vessel returns -1 for its position, course, current orders and FLEET_SIZE.
// A scanned base stays on the chart even if its vessel has moved away.
enum FleetKey {
    FLEET_PENDING, FLEET_TRACK, FLEET_SITE, FLEET_LOCATION, FLEET_SEED, FLEET_TICK,
    FLEET_VISIBLE, FLEET_X, FLEET_Z, FLEET_DX, FLEET_DZ, FLEET_SIZE, FLEET_MASK,
    FLEET_STATE, FLEET_BASE, FLEET_BASE_X, FLEET_BASE_Z, FLEET_RESULT, FLEET_CONTRACT,
    FLEET_UID, // Same value as the cross-section UID.
    FLEET_SPECIES, FLEET_KIND0, FLEET_KIND1, FLEET_KIND2,
    FLEET_KIND3, FLEET_KIND4, FLEET_KIND5,
    FLEET_FOOT_X, FLEET_FOOT_Z, FLEET_FOOT_DX, FLEET_FOOT_DZ, FLEET_ALERT, FLEET_Y, FLEET_DY, FLEET_BASE_Y, FLEET_FOOT_Y, FLEET_FOOT_DY,
    FLEET_KIND6, FLEET_KIND7, FLEET_KIND8, FLEET_KIND9, FLEET_KIND10, FLEET_KIND11,
    // Intercepted base broadcasts do not reveal a ship's live coordinates.
    FLEET_BEACON_X, FLEET_BEACON_Z, FLEET_STRENGTH, FLEET_REWARD,
    FLEET_FORM0, FLEET_FORM1, FLEET_FORM2, FLEET_FORM3, FLEET_FORM4, FLEET_FORM5,
    FLEET_FORM6, FLEET_FORM7, FLEET_FORM8, FLEET_FORM9, FLEET_FORM10, FLEET_FORM11,
    FLEET_SPECIALIST, // pending encounter only, no slot or position
    // Irt signals name a hull and its home, never its position. Read
    // the six paired crew keys only in sight. INVITED is 1 if the player
    // initiated this pending contact, 0 if the ship came to the player.
    FLEET_IRT, FLEET_VISITS, FLEET_PASS, FLEET_INVITED,
    FLEET_IRT_ROLE0, FLEET_IRT_ROLE1, FLEET_IRT_ROLE2,
    FLEET_IRT_ROLE3, FLEET_IRT_ROLE4, FLEET_IRT_ROLE5,
    FLEET_IRT_ID0, FLEET_IRT_ID1, FLEET_IRT_ID2,
    FLEET_IRT_ID3, FLEET_IRT_ID4, FLEET_IRT_ID5, FLEET_BOARDING,
    FLEET_IRT_NAME0, FLEET_IRT_NAME1, FLEET_IRT_NAME2, FLEET_IRT_NAME3, FLEET_IRT_NAME4, FLEET_IRT_NAME5,
    FLEET_DETECTION, // visible pirate, projected scanner radius when pursued
    FLEET_DISABLED // known pirate base only. No replacement patrol can launch.
};
enum IrtHull { IRT_NONE, IRT_NEEDLE, IRT_MANTLE };
enum IrtRole { IRT_VACANT, IRT_VOICE, IRT_WEAVER, IRT_SENTINEL };
enum Raider { RAIDER_NONE, RAIDER_GUARD, RAIDER_FLANK, RAIDER_RELAY, RAIDER_SENTRY,
              RAIDER_BREAKER, RAIDER_ECHO, RAIDER_PRISM, RAIDER_CAPTAIN,
              RAIDER_MINER, RAIDER_STEVEDORE, RAIDER_ELECTRICIAN,
              CHOIR_VOICE, CHOIR_WEAVER, CHOIR_SENTINEL };
enum PatrolState { PATROLLING, HUNTING, GOING_HOME, DISBANDED };
// DISTRICT_ZONE on a vessel identifies the function of a compartment.
enum DeckBay { BAY_NONE, BAY_LOCK, BAY_BATTERY, BAY_DRIVE, BAY_FREIGHT,
               BAY_BUNKS, BAY_MEDICAL, BAY_RESONATOR, BAY_NURSERY, BAY_FORK,
               BAY_BRIDGE, BAY_HANGAR, BAY_CABINS, BAY_KEEL, BAY_CORE, BAY_SICKBAY, BAY_HATCH };
// The same design can have several hull sections and equipment layouts.
enum DeckModel { DECK_LEGACY, DECK_SWIFT, DECK_ARGOS, DECK_VESPER, DECK_WRECK,
                 DECK_NEEDLE, DECK_MANTLE, DECK_STATION };

#pragma once
// Persistent faction ids. A jurisdiction is not a stance or a combat order.
enum FactionId { FCT_YARDS, FCT_SUPPLY, FCT_REPAIR, FCT_FREE, FCT_CHOIR, FCT_RAIDERS, FCT_COUNT };
// FACTION. PORT and ROLE take a complete TILE/TOWN uid. JOB takes an
// offer kind or -1 for a signed order. STORY takes a StoryId or -1 for
// the active story. FLEET takes an orbital slot in the current system.
// SYSTEM and PRESENCE take a system id. The latter is a bit set by
// affiliation, including surface settlements and orbital flotillas.
// PORTS counts capitals and stations for id = system * FCT_COUNT + faction.
enum FactionKey { FACTION_PORT, FACTION_JOB, FACTION_FLEET, FACTION_STORY,
    FACTION_SYSTEM, FACTION_PRESENCE, FACTION_PORTS, FACTION_ROLE };
enum FactionRole { FCT_SHIPYARD, FCT_FOUNDRY, FCT_DEPOT, FCT_CLINIC, FCT_REBUILD,
    FCT_REFIT, FCT_COOP, FCT_SCRAP, FCT_RELAY };

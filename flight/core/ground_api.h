#pragma once
// GALAXY only. GAME.GROUND_PLANET is -1 in orbit and the parent TILE id
// throughout a descent, including a port visit or a tactical encounter.
// DESCEND(0,0,0) from an orbit with CAN_DESCEND enters at the capital.
// ASCEND(0,0,0) from the capital restores that same orbit. Both pause time.
// SELECT(town,0,0) docks on arrival. COURSE(x,y,z) uses a unit vector
// scaled by 1,000,000 and rounded to the nearest integer per component.
// SHIP_X/Y/Z and GOAL_X/Y/Z are unit positions, HEADING_X/Y/Z a tangent.
// GROUND_LIMIT is the radius in travel units. Distance = radius * arc.
// The two-argument pick/probe take longitude and latitude in degrees.
// TOWN(id,key), id in [0,TOWNS), exposes X,Y,Z (unit direction), RADIUS
// (travel units), VARIANT, UID, VISITED and NEIGHBORS (local bit mask).
// Town 0 is shared with the orbital port. Others have UID
// (system << 16) | (TOWN << 8) | n where n=planet*4+id for id<=3,
// n=64+planet*5+id-4 otherwise. TOWN accepts a full UID across systems.
// Satellite VARIANT % 32 is a unique name index within that planet.
// GROUND_KIND follows the orbital shader. 1 and 4 use a moon.
// GROUND_SEED, GROUND_KIND, GROUND_LIMIT and TOWNS are readable on
// approach when CAN_DESCEND. Up to 9 towns, including the capital.
// Planetary contacts use GROUPS, FLEET, PURSUE, INTERCEPT and RETURN_CREW.
// JOB_X/Y/Z resolve to a local destination on the active planet, otherwise
// JOB_X/Z resolve to its parent from orbit. JOB_GOAL remains the exact UID.

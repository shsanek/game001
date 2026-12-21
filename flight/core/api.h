#pragma once
#include "perks_api.h"
#include "intercept_api.h"
#include "jobs_api.h"
#include "workshop_api.h"
#include "studies_api.h"
#include "hull_api.h"
#include "ward_api.h"
#include "ground_api.h"
#include "fauna_api.h"
#include "naval_api.h"
#include "ship_power_api.h"
#include "factions_api.h"
#include "reputation_api.h"

// The packer includes dist/abi.js generated from these enums.
// Keep entries implicit, append-only and unique across enums.
enum Command { SELECT, COURSE, ADVANCE, PAUSE_FLIGHT, SELECT_UNIT, WAIT, END_TURN, MOVE, ATTACK, AUTO_STEP, RETREAT, EQUIP, REORDER, PREPARE, RAISE, LEARN_PERK, USE_PERK, RETURN_CREW, REST_DAY,
               INTERCEPT, PURSUE, WORLD_VIEW, PORT, DIALOGUE, INVESTIGATE, TRANSFER, JOB_ORDER, HIRE, BUY_CARGO, SELL_CARGO, FIT_CARGO, CAMP, REPAIR_CARGO, ATTACK_SKILL, STOW_ITEM, CRAFT, CANCEL_CRAFT, STUDY, INSTALL, BERTH, BUY_HULL, DESCEND, ASCEND, AVOID, TRYOUT, PLAN_ORDER, STORY_ORDER, TRAIN_FLIGHT,
               PLACE_MEMBER, ARRANGE_ROLES, IRT_REPLY, REPAIR_HULL, IRT_CLASH, USE_PIPE, USE_PANEL, RIG_ORDER, OPEN_NAVAL, END_NAVAL, RESUME_NAVAL, MINE_ORDER };
enum Site { REEF, SURFACE, DECK, ASTEROID };
enum Slot { MODULE, BACKUP, BATTERY, SPARE, HELMET, SUIT, SLOT_COUNT };
// IDs are persistent. EMPTY_GEAR stays at 7 but is never merchandise.
enum ItemKind {
    DUPLEX, COIL, LENS, ARC, POWER_CELL, VISOR, CASING, EMPTY_GEAR,
    MOD_TICK, MOD_COMB, MOD_FORK, MOD_CORE, MOD_WHIP,
    MOD_GLINT, MOD_RIPPLE, MOD_PRISM, MOD_TIDE, MOD_NOVA,
    HELM_1, HELM_2, HELM_3, HELM_4, HELM_5, HELM_6, HELM_7, HELM_8, HELM_9, HELM_10,
    SUIT_1, SUIT_2, SUIT_3, SUIT_4, SUIT_5, SUIT_6, SUIT_7, SUIT_8, SUIT_9, SUIT_10,
    MOD_PIKE, MOD_GUARD, MOD_FAN, MOD_SHEAR, MOD_BEAM, ITEM_KIND_COUNT
};
enum CombatRole { ROLE_NONE, ROLE_CLOSE, ROLE_REACH, ROLE_GUARD, ROLE_RANGED, ROLE_HYBRID };
enum ItemKey { SERIAL, KIND, CONDITION, MAX_CONDITION, BURDEN, SWAP_REASON, LOAD_AFTER,
               ACTION_MASK, DISPOSITION, RECOVERED_CONDITION, DROP_ROLL, SALVAGE_ROLL, SELL_PRICE, IN_REPAIR, BUY_PRICE, LOT_SIZE, STOCK, CAN_BUY, OFFER_KIND, CAPACITY_AFTER, IN_WORKSHOP,
               GEAR_SLOT, GEAR_TIER, BASE_PRICE, GEAR_VISION, TRADE_KIND, PAID_PRICE, SOURCE_PORT, DEMAND, STOCK_REFRESH, PRODUCES, NEEDS, IMPORTS, CAN_SELL, FULL_BIDS, RELIEF_PRODUCT, EQUIPMENT_RATE };
enum Commodity { PHYTOGEL, THERMOCLOTH, FOAMSTONE, TITANATE, LUMINRESIN, CRYOSALT, PHOTOFIBER, HELIOCLUSTER, COMMODITY_COUNT };
enum Supply { FOOD_PACK, TOOL_PACK, MEDICAL_PACK, AMMO_PACK, SUPPLY_COUNT };
enum Disposition { CARRIED, BROKEN_ITEM, LEFT_BEHIND, RECOVERED, TROPHY, FORFEIT, NO_STORAGE };
enum Scenario { DRILL, ORBIT, TACTICAL, COMPANY, CAMPAIGN, GALAXY };
enum Section { GAME, TILE, LOG, SHIP, UNIT, LANE, SIGNAL, QUEUE, ACTION, DAMAGE, CHECK, ABILITY, PERSON, CARGO, FLEET, SYSTEM, JOB, APPLICANT, MARKET, WORKSHOP, STUDIES, HULL, WARD, YARD, TOWN, CATALOG, FORECAST, TRADE, STORY, PIPE, URBAN_PAD, RIG, ENCOUNTER, CLOAK, BREACH, FACTION, REPUTATION, MINE };
// id=NavalGroup (hull) or PowerSlot (component), losses in percent.
// DECK_* refers to the current boarding, regardless of who attacked.
enum BreachKey { OWN_SECTOR, OWN_PART, DECK_SECTOR, DECK_PART, DECK_KEEL };
// ENCOUNTER id=0. OPEN_NAVAL attacks. At an undetected orbital
// interception INTERCEPT commits one hidden docking attempt. Its result
// is either TACTICAL on deck or NAV_LIVE. A hostile attack starts NAV_LIVE
// automatically. CLOAK uses the same quote id as RIG and CloakKey.
// RESUME_NAVAL switches from title drills to the suspended engagement.
// END_NAVAL(result,0,0) consumes only its own terminal NAV_RESULT.
enum EncounterKey {
    EN_CAN_FIGHT, EN_RESULT, EN_RIVAL, EN_OBJECTIVE, EN_DISTANCE,
    EN_LAST_RESULT, EN_LAST_DAY, EN_LAST_ENEMY, EN_LAST_BEFORE, EN_LAST_AFTER,
    EN_LAST_WORN, EN_LAST_LOOT, EN_LAST_LOST, EN_LAST_REPAIR
};
enum ForecastKey { DAY_TICKS, RATION_DAYS, PAY_DAYS, CLOCK_RATE, CAN_ASCEND };
enum GameKey { SCENARIO, SEED, REVISION, SELECTED, TILES, RECORDS, UNITS, FOCUS, CREW_COUNT, LANES, SIGNALS, DISCOVERIES,
               ROUND, ACTIVE, QUEUE_SIZE, CAN_WAIT, ATTEMPTS, AUTOMATIC, AUTO_DESTINATION, WITHDRAWING, OUTCOME, CHECKS, SITE, LOCATION, AUTO_EQUIP, EQUIP_AP, TROPHIES, RETURNED, LOST_ITEMS, USED_CHARGES,
               ROSTER_COUNT, ROSTER_ORIGIN, CAN_REORDER, ROSTER_LIMIT, BATTLE_LIMIT, TRAINING_XP, CARGO_COUNT, CAN_DEPART, MEDICINE, CAN_REST,
               GROUPS, WORLD_TICKS, WORLD_DAY, WORLD_HOUR, WORLD_MINUTE, DOCKED, WORLD_SEED, PORT_OPEN, INSPECTED, WORLD_STOPPED,
               SYSTEMS, SYSTEM_ID, DESTINATION, TRANSIT_TICKS, TRANSIT_TOTAL, GALAXY_X, GALAXY_Z, COLUMNS, ROWS,
               CREDITS, PROVISIONS, REPAIR_KITS, AMMUNITION, FOOD_RATE, DAILY_PAY, UNPAID, CAMP_TICKS, APPLICANTS,
               INITIAL_FUNDS, REWARDS, SALES, OUTLAY, HIRING, PAYROLL, FOOD_USED, REPAIRED, MEDICINE_USED, AMMO_USED, HUNGER,
               SETTLEMENT, FACILITIES, REPAIR_DUE, CARE_DUE, CAN_STOW,
               GROUND_PLANET, CAN_DESCEND, GROUND_KIND, GROUND_SEED, TOWNS, GROUND_LIMIT, SAMPLE_YIELD, CAMPAIGN_ORIGIN, TRYOUT_SPENT,
               PLANNED_COMMAND, PLANNED_ACTION, TRADE_SLOTS, TRADE_LOAD, TRADE_OUTLAY, TRADE_SALES,
               REMAINING_COMMAND, REMAINING_ACTION, INFILTRATION, DISTRICT_LAYOUT, DISTRICT_WILD,
               BEACON_CELL, BEACON_HOLDER, DEN_CELL, CAMERA_FLOOR, DECK_MODEL, URBAN_KIND, URBAN_GOAL, URBAN_AVAILABLE };
enum TileKey { X, Z, RADIUS, Y, Q, R, LEVEL, TERRAIN, COVER, OCCUPANT, VISIBLE, DEPLOYMENT, STATION, INVESTIGATED,
               STAR_TYPE, STAR_ORBIT, VARIANT, VISITED, DURATION, UID, ACTION_ZONE, NEIGHBORS, EXPOSURE,
               EXPLORED, DISTRICT_PART, DISTRICT_ZONE, PIPE_END, STOREY, STAIR_TO, OTHER_FLOOR,
               PROP_KIND, PROP_LINK, PROP_AXIS, PROP_SCORCH, PANEL_REASON, PANEL_AP, GATHER_CELL,
               WAR_STATE, WAR_DAMAGE, WAR_DISTRICTS,
               SECTOR_POWER, SECTOR_CHANCE, SECTOR_PASS };
// TILE, after a valid shotgun preview. Zero power outside the visible
// sector, otherwise percent remaining. Chance includes cover and defence.
// No occupant or terrain behind an opaque barrier is disclosed.
enum Aftermath { WAR_INTACT, WAR_REBUILDING, WAR_RAVAGED, WAR_DEVASTATED };
// GALAXY. SYSTEM reads WAR_STATE and WAR_DAMAGE (0..100 percent of
// infrastructure lost). TILE (orbital port) and TOWN (local index or
// full planetary UID) also expose WAR_DISTRICTS, a bit per urban kind.
// Orbital stations have no urban districts. Invalid reads return -1.
// USE_PANEL(actor,panelCell,0) requires contact and a surveyed pair.
// PROP_LINK names the other member of the pair only after both are known.
// ATTACK / ATTACK_SKILL on a visible drum require an unobstructed ranged shot.
enum PropKind { PROP_NONE, DOOR_SHUT, DOOR_OPEN, CONTROL_PANEL, PULSE_DRUM, BURNT_DRUM };
// On a two-storey map TILES includes the gallery after COLUMNS*ROWS.
// The tower has three COLUMNS*ROWS layers. STOREY 0..2 distinguishes
// cells with identical Q,R. OTHER_FLOOR points down if possible, otherwise
// up. CAMERA_FLOOR selects a single layer for pick and hexAt. STAIR_TO (also
// neighbor(cell,6)) is a navigable edge. OTHER_FLOOR identifies a
// separate cell in the same column. Neither reveals an unexplored end.
// TILE PIPE_END = 0/1 for a surveyed hatch, -1 otherwise. PIPE(id,PIPE_CELL)
// gives its surveyed cell. Only a crew member standing on this end can
// read the outlet number and the one-bit interlock under fog. No remote
// view or identity. USE_PIPE(actor,exit,0) checks everything again.
enum PipeKey { PIPE_CELL, PIPE_EXIT, PIPE_BUSY, PIPE_AP, PIPE_FATIGUE, PIPE_REASON };
enum DistrictPart { LOT_VOID, LOT_WALL, LOT_ROCK, LOT_MACHINE, LOT_CRATE, LOT_BENCH,
                    LOT_HALL, LOT_COURT, LOT_LANE, LOT_BRIDGE, LOT_GATE, LOT_DOCK };
enum Event { STARTED, SELECTED_CELL, COURSE_SET, ARRIVED, WAITED, TURN_ENDED, MOVED, INTERRUPTED,
             ATTACKED, REACTED, SCATTERED, WITHDREW, EVACUATION, EQUIPPED, REFORMED, ACTIVATED_PERK, DEPARTED_SYSTEM, REACHED_SYSTEM, LINKED_TERMINAL, USED_PIPE, DOOR_OPENED, DOOR_CLOSED, CRATE_TAKEN, SHUTTLE_CALLED_IN, SHUTTLE_LAUNCHED, SHIFT_POWERED, SHIFT_LIFTED, SHIFT_SAVED,
             SALVAGE_AGREED, SALVAGE_TAKEN, SALVAGE_STOWED, SALVAGE_LEFT, SECTOR_IMPACT, DRILL_STARTED, MINE_LIFTED };
enum LogKey { EVENT, ACTOR, TARGET, VALUE, EXTRA, SEQUENCE, ACTION_ROUND, FROM_CELL, AIM_CELL, VICTIM,
              ACTION_TYPE, REASON, MAX_RANGE, DISTANCE, SKILL, DEFENSE, ADJACENT, SURROUND,
              EFFECTIVE_DEFENSE, ACTION_BONUS, HEIGHT_BONUS, DISTANCE_BONUS, DIVERSION_PENALTY,
              OBSTRUCTIONS, PASS_CHANCE, CHANCE, PROBABILITY, COVER_ROLL, HIT_ROLL, HIT, DEFENDER_FATIGUE,
              AIM_CHANCE, CAUSE, BEFORE, AFTER, SOURCE, ALLIES, ENEMIES, CHECK_ROLL, CHARGE_COST, WEAR_COST, ITEM_SLOT,
              BASE_VALUE, STARS, GAIN_MIN, GAIN_MAX, GAIN, TRAIT_BONUS, RAISED_VALUE,
              EFFECT_MIN, EFFECT_MAX, EFFECT_DIRECT, EFFECT_ARMOR, EFFECT_POWER, PUSH_CELL, STUN_ROLL, STUN_APPLIED,
              STUN_CHANCE, ZONE_CHANCE, TRAUMA_THRESHOLD, TARGET_FATIGUE_BONUS,
              MIN_RANGE, SELF_TARGET, REACH_CELL, CONTACT_PENALTY, AI_INTENT, STANCE_BROKEN, CHORD_AFFECTED, DRUM_HIT, DRUM_STUNNED, SCREEN_COVER, SECTOR_ANGLE, SECTOR_LOSS };
// Preview only. SCREEN_COVER indicates a deck screen in this actual line of fire.
// LOG AI_INTENT names a committed move or attack. Unseen orders are
// omitted. GAME BEACON_CELL, BEACON_HOLDER and DEN_CELL require sight
// of the object (-1 when absent or hidden, also -1 for no carrier).
enum Intent { INTENT_NONE, INTENT_CARRY, INTENT_ESCORT, INTENT_RECOVER, INTENT_RETAKE,
              INTENT_REGROUP, INTENT_RESCUE, INTENT_DEN, INTENT_DRIVE_OFF, INTENT_TAKEN };
#include "itemskills_api.h"
enum ActionReason { READY, BAD_ACTOR, BAD_TARGET, TOO_FAR, NO_CONTACT, ENGAGED, OBSCURED, NO_AP, TIRED, EMPTY_CELL, BROKEN_MODULE, NO_PULSE, INVALID_SLOT, SAME_CHARGE, BAD_SKILL, POINT_BLANK, NO_MODULE, SLOT_EMPTY, ALREADY_TAUNTED, NO_LANDING, IMMUNE, ACTIVE_STANCE };
enum DamageKey { ZONE_ROLL, CRITICAL, REGULAR_ROLL, ARMOR_ROLL, ARMOR_DAMAGE, DIRECT_PERCENT, ARMOR_BEFORE,
                 ARMOR_LOST, ARMOR_AFTER, DIRECT_DAMAGE, OVERFLOW_DAMAGE, HP_BEFORE, HP_LOST, HP_AFTER, ARMOR_PERCENT, POWER_PERCENT, INJURY_FACTOR, INJURY_LIMIT, ZONE_PERCENT, RECEIVED_PERCENT, PLATING_PERCENT, INFLICTED_INJURY, REBIRTH_HP, FAULT_ACTIVE };
enum ShipKey { SHIP_X, SHIP_Z, HEADING_X, HEADING_Z, GOAL_X, GOAL_Z, UNDERWAY, PAUSED, GOAL_ID, SHIP_Y, GOAL_Y, HEADING_Y };
enum UnitKey { CELL, SIDE, CONTROLLABLE, AP, MAX_AP, FATIGUE, MAX_FATIGUE, BASE_INITIATIVE, LOAD,
               INITIATIVE, ORDER_INITIATIVE, HAS_WAITED, FINISHED,
               HP, MAX_HP, BODY_ARMOR, MAX_BODY_ARMOR, HEAD_ARMOR, MAX_HEAD_ARMOR,
               MORALE, RESOLVE, MORALE_PERCENT, EVACUATED, CHARGES, CHARGES_USED, AVAILABLE_ACTIONS, ELIMINATED_BY,
               PERSON_ID, BACKGROUND, TRAIT_MASK, RANK, XP, NEXT_XP, RANK_XP, UNSPENT_RANKS, PERK_POINTS,
               BATTLES, VICTORIES, FINISHES, LAST_OUTCOME, LAST_XP, LAST_FINISHES, BATTLE_XP, BATTLE_FINISHES, TARGET_LOCK, ACTIVE_FLARE, ACTIVE_AEGIS, ADAPTATION, EVADE_BONUS,
               INJURY_COUNT, FATE, RETURN_HP, SURVIVE_CHANCE, SURVIVE_ROLL, RETURN_MAX_HP, ENTRY_CELL, WAGE, WAGE_FACTOR, INJURY_MASK, FIRST_NEXT, ISOLATED, CONTROL_COUNT,
               TAUNT_SOURCE, RALLIED_THIS_ROUND, SUPPRESSION, REBIRTH_USED, REBIRTH_ACTIVE, RALLY_CHANCE, SPECIES, PROFILE_ID, TRYOUT_PRICE, TRIED, CAN_TRY, PROFESSION_COST, OUTFIT_COST, LEVEL_COST, AFTER_FOOD, HIRED_SLOT, SIGHT_RANGE, DEFLECTING, STUN_TURNS, FOE_ROLE, FOE_XP,
               COMBAT_ROLE, GUARDING, PROTECTION, GUARD_SOURCE, ALLY_PROTECTION,
               WILD_FORM, WILD_PHASE, WILD_FOLLOW, WILD_RADIUS, WILD_POLLEN,
               LANDING_SLOT };
enum Fate { SAFE, RESCUED, LOST };
enum InjuryKey { INJURY_TYPE, DAYS_LEFT, PERMANENT, NEW_INJURY };
enum Injury { ARM_BREAK, LEG_BREAK, RIB_BREAK, LEG_BRUISE, FINGER_BRUISE, SHOULDER_SHIFT, ELBOW_CRACK,
              HAND_CRACK, RIB_CRACK, HAND_CRUSH, ANKLE_TWIST, NOSE_BREAK, THROAT_TRAUMA, SKULL_CRACK,
              CONCUSSION, LEG_BURN, HAND_BURN, FACE_BURN, AIRWAY_BURN,
              MEMORY_LOSS, STIFF_ELBOW, STIFF_KNEE, LUNG_SCAR, LIMP, HEARING_LOSS, VISION_LOSS,
              GRIP_LOSS, BREATH_LOSS, SHOCK, WEAK_HEART, INJURY_TYPES };
enum CampaignOrigin { START_FOUNDERS, START_COURIERS, START_SETTLERS, START_COUNT };
enum Origin { TRAINING, FOUNDERS, VOYAGE };
enum Background { DOCKER, NAVIGATOR, OPERATOR, INTERN, CONVOY, GROWER, RESCUER, REFUGEE };
enum Trait { COMPOSED, QUICK, STRONG, BALANCED, SURVIVOR, RESISTANT, DEXTEROUS, TOUGH, CLUMSY, FRAGILE, CRAVEN, HESITANT, FAINTHEARTED, TRAIT_COUNT };
enum Attribute { HEALTH, STAMINA, WILL, SPEED, CLOSE_SKILL, RANGE_SKILL, CLOSE_DEFENSE, RANGE_DEFENSE, ATTRIBUTE_COUNT };
enum Spirit { STEADY, CONFIDENT, WAVERING, BREAKING, FLEEING };
enum Outcome { ONGOING, VICTORY, DEFEAT, RETREATED };
enum CheckType { WOUNDED, ALLY_LOST, ALLY_FLED, ENEMY_LOST, RECOVER, ENCIRCLED, MAP_EDGE, RALLIED };
enum RouteKey { PATH_CELL, PATH_AP, PATH_FATIGUE, PATH_THREATS, PATH_STEPS, PATH_CONTROL, PATH_EXPOSURE,
                PATH_LEFT, PATH_NEXT_COMMAND, PATH_NEXT_ACTION, PATH_REACTOR, PATH_ALLY_BLOCK };
enum Team { CREW, PIRATES };
enum Ground { PLAIN, ROUGH, DIFFICULT };
enum Obstacle { OPEN, LOW_COVER, HIGH_COVER };
enum Sight { CLEAR_LINE, PARTIAL_LINE, BLOCKED_LINE };
enum Medium { SPACE, NEBULA, ASTEROIDS };
enum LaneKey { PORT_A, PORT_B, MAIN_ROAD };
enum ChartKey { REGION, MEDIUM, SPEED_MULT, SIGHT_MULT, FOOD_MULT, SCAN_RADIUS, SURVEYED, LANE_ID, SCANNED };

#ifdef __cplusplus
extern "C" {
#endif
// start(seed,GALAXY) generates a cluster with the three founders.
// CAMPAIGN keeps the stage-10 chart for old games. SYSTEMS is zero there.
// readGame(SYSTEM,id,...) accepts X,Z,RADIUS,STAR_TYPE,VARIANT,VISITED,
// TILES,DISTANCE,DURATION (from current star, in ticks). TILE has VARIANT
// and STAR_ORBIT (0 for a station). UID is stable within a generated world
// for TILE, LANE, SIGNAL and FLEET. LOG has SYSTEM_ID for the named system.
// TRANSFER (system,0,0) departs from anywhere, preserving the pause flag.
// GAME SYSTEM_ID is the departure system until arrival. DESTINATION is -1
// locally. GAME GALAXY_X/Z, TRANSIT_TICKS and TRANSIT_TOTAL track the ship.
// Transfer uses ADVANCE, PAUSE_FLIGHT and DIALOGUE. Arrival pauses the clock.
// SCENARIO
// exposes the displayed ORBIT / TACTICAL scene. WORLD_SEED and WORLD_TICKS
// are available throughout the campaign (-1 in standalone fixtures). A tick
// is 1/6300 game day (1/60 real second at 1x). WORLD_DAY starts at 1.
// Hours and minutes are relative to dawn. GALAXY also pauses on reaching
// any local course endpoint. ADVANCE never consumes the unused tail.
// FORECAST accepts id=-1 (active course), a port on the current map, or
// 100+system id. DURATION in ticks, FOOD_USED and PAYROLL required en route,
// WORLD_DAY/HOUR/MINUTE at arrival, ROUTE_RISK for ports. Assumes no stops,
// battles or changes of course, including target movement during a chase.
// FORECAST(-1) also exposes CAN_ASCEND (capital), DAY_TICKS, RATION_DAYS at the present rate,
// PAY_DAYS before the first unaffordable noon, and CLOCK_RATE (default real
// time multiplier, 1 for the frozen regression model).
// DOCKED is the port in reach after SELECT, or -1. PORT (1/0,0,0) opens
// or leaves it. DIALOGUE (1/0,0,0) holds the clock for modal map panels.
// Both UI holds are transient. WORLD_VIEW (1/0,0,0) inspects the suspended
// chart during combat. Restores resume in the actual game scene.
// INVESTIGATE (signal,0,0) plots a known signal, INVESTIGATED persists on
// arrival. PURSUE (group,0,0) tracks a visible group. INTERCEPT (0,0,0)
// accepts a pending contact. RETURN_CREW resolves it and returns to ORBIT.
// All ids are zero-based. DRILL is the original minimal regression scenario.
void start(unsigned seed, int scenario);
// Begin a new tactical scene. Invalid site/location pairs preserve the live game.
// REEF takes 0, SURFACE takes a zero-based planet port id, DECK a stable 30-bit
// vessel id. ASTEROID takes the REGION from probe() where MEDIUM is ASTEROIDS.
// Read GAME SITE, LOCATION and TILE DEPLOYMENT (CREW, PIRATES or -1).
int startEncounter(unsigned seed, int site, int location);
// New training fields and GALAXY intercepts use the large geometry. The
// previous scenario calls remain available for old drills and snapshots.
// Read GAME COLUMNS/ROWS/TILES at runtime. UNIT ENTRY_CELL is for the
// arrival sequence only. CELL and OCCUPANT hide enemies outside VISIBLE.
// GAME INFILTRATION = 1 for a quiet approach (pending or active), 2
// after its alarm, 0 otherwise, including new boardings. TILE EXPOSURE
// marks visible cells in the current sight of a spotted patrol member.
// GAME DISTRICT_LAYOUT = 19 marks new 39 x 29 fields, DISTRICT_WILD marks
// a wild surface encounter. Tile geometry belongs to the renderer. Draw and
// pick only EXPLORED cells, and show figures only when VISIBLE. DISTRICT_ZONE
// is a local room/court number (0 for unassigned mass or passage).
int startBattle(unsigned seed, int site, int location);
// Wide TRAINING with four equipment roles. The ordinary exercise,
// restartBattle, restartEncounter and restore paths retain the grant.
// Urban training. Keep the current drill company only when keepCrew=1.
int startUrban(unsigned seed,int kind,int keepCrew);
int startFormation(unsigned seed, int site, int location);
int restartBattle(unsigned seed, int site, int location);
// Optional wide practice layout. Reuses the current training squad.
// A campaign or a REEF request is rejected without changing the board.
int restartApproach(unsigned seed, int site, int location);
// TRAINING starts TACTICAL with 12+8 and a wounded participant. FOUNDERS
// opens COMPANY with three people and no simulation of campaign time.
// VOYAGE starts a persistent COMPANY with the full stage-09 test crew.
// restartEncounter requires CAN_DEPART for VOYAGE. It can reset TRAINING
// freely. Pirate ids start at BATTLE_LIMIT even for an incomplete line.
// RETURN_CREW (0,0,0) commits a terminal VOYAGE to COMPANY once. In
// TRAINING the same command returns to preparation with unchanged kits.
// REST_DAY (0,0,0) advances one camp day when CAN_REST in VOYAGE.
// CARGO reads ItemKey by index 0..CARGO_COUNT-1. No gear goes to cargo
// before RETURN_CREW. PERSON uses FATE and RETURN_HP/RETURN_MAX_HP for
// the post-battle projection. injuryInfo reads 0..INJURY_COUNT-1 on
// PERSON. DAYS_LEFT is 0 for permanent injuries. NEW_INJURY covers
// only the current encounter. Invalid queries return -1.
int injuryInfo(int slot, int index, int key);
int startCrew(unsigned seed, int origin);
// Launch a GALAXY with a CampaignOrigin. Invalid ids leave the game untouched.
int startCampaign(unsigned seed, int origin);
int restartEncounter(unsigned seed, int site, int location);
// PERSON is indexed by formation slot 0..ROSTER_COUNT-1. The first
// CREW_COUNT slots map to UNIT indices during combat. PERSON_ID is stable.
// REORDER takes two formation slots, PREPARE one slot and BACKUP or SPARE.
// PERSON LANDING_SLOT is a physical seat, 0..5 front and 6..11 rear,
// ordered by increasing board row. Reserve members return -1.
// PLACE_MEMBER(slot,seat,0) takes a free seat or exchanges the occupants.
// ARRANGE_ROLES(0,0,0) centres both lines and leaves the reserves alone.
// Both take c = 0 and are available only when GAME CAN_REORDER is true.
// attributeInfo uses Attribute and VALUE (including traits) or BASE_VALUE..GAIN.
// XP and RANK are earned on the last battle command, once. BATTLE_XP and
// BATTLE_FINISHES show the running award. LAST_* stay with the person through
// the next preparation. FINISHES counts personal credits, VICTORIES won battles.
// UNSPENT_RANKS counts pending choices. GAIN applies to the oldest unspent
// rank or previews the next one. RAISED_VALUE includes affected perks.
// RAISE takes (slot, mask of three distinct attributes, 0). LEARN_PERK takes
// (slot, id, mask for PERK_SURGE, otherwise 0). Both require CAN_REORDER.
// exercise() runs automatic training here (or on the Reef for old small
// drills), then returns the roster to preparation. No campaign time passes.
int exercise(void);
// Play the remaining commands of an active VOYAGE to the results screen.
// A stalemate returns 0 and restores the original position.
int voyageAuto(void);
int perkInfo(int slot, int id, int key);
int attributeInfo(int slot, int attribute, int key);
double personItem(int slot, int itemSlot, int key);
// GALAXY. APPLICANT ids 0..APPLICANTS-1: BACKGROUND, RANK, PROFILE_ID,
// WAGE, STOCK, BUY_PRICE, CAN_BUY, TRYOUT_PRICE, TRIED, CAN_TRY, AFTER_FOOD,
// PROFESSION_COST, OUTFIT_COST, LEVEL_COST, HIRED_SLOT. TRAIT_MASK is -1
// before tryout or hire. Only PERSON has stars and exact attributes.
// PROFILE_ID identifies the portrait and name, PERSON_ID the crew record.
// HIRE/TRYOUT(id,PROFILE_ID,0) reject a stale offer. Zero is also accepted
// for the second argument. TRYOUT_SPENT is included in HIRING.
double applicantItem(int id,int itemSlot,int key);
int traitInfo(int trait,int key); // KIND = affected Attribute, TRAIT_BONUS = signed change
// MARKET and CARGO return EQUIPMENT_RATE for equipment only. 100 means
// no additional change due to local production or wartime shortages.
// CATALOG uses ItemKind and GEAR_SLOT (main slot), GEAR_TIER (1..3),
// BASE_PRICE, MAX_CONDITION, BURDEN, ACTION_MASK and signed GEAR_VISION.
// COMBAT_ROLE reads the module in hand (PERSON / UNIT / APPLICANT / fitInfo)
// or an individual item (CATALOG / MARKET / CARGO / *Item). A depleted
// cell removes actions, not the role. Broken modules give ROLE_NONE.
// UNIT PROTECTION, GUARD_SOURCE (-1 if none or hidden), GUARDING describe
// current cover. CATALOG / ABILITY report self and ALLY_PROTECTION values.
// ABILITY adds EFFECT_MIN/MAX, EFFECT_DIRECT/ARMOR/POWER, SELF_TARGET,
// MIN_RANGE and CONTACT_PENALTY (signed). ACTION and actionInfo include
// the actual penalty, PROTECTION and REACH_CELL (-1 except at distance 2).
// perkInfo(member,type,SKILL_FATIGUE) includes the member's training.
// MARKET ids: Supply or SUPPLY_COUNT + ItemKind. STOCK is -1 when the
// local port does not carry this model today and 0 after the last sale.
// TRADE id is the local map's port number. PRODUCES / NEEDS / IMPORTS
// give Commodity ids. Add 16*(1+commodity) to the id for a remote quote
// (BUY_PRICE, STOCK, SELL_PRICE, DEMAND). Add 256 at an orbital dock
// to preview towns on the planet below. Quotes are current, not binding.
// MARKET ids 64 + Commodity use BUY_CARGO(id,BUY_PRICE,STOCK). A delivered
// crate is a CARGO row with TRADE_KIND, PAID_PRICE and SOURCE_PORT (UID).
// Other BUY_CARGO takes (id,0,0) in an open port. SELL_CARGO takes
// (index,serial,0). FIT_CARGO takes (member,Slot,serial). REPAIR_CARGO
// toggles (serial,0,0). STOW_ITEM(member,Slot,serial) moves one item to
// cargo. Empty slots have kind EMPTY_GEAR, serial -1 and zero condition.
// CAMP(0,0,0) starts one day of camp at a port after leaving the dialog.
// Advance as usual. A new course cancels camp. CREDITS is the net treasury.
// Inspect a compatible exchange without mutating either inventory. Source
// is CARGO or MARKET by index, or PERSON (id = BACKUP / SPARE to exchange,
// -1 to remove). Read LOAD_AFTER, BURDEN, AVAILABLE_ACTIONS, CAPACITY_AFTER,
// INITIATIVE, SIGHT_RANGE or CHARGES. A member can rearrange gear up to INTERCEPT.
double fitInfo(int source,int id,int member,int target,int key);
// ABILITY takes ActionType and VALUE, EXTRA, MAX_RANGE, ACTION_BONUS,
// DISTANCE_BONUS (per hex after the first) or CHARGE_COST.
// itemInfo uses a unit id, a Slot and an ItemKey. ACTION_MASK and
// AVAILABLE_ACTIONS use one bit per ActionType and can exceed 32 bits.
// SERIAL returns an unsigned 32-bit id or -1. Pass the id to act unchanged.
// EQUIP takes ACTIVE, BACKUP
// or SPARE, 0. AUTO_EQUIP returns that slot or -1. Recovery is a read-only
// battle result indexed by item SERIAL. No rewards are granted on inspection.
double itemInfo(int actor, int slot, int key);
// SELECT uses a = tile id. SELECT_UNIT uses a = controllable unit id.
// Both expect b = c = 0. In TACTICAL, SELECT and SELECT_UNIT only inspect.
// WAIT / END_TURN take a = ACTIVE unit, b = c = 0. MOVE, USE_PIPE and ATTACK take a = ACTIVE
// unit, b = destination cell, c = 0. Return 1 on success. Invalid or redundant commands
// return 0 and do not advance state. RETREAT and AUTO_STEP take ACTIVE, 0, 0.
// An AUTOMATIC turn only accepts AUTO_STEP, one decision per command.
// AUTO_DESTINATION is the next move or target cell, -1 if there is none.
// On a player's turn GAME REMAINING_COMMAND / REMAINING_ACTION return one
// legal option across all targets: MOVE/0, USE_PIPE/exit, ATTACK_SKILL/type, USE_PERK/id,
// EQUIP/slot, or END_TURN/-1 if only waiting, ending and retreat remain.
// Both return -1 outside a playable turn. No order or preview is changed.
// CHECK ids 0..CHECKS-1 (latest first) use CAUSE through CHECK_ROLL plus SEQUENCE, ACTION_ROUND,
// ACTOR, CHANCE (resist or improve), DISTANCE and RESOLVE.
int act(int cmd, int a, int b, int c);
// GAME uses id = 0. LOG id = 0 is the latest record. QUEUE ids 0..QUEUE_SIZE-1
// with key ACTOR return unit ids, ACTIVE first. ACTION and DAMAGE share ids
// 0..ATTEMPTS-1, newest first. ACTION uses LogKey and DAMAGE uses DamageKey
// for hits only. SEQUENCE groups all rolls of one command. Unknown queries return -1.
double readGame(int section, int id, int key);
// World-plane lookup. Use pickScreen for a raised tactical field.
int pick(double x, double z);
// ORBIT only. Read a chart key at a world point without exploring it.
// REGION and LANE_ID give -1 outside mapped features.
double probe(double x, double z, int key);

// TACTICAL only. Cell ids are row-major. Directions 0..5 start at +X and
// turn towards +Z. Invalid ids/coordinates or off-board neighbours return -1.
int hexAt(int q, int r);
int neighbor(int cell, int direction);
int hexDistance(int from, int to);
int contact(int from, int to);
int sight(int from, int to);
// Preview for ACTIVE only. Returns 1 if affordable, otherwise 0. Query
// step 0 for totals, or steps 1..PATH_STEPS for incoming step costs.
// PATH_EXPOSURE gives the first flagged step (0 if none), or a flag
// per step. A newly seen patrol may also interrupt a committed movement.
// For affordable crew paths, step 0 also gives AP left on arrival,
// one possible subsequent command/action against known targets and
// the first visible reactor, or -1 where uncertain or unavailable.
// TILE(goal,GATHER_CELL) suggests a visible approach to the squad leader.
// The preview is discarded on any successful tactical command.
int previewPath(int actor, int destination);
int routeInfo(int step, int key);
// Percent chance of at least one successful reaction on this route.
double reactionRisk(void);
// The action depends on contact. Preview doesn't consume RNG or resources.
// actionInfo takes a LogKey. VALUE and EXTRA are AP and fatigue costs,
// CHANCE is the conditional threshold, PROBABILITY includes obstruction.
int previewAttack(int actor, int target);
// previewSkill and act(ATTACK_SKILL,actor,target,type) require the exact
// ActionType. No automatic substitution. Both use the same hit preview.
// In a GALAXY battle PLAN_ORDER(ACTIVE,command,id) remembers a player's
// choice of MOVE/0, ATTACK_SKILL/ActionType or USE_PERK/perk. Pass -1/0
// to cancel. GAME PLANNED_COMMAND returns -1 if none. Selecting a cell
// preserves the choice. Neither selection executes it or consumes rolls.
// previewPerk returns an ActionReason without changing SELECTED.
// prepareZone clears the old overlay, then marks TILE ACTION_ZONE for MOVE,
// ATTACK_SKILL or USE_PERK. Empty cells indicate reach, never valid victims.
int previewSkill(int actor, int target, int type);
int previewPerk(int actor, int id, int target);
void prepareZone(int actor, int cmd, int skill);
double actionInfo(int key);
// CSS pixels from top left. Same arguments as the camera in draw().
// pickScreen hits the ground including raised sides, pickObject also hits
// standing figures and cover. projectHex takes X or Y as its screen axis.
// CAMERA_FLOOR is -1 on a single floor. Cutaway affects drawing and
// picking only. UI choice neither advances the simulation nor alters LOS.
int setCameraFloor(int level);
int pickScreen(double px, double py, double width, double height, double cameraX,
               double cameraZ, double pixelsPerUnit, double angle);
int pickObject(double px, double py, double width, double height, double cameraX,
               double cameraZ, double pixelsPerUnit, double angle);
double projectHex(int cell, int axis, double width, double height, double cameraX,
                  double cameraZ, double pixelsPerUnit, double angle);

// savePtr writes the current snapshot to a separate staging buffer. For import,
// copy the saved bytes (at most saveCapacity) there, then restore(savedLength).
// saveSize is the length of the current scenario. A failed restore returns 0
// and does not change the live game.
unsigned char *savePtr(void);
int saveSize(void);
int saveCapacity(void);
int restore(int size);
// Same staging buffer, restricted to GALAXY or CAMPAIGN respectively.
// Returns the original wire version, or zero without changing live state.
int restoreCampaign(int size, int scenario);
#ifdef __cplusplus
}
#endif

enum MineAction { MINE_NONE, MINE_BUY, MINE_LAND, MINE_START, MINE_GO, MINE_SELL, MINE_REFINE };
enum MineKey {
    ORE_SITE, ORE_OFFER, ORE_TRACK, ORE_FEE, ORE_QUOTE, ORE_CARGO, ORE_RAISED,
    ORE_SOLD, ORE_REFINED, ORE_RETURNS, ORE_LOST, ORE_KITS, ORE_ALLOWED,
    ORE_X, ORE_Y, ORE_Z, ORE_DISTANCE, ORE_TICKS, ORE_RISK, ORE_PORT, ORE_ORBIT_X, ORE_ORBIT_Z, ORE_ACTIVE, ORE_DRILL, ORE_PAD, ORE_GATE,
    ORE_WAVE, ORE_NEXT, ORE_WAITING, ORE_DEPLOYED, ORE_HERE, ORE_AMOUNT, ORE_MORE, ORE_PATH, ORE_MUSTER, ORE_EXIT, ORE_PRICE
};

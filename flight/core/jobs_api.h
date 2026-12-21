#pragma once
// GALAXY only. Read JOB, -1 for general information and the signed terms.
// In port, offers 0..6 and 8 are addressed by type. Check JOB_ID: -1 if unavailable.
// JOB_ORDER takes (JobAction, JOB_ID, 0), never the display index. JOB_GOAL
// is the UID to visit now. For a patrol, JOB_X/Z report its base until
// scanned. A raid always marks the base while the patrol keeps moving.
// Log keys use id 0..JOB_EVENTS-1, newest first. The clock stops while in port.
enum JobKind { JOB_HUNT, JOB_DELIVERY, JOB_ARCHIVE, JOB_DOWNLOAD, JOB_SHUTTLE, JOB_SHIFT, JOB_SALVAGE, JOB_URBAN, JOB_RAID };
// JOB_URBAN is reserved for previously signed jobs. JOB_ACCEPT requires c=0.
enum JobAction { JOB_NONE, JOB_ACCEPT, JOB_DECLINE, JOB_MORE, JOB_EARLY,
                 JOB_CANCEL, JOB_CLAIM, JOB_COLLECT, JOB_DONATE, JOB_STORY, JOB_LAND, JOB_CONNECT, JOB_PICKUP, JOB_CALL, JOB_LIFTOFF,
                 JOB_SHIFT_POWER, JOB_SHIFT_LIFT, JOB_SHIFT_EXIT, JOB_SHIFT_HIRE,
                 JOB_SPLIT, JOB_STRIP, JOB_STOW, JOB_DEPART, JOB_SCRAP_SELL, JOB_SCRAP_FIT };
enum JobKey {
    JOB_RENOWN, JOB_RELATIONS, JOB_STRENGTH, JOB_FACTOR, JOB_EVENTS,
    JOB_ID, JOB_KIND, JOB_CLIENT, JOB_TARGET, JOB_GOAL, JOB_ACTION,
    JOB_RATING, JOB_DIFFICULTY, JOB_BUDGET, JOB_DANGER_PAY, JOB_RATE,
    JOB_FAME_PAY, JOB_BASE, JOB_TOTAL, JOB_ADVANCE, JOB_DUE, JOB_SIGNED_STRENGTH,
    JOB_SIZE, JOB_X, JOB_Z, JOB_RETURNING, JOB_TALKS, JOB_NEAR,
    JOB_EVENT, JOB_EVENT_ID, JOB_EVENT_DAY, JOB_EVENT_CREDITS, JOB_EVENT_FAME, JOB_EVENT_RELATION, JOB_Y, ROUTE_RISK, JOB_ROUTE_GRADED,
    // Amount returned on voluntary cancellation (-1 for legacy terms).
    // JOB_EVENT_CREDITS for JOB_CANCELED is a refund to the issuer.
    JOB_REFUND,
    // New departures only. Read -1 for the current crew's grade, next
    // commission and patrol calendar. Offer terms keep the signed grade.
    JOB_GRADE, JOB_NEXT_FAME, JOB_NEXT_STRENGTH, JOB_NEXT_COUNT, JOB_NEXT_ARMOR,
    JOB_READY_COUNT, JOB_NEXT_SEATS, JOB_NEXT_WARD, JOB_NEXT_PAY,
    JOB_WAVE, JOB_NEXT_WAVE, JOB_REQUIRED, JOB_SUPPLY_DAY, JOB_SUPPLIED,
    JOB_OFFER_GRADE, JOB_PREMIUM, JOB_GAIN, JOB_JUMP_TICKS, JOB_TARIFF, JOB_PRODUCT, JOB_MAIL,
    // Local base of a hunt. TILE = warehouse, SIGNAL = belt workings.
    // Far from that base, the target carries the beacon aboard instead.
    JOB_HIDEOUT,
    // JOB_DOWNLOAD and JOB_RAID terms, then live indicators (JOB, -1).
    JOB_SITE, JOB_DURATION, JOB_WAVES, JOB_INTERVAL,
    DATA_CELL, DATA_GATE_A, DATA_GATE_B, DATA_HOLDER, DATA_CONNECTED,
    DATA_PROGRESS, DATA_WAVE, DATA_ETA, DATA_ENTRANTS, DATA_NEXT_GATE,
    // Shuttle status uses -1, SHUTTLE_ZONE takes a cell. Masks use deployment slots.
    SHUTTLE_CRATE, SHUTTLE_CARRIER, SHUTTLE_CALLED, SHUTTLE_PAD, SHUTTLE_ZONE,
    SHUTTLE_PRESENT, SHUTTLE_INSIDE, SHUTTLE_ACTION, SHUTTLE_READY, SHUTTLE_EXPIRED,
    JOB_SETTLEMENT, // signed adjustment included in JOB_TOTAL and JOB_DUE
    // Last shift. Live objectives, followed by campaign consequences.
    SHIFT_LOWER, SHIFT_UPPER, SHIFT_EXIT, SHIFT_WORKERS, SHIFT_STAGE, SHIFT_ACTION,
    SHIFT_TOWN, SHIFT_WORKSHOP, SHIFT_MASTER, SHIFT_CAN_HIRE, SHIFT_WAGE,
    // Wreck. HOLD/PAD use side 0/1. PRICE/CELL/CARRIER use part 0..2
    // (med kit, pump, air). CELL -1/-2 is stowed, -3 beyond sight.
    // SCRAP_SELL or SCRAP_FIT takes (action, contract ID, part).
    SALVAGE_RELATION, SALVAGE_HOLD, SALVAGE_PRICE, SALVAGE_PAD, SALVAGE_CELL,
    SALVAGE_CARRIER, SALVAGE_ZONE, SALVAGE_ACTION, SALVAGE_PACT, SALVAGE_SPLIT, SALVAGE_EXPIRED, JOB_DISTRICT,
    // Use the posting kind, or -1 for signed terms. JOB_DISTRICT is the
    // assigned urban map (0..7), -1 elsewhere. JOB_DISTRICTS is its single
    // bit. JOB_DISTRICT_ROLE names the specialist assigned to this map.
    // JOB_WAR_RATE is a % supplement already included in JOB_BASE.
    JOB_DISTRICTS, JOB_DISTRICT_ROLE, JOB_WAR_STATE, JOB_WAR_RATE, JOB_RELIEF,
    // Wreck offer or signed terms. Priority part earns +400 on sale.
    // RACE is the round the rival crew targets it without a pact.
    SALVAGE_PRIORITY, SALVAGE_RACE,
    // Live, signed wreck only. SWEEP is immediate victory on an empty
    // deck. PART is the current strip/stow target, INTERCEPT marks a
    // strip from an adjacent stunned carrier. Both actions cost 0 AP.
    SALVAGE_SWEEP, SALVAGE_PART, SALVAGE_INTERCEPT, SALVAGE_DROPPED,
    // JOB_TARGET for a new city order is an URBAN_PAD address. JOB_GOAL
    // names its capital. On the right globe, JOB_X/Y/Z guide COURSE to
    // the actual pad. The distance, flight time and risk describe the
    // current surface leg only. -1 for other offers and legacy orders.
    JOB_PAD_DISTANCE, JOB_PAD_TICKS, JOB_PAD_RISK, JOB_PAD_X, JOB_PAD_Y, JOB_PAD_Z,
    // Predicted path length and time to the first contact if departing
    // now, or -1 outside the issuer's local interception window.
    JOB_HUNT_DISTANCE, JOB_HUNT_TICKS,
    // JOB_NEED takes an available kind. The two tip keys use id -1
    // and describe an unreserved posting on a neighboring route.
    JOB_NEED, JOB_TIP_PORT, JOB_TIP_KIND,
    // Unsigned local hunt, id JOB_HUNT. SCOUT gives the issuer UID or
    // -1. Fly to X/Z (free course) to scan the beacon without signing.
    // With id -1, a stationary ship near a known hideout can read the
    // UID of its local raid desk. Neither operation reserves the job.
    JOB_SCOUT, JOB_SCOUT_X, JOB_SCOUT_Z, JOB_RAID_PORT
};
enum JobNeed {
    NEED_NONE, NEED_BEACON, NEED_MAIL, NEED_RELIEF, NEED_MATERIAL, NEED_STOCK,
    NEED_RELAY, NEED_RECORDS, NEED_REGISTER, NEED_MISSING, NEED_WRECK, NEED_PARTS,
    NEED_LIFT, NEED_SIGNAL, NEED_WARD, NEED_FILTERS, NEED_RAID
};
enum JobEvent {
    JOB_SIGNED, JOB_REFUSED, JOB_DEAL, JOB_COUNTERED, JOB_REVOKED, JOB_WON,
    JOB_WITHDREW, JOB_SECURED, JOB_RECOVERED, JOB_COMPLETED, JOB_CANCELED,
    JOB_FAILED, JOB_DONATED, JOB_COPIED, JOB_EXTRACTED, JOB_RESCUED, JOB_SALVAGED, JOB_REOPENED, JOB_DISABLED
};

// A story and an ordinary contract share the same waypoint and exclusive
// commission slot. STORY uses a StoryId (or -1 for the active story).
// STORY_ORDER takes (id, expected StoryPhase, StoryAction). Stale choices
// are rejected. Only the player at the correct port can advance a scene.
enum StoryId { STORY_CONVOY, STORY_SALT, STORY_ECHO, STORY_SHAFT, STORY_WARDS, STORY_DEBT, STORY_COUNT };
enum StoryPhase { STORY_NEW, STORY_SCAN, STORY_FORK, STORY_LEFT, STORY_RIGHT,
    STORY_HOME_A, STORY_HOME_B, STORY_END_A, STORY_END_B, STORY_WRONG,
    STORY_LOST, STORY_CANCELLED, STORY_END_C };
enum StoryAction { STORY_START, STORY_CHOOSE_A, STORY_CHOOSE_B, STORY_CONTINUE,
    STORY_AUDIO_1, STORY_AUDIO_2, STORY_AUDIO_3, STORY_GIVE_UP, STORY_CHOOSE_C, STORY_LAND };
enum StoryStage { STORY_NO_STAGE, STORY_STAGE_ECHO,
    STORY_STAGE_CRASH, STORY_STAGE_FILTERS, STORY_STAGE_MINE, STORY_STAGE_PROOF,
    STORY_STAGE_AIR, STORY_STAGE_TAPE, STORY_STAGE_PAPERS,
    STORY_STAGE_COLD, STORY_STAGE_BEDS, STORY_STAGE_RESERVE };
enum StoryKey { STORY_ACTIVE, STORY_PHASE, STORY_ISSUER, STORY_GOAL, STORY_HERE,
    STORY_FORK_SITE, STORY_BRANCH_A, STORY_BRANCH_B, STORY_PAY_A, STORY_PAY_B,
    STORY_PAY, STORY_CHANGE, STORY_CHANGE_A, STORY_CHANGE_B, STORY_RENOWN,
    STORY_STARTED, STORY_FINISHED, STORY_RISK, STORY_SALT_LOT, STORY_RESALE,
    STORY_AUDIO, STORY_BAND_SIZE, STORY_RENOWN_A, STORY_RENOWN_B,
    STORY_WRONG_CHANGE, STORY_WRONG_RENOWN,
    STORY_BRANCH_C, STORY_PAY_C, STORY_CHANGE_C, STORY_RENOWN_C,
    CLINIC_BEDS, CLINIC_BONUS, CLINIC_CHANGE,
    CLINIC_LOCAL_A, CLINIC_LOCAL_B, CLINIC_LOCAL_C,
    CLINIC_REMOTE_A, CLINIC_REMOTE_B, CLINIC_REMOTE_C,
    CLINIC_TRUST_A, CLINIC_TRUST_B, CLINIC_TRUST_C,
    DEBT_BALANCE, DEBT_PORT_BONUS, DEBT_INSTALLMENT, DEBT_ARCHIVE, STORY_OFFERED,
    // Source order, its kind, closing day and issuing port. STORY_TRACE is
    // the one story ID revealed by the current ordinary job, or -1.
    STORY_SOURCE, STORY_KIND, STORY_DAY, STORY_CLIENT, STORY_TRACE,
    STORY_STAGE, STORY_RESULT, STORY_RESCUE_LOAD,
    // Interrupted transmission, or -1 on a previous contract. Archive
    // proof -2 absent, -1 index, 0 file, 1 copy, 2 original.
    STORY_AIR_PERCENT, DEBT_PROOF, DEBT_DEADLINE,
    // Current launch projection or settled amount, optional second hex
    // (-1 off the field), and village cases on a reserve dispatch.
    STORY_SUPPLY_COUNT, STORY_SUPPLY_EXTRA, STORY_SUPPLY_VILLAGE };

#pragma once
// readPower(ship, id, key), see naval_api.h. Energy in MJ, power in MW,
// time in seconds, integrity 0..100. Invalid query returns -1.
// NAV_BOOST takes a PowerSlot. NAV_PRIORITY takes PW_DRIVE (default),
// PW_SHIELD, PW_CLOAK or PW_CAPACITOR (weapons and acceleration).
enum PowerSlot {
    PW_DRIVE, PW_REACTOR, PW_BATTERY, PW_CAPACITOR, PW_SHIELD, PW_CLOAK,
    PW_GUN_BOW, PW_GUN_RIGHT, PW_GUN_STERN, PW_GUN_LEFT, PW_MANEUVER, PW_SLOTS
};
// Human designs follow the yard catalogue. Irt systems have no yard price.
enum PowerModel {
    PW_FD1, PW_ER1, PW_EB2, PW_EK3, PW_GP1, PW_MT2, PW_BK1, PW_KB2, PW_FM2,
    PW_IRT_DRIVE, PW_IRT_REACTOR, PW_IRT_BATTERY, PW_IRT_CAPACITOR,
    PW_IRT_SHIELD, PW_IRT_CLOAK, PW_IRT_KINETIC, PW_IRT_ENERGY, PW_IRT_MANEUVER, PW_MODELS
};
enum PowerWeapon { PW_KINETIC, PW_ENERGY };
// NAV_REASON / NAV_LAST add NAV_POWER for a refusal. Power queries do not.
enum PowerReason {
    PW_OK, PW_INVALID, PW_BROKEN, PW_SPENT, PW_PEAK, PW_LOADING, PW_COOLING,
    PW_ACTIVE, PW_WORN, PW_TOO_CLOSE, PW_OVERLOAD, PW_EXPOSED_FIRE,
    PW_EXPOSED_HIT, PW_EXPIRED, PW_CAP_BROKEN, PW_DESTROYED
};
enum PowerKey {
    // Global, id=0. GENERATION is available output. DRAW is actual demand
    // supplied by reactor + battery, including charge of both stores.
    PW_HULL, PW_HULL_MAX, PW_GENERATION, PW_DRAW, PW_LOAD, PW_SPARE,
    PW_PRIORITY, PW_RESPONSE, PW_FOCUS_RIGHT, PW_FOCUS_FORWARD,
    PW_HIDDEN, PW_CLOAK_RANGE, PW_CLOAK_LEFT, PW_CLOAK_TIME, PW_CLOAK_WAIT,
    PW_CLOAK_REASON, PW_REVEALED, PW_PEAK_LEFT, PW_PULSE_TIME, PW_RECOVERY,
    // id=PowerSlot. RATING is the normal maximum, LIMIT is the live
    // maximum including wear and boost. INPUT and OUTPUT are recent MW.
    // Gun ratings and input use pulse power, SHOT_COST gives the energy.
    PW_MODEL, PW_CLASS, PW_PRICE, PW_REPAIR, PW_CONDITION, PW_FAILED,
    PW_INPUT, PW_OUTPUT, PW_RATING, PW_LIMIT, PW_REQUEST,
    PW_BOOST_COST, PW_BOOST_WEAR, PW_BOOST_TIME, PW_BOOST_LEFT,
    PW_BOOST_GAIN, PW_BOOST_WAIT, PW_COOLDOWN, PW_BOOST_REASON,
    // id=PW_BATTERY or PW_CAPACITOR. CHARGE_RATE is the live input limit.
    PW_CHARGE, PW_CAPACITY, PW_CHARGE_RATE,
    // id=NavalGroup. Sector share 0..1. Regen in points/s.
    PW_FIELD, PW_FIELD_MAX, PW_SHARE, PW_REGEN,
    // id=NavalGroup. Damage if all energy lands on shield / bare hull.
    PW_WEAPON, PW_BARRELS, PW_SHOT_COST, PW_DAMAGE_SHIELD, PW_DAMAGE_HULL,
    PW_RELOAD, PW_RELOAD_TIME, PW_FIRE_REASON,
    // Global. Metres outside the detection radius, and remaining seconds
    // at fixed range and load including power limits and expiring boosts.
    PW_CLOAK_MARGIN, PW_CLOAK_RESERVE,
    // id=PowerSlot. Current activation pulse MW (separate from INPUT),
    // projected operating limit and extra repair credits for a new boost.
    PW_BOOST_DRAW, PW_BOOST_LIMIT, PW_BOOST_REPAIR,
    // As-new capacities: id=store for energy, id=sector for shield.
    PW_CAPACITY_RATING, PW_FIELD_RATING,
    // Split of usable bus power after any cloak reservation (0..100)
    // and resulting upper bound (MW). -1 in fixed-priority mode.
    PW_DISTRIBUTION, PW_BUDGET,
    // Global. Unmet request (MW), seconds to full / empty at current
    // battery flow (0 at equilibrium). Per group: seconds until a shot
    // after reservations, excluding aim, -1 if impossible within 180 s.
    PW_UNSERVED, PW_BATTERY_TIME, PW_SALVO_TIME,
    // CHARGING flags the temporary manual priority. USABLE_PEAK (MW)
    // is limited by both energy and output over the next full pulse.
    // Times in seconds to full charge / full peak, after reservations.
    PW_CHARGING, PW_USABLE_PEAK, PW_CHARGE_TIME, PW_PEAK_TIME,
    // Per slot. Change in MW with priority vs. automatic at the first
    // chargeable step (positive for additional generation or discharge).
    PW_CHARGE_DELTA,
    // At rest on this hull with the current maneuver feed. Maxima in
    // rad/s, rad/s² and kN·m. Yaw inertia in tonnes·m².
    PW_TURN_LIMIT, PW_TURN_ACCELERATION, PW_TORQUE, PW_INERTIA
};

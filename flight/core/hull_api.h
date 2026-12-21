#pragma once
// GALAXY only. INSTALL(module,0,0) pays for and fits one module in an
// open port. Query HULL,-1 for the current vessel and HULL,module for
// the exact quote. MODULE_BALANCE is signed, even when funds fall short.
enum HullKind { VESPER, SWIFT, ARGOS, HULL_COUNT };
enum HullModule { QUARTERS, INFIRMARY, HULL_MODULES };
// HULL_HP always describes the current vessel. During its own defence
// HULL_AFTER, MODULE_BROKEN, HULL_REPAIR and HULL_SERVICE project the
// current result (holding the deck while still fighting). HULL_SURRENDER
// gives the absolute integrity after losing or withdrawing. Zero ends play.
// In port REPAIR_HULL(part,HULL_REPAIR,HULL_RECEIPT) repairs the hull
// (part=-1) or one fitted module, charged once in OUTLAY.
enum HullKey {
    HULL_ID, HULL_BASE, HULL_FREE, HULL_SPENT,
    MODULE_PRICE, MODULE_INSTALLED, MODULE_BLOCK, MODULE_SEATS, MODULE_CAPACITY, MODULE_BALANCE,
    HULL_HP, HULL_DEFENDING, HULL_SURRENDER, HULL_AFTER, MODULE_BROKEN,
    HULL_REPAIR, HULL_SERVICE, HULL_RECEIPT, HULL_BILL
};
enum ModuleBlock { MODULE_READY, MODULE_FITTED, MODULE_PORT, MODULE_FUNDS, MODULE_LOCKED };

// GALAXY. Read YARD,HullKind for a quote including installed modules.
// VALUE is the candidate's trade-in value, CREDIT is the current hull's.
// COST = PRICE - CREDIT, BALANCE = CREDITS - DEBT - COST. A negative
// FREE or BALANCE shows the shortage. BUY_HULL(kind,YARD_SERIAL,0)
// rechecks the quote and consumes this serial on success. For id=-1
// SERIAL, SPENT and EARNED give total deals, purchases and trade-ins
// (already included in OUTLAY and SALES).
enum YardKey {
    YARD_PRICE, YARD_VALUE, YARD_CREDIT, YARD_COST, YARD_BALANCE, YARD_DEBT,
    YARD_BASE, YARD_CAPACITY, YARD_FREE, YARD_BLOCK, YARD_SERIAL, YARD_SPENT, YARD_EARNED,
    YARD_STOCK // + PowerSlot, returns (4 * PowerModel + grade) on a new ship
};
enum YardBlock { YARD_READY, YARD_OWNED, YARD_PORT, YARD_SPACE, YARD_FUNDS, YARD_LOCKED };

// GALAXY. RIG id = PowerSlot + PW_SLOTS * RigChoice. Zero choice reads
// the installed part. I..III buy a system or kinetic guns. ENERGY_I..III
// buy pulse guns. Swap exchanges two equal-size groups, including wear.
// RIG_ORDER(id, RIG_PRICE, RIG_TOKEN) rechecks the full quote in port.
// RIG_POWER + PowerKey projects that slot (or its sector) as in readPower.
// RIG with id=-1 gives campaign totals and the current repair bill.
enum RigChoice {
    RIG_CURRENT, RIG_REPAIR, RIG_SWAP, RIG_I, RIG_II, RIG_III,
    RIG_ENERGY_I, RIG_ENERGY_II, RIG_ENERGY_III, RIG_REMOVE, RIG_CHOICES
};
enum RigBlock { RIG_READY, RIG_SAME, RIG_INCOMPATIBLE, RIG_PORT, RIG_LOCKED, RIG_FUNDS };
enum RigKey {
    RIG_BLOCK, RIG_TOKEN, RIG_PRICE, RIG_CREDIT, RIG_DEBT, RIG_BALANCE,
    RIG_SPENT, RIG_EARNED, RIG_PAID, RIG_BILL, RIG_ADJUSTMENT,
    RIG_DRIVE_MW, RIG_CELL_MW, RIG_CELL_MJ, RIG_CAP_MW, RIG_FIELD_MW, RIG_CLOAK_MW,
    RIG_PULSE_MJ, RIG_MAX_SALVO, RIG_GUN_WARNINGS, RIG_RANGE, RIG_POWER
};
// RIG_POWER + any PowerKey stays fixed. Use a separate range for
// map projections of the same installed or proposed fittings.
enum CloakKey {
    CLOAK_CHANCE, CLOAK_SIGNATURE, CLOAK_SUPPLY
};

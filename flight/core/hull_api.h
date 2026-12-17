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
    YARD_BASE, YARD_CAPACITY, YARD_FREE, YARD_BLOCK, YARD_SERIAL, YARD_SPENT, YARD_EARNED
};
enum YardBlock { YARD_READY, YARD_OWNED, YARD_PORT, YARD_SPACE, YARD_FUNDS, YARD_LOCKED };

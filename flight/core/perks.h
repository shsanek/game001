#pragma once
#include "api.h"
#include "itemskills.h"
#include "perks_api.h"

// Р4. Values and scope of each rule are documented in progress-08B.md.
// Level determines the budget, *purchases* determine the open rows.
namespace perks {
constexpr int row(int id) {
    if (id == PERK_REBIRTH) return 1;
    if (id == PERK_FAULT) return 2;
    if (id == PERK_RALLY || id == PERK_TAUNT || id == PERK_LIFT) return 3;
    if (id == PERK_PRESSURE) return 5;
    return id < 0 || id >= PERK_COUNT ? -1 :
           id < PERK_SIGHT ? 1 : id < PERK_FLANK ? 2 : id < PERK_LINK ? 3 :
           id < PERK_RING ? 4 : id < PERK_IMPETUS ? 5 : id < PERK_DREAD ? 6 : 7;
}
using Mask = unsigned long long;
constexpr Mask bit(int id) { return id >= 0 && id < 64 ? 1ULL << id : 0; }
constexpr int count(Mask bits) {
    int n = 0;
    for (; bits; bits &= bits-1) ++n;
    return n;
}
constexpr int maximum(int a) {
    return a == SPEED ? 5 : a == CLOSE_SKILL || a == CLOSE_DEFENSE ? 3 : 4;
}
constexpr int actionAP(int id) {
    switch (id) {
        case PERK_REST: return 9;
        case PERK_IGNITION: return 1;
        case PERK_TAUNT: return 4;
        case PERK_EXCHANGE: case PERK_PASSAGE: return 3;
        case PERK_AEGIS: case PERK_RALLY: return 5;
    }
    return -1;
}
constexpr int actionFatigue(int id) {
    switch (id) {
        case PERK_REST: return 0;
        case PERK_TAUNT: return 15;
        case PERK_IGNITION: case PERK_PASSAGE: return 20;
        case PERK_EXCHANGE: case PERK_AEGIS: case PERK_RALLY: return 25;
    }
    return -1;
}
constexpr int range(int id) {
    return id == PERK_RALLY ? 4 : id == PERK_TAUNT ? 3 :
           id == PERK_EXCHANGE || id == PERK_PASSAGE ? 1 : 0;
}
struct Tree {
    Mask known = 0;
    unsigned gift = 0, archiveLevel = 0;
    // Keep the original three 32-bit words. Bits 8..31 of the second word
    // were always zero. The low byte stays the three-attribute selection.
    static_assert(ATTRIBUTE_COUNT == 8 && PERK_COUNT <= 56);
    static constexpr int words = 3;
    template<class Visit> void fields(Visit v) {
        unsigned low = unsigned(known), packed = gift | (unsigned(known >> 32) << 8);
        v(low); v(packed); v(archiveLevel);
        known = low | (Mask(packed >> 8) << 32);
        gift = packed & 255u;
    }

    constexpr bool has(int id) const { return row(id) > 0 && (known & bit(id)); }
    constexpr int spent() const { return count(known); }
    constexpr bool returned(int level) const { return level >= 11 && has(PERK_ARCHIVE); }
    constexpr int points(int level) const {
        return (level < 11 ? level-1 : 10) + returned(level) - spent();
    }
    constexpr int xpPercent(int level) const {
        return has(PERK_ARCHIVE) && level < 11 ? 120 : 100;
    }
    constexpr bool ready(int level, int id) const {
        return row(id) > 0 && !has(id) && row(id)-1 <= spent() && points(level) > 0;
    }
    bool learn(int level, int id, int mask = 0) {
        if (!ready(level,id) || level > 33) return false;
        if (id == PERK_SURGE) {
            if (mask < 0 || mask >= (1<<ATTRIBUTE_COUNT) || count(mask) != 3) return false;
            gift = unsigned(mask);
        } else if (mask) return false;
        if (id == PERK_ARCHIVE) archiveLevel = unsigned(level);
        known |= bit(id);
        return true;
    }
    bool valid(int level) const {
        if (level < 1 || level > 33 || known >= bit(PERK_COUNT) || points(level) < 0 ||
            (has(PERK_SURGE) ? gift >= bit(ATTRIBUTE_COUNT) || count(gift) != 3 : gift != 0) ||
            (has(PERK_ARCHIVE) ? archiveLevel < 2 || archiveLevel > unsigned(level) : archiveLevel != 0))
            return false;
        // A set of purchases has a legal order iff it can be bought in
        // ascending row order. A count alone would accept seven row-7 perks.
        int n = 0;
        for (int r = 1; r <= 7; ++r)
            for (int id = 0; id < PERK_COUNT; ++id)
                if (row(id) == r && has(id)) {
                    if (n < r-1) return false;
                    ++n;
                }
        return true;
    }
    constexpr int bonus(int attr, int raw) const {
        const int extra = (gift & bit(attr)) ? maximum(attr) : 0;
        const bool scale = (attr == HEALTH && has(PERK_FRAME)) || (attr == WILL && has(PERK_WILL));
        return extra + (scale ? (raw + extra)/4 : 0);
    }
    constexpr int read(int level, int id, int key) const {
        if (row(id) < 0) return -1;
        switch (key) {
            case PERK_ROW: return row(id);
            case PERK_SPENT: return spent();
            case PERK_KNOWN: return has(id);
            case PERK_READY: return ready(level,id);
            case PERK_MASK: return int(gift);
            case PERK_RETURNED: return returned(level);
            case PERK_XP: return xpPercent(level);
            case PERK_AP: return actionAP(id);
            case PERK_RANGE: return range(id);
            case PERK_FATIGUE: return actionFatigue(id);
            case PERK_GIFT_VALUE: return id < ATTRIBUTE_COUNT ? maximum(id) : -1;
        }
        return -1;
    }

    constexpr int injuryFactor() const { return has(PERK_FRACTURE) ? 66 : 100; }
    // Maximum candidate threshold, in percent. Check the absolute floor
    // before modifiers. Keep both 1.25 factors and the 0.66 perk exact.
    constexpr int injuryLimit(int loss, int maxHP, bool head = false, bool resistant = false, int type = CONTACT) const {
        if (loss < 10 || maxHP <= 0) return 0;
        const int threshold = itemskills::injuryThreshold(type);
        return int(10000000000LL*loss/(1LL*maxHP*injuryFactor()*threshold*(head?125:100)*(resistant?125:100)));
    }
    constexpr int fatigueCost(int type, int base) const {
        return has(itemskills::mastery(type)) ? (3*base+3)/4 : base;
    }
    constexpr int dodge(int initiative2) const {
        return has(PERK_FLICKER) && initiative2 > 0 ? initiative2*15/200 : 0;
    }
    constexpr int anticipate(int rangeDefense, int distance) const {
        const int extra = (10+rangeDefense)*distance/10;
        return !has(PERK_ECHO) ? 0 : extra < 10 ? 10 : extra;
    }
    constexpr double moralePenalty(int resolve) const {
        return !has(PERK_DREAD) ? 0 : resolve*15 >= 2000 ? 20 : resolve*.15;
    }
};
} // namespace perks

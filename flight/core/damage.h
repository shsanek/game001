#pragma once
#include "goods.h"
#include "api.h"
#include "itemskills.h"

// REFERENCE.md Б4, Р4. Single effects with per-impact multipliers.
// The two dock actions and the suit values are training data (progress-04B).
namespace damage {
struct Vitals {
    int hp, body, head;

    bool valid(int maxHP = 60, int maxBody = 100, int maxHead = 100) const;
    int read(int key) const;
};
constexpr Vitals fixture() { return {60, 100, 100}; }

inline bool Vitals::valid(int maxHP, int maxBody, int maxHead) const {
    return hp >= 0 && hp <= maxHP && body >= 0 && body <= maxBody &&
           head >= 0 && head <= maxHead;
}
inline int Vitals::read(int key) const {
    switch (key) {
        case HP: return hp;
        case MAX_HP: return fixture().hp;
        case BODY_ARMOR: return body;
        case MAX_BODY_ARMOR: return fixture().body;
        case HEAD_ARMOR: return head;
        case MAX_HEAD_ARMOR: return fixture().head;
    }
    return -1;
}

using Effect = itemskills::Effect;
constexpr Effect effect(int type, int distance=1) {
    auto e=itemskills::profile(type).effect;
    if(distance>1)e.power-=(distance-1)*itemskills::falloff(type);
    return e;
}
constexpr int criticalChance = 25;
constexpr int zoneChance(int type) {
    return type == COMB_PHASE || type == MINE_CHIP ? 0 : type == FORK_CROWN ? 100 :
           type == FORK_TOUCH ? criticalChance + 10 :
           type == PIKE_REACH ? criticalChance + 5 : criticalChance;
}

struct Loss {
    int wear, direct100, overflow, hp;
};

// A, B and D are integers after the relevant modifiers. Keep hundredths
// through the residual reduction and the zone multiplier. The secondary
// portion is truncated separately. See the rounding notes in progress-04B.
constexpr Loss calculate(int armor, int armorDamage, int regular, int percent, bool critical) {
    // At 100% direct the entire protection step is skipped, including wear.
    if (percent == 100) armor = 0;
    const int wear = armorDamage < armor ? armorDamage : armor;
    const int remaining = armor - wear;
    const int direct = regular * percent - 10 * remaining;
    const int extra = regular * (100 - percent) - 100 * wear;
    const int overflow = remaining == 0 && extra > 0 ? extra / 100 : 0;
    const int direct100 = direct > 0 ? direct : 0;
    return {wear, direct100, overflow, (direct100 + 100 * overflow) * (critical ? 3 : 2) / 200};
}

// The registry cases must compile identically for native C++ and Wasm.
static_assert(calculate(100, 60, 40, 25, false).wear == 60);
static_assert(calculate(100, 60, 40, 25, false).hp == 6);
static_assert(calculate(10, 60, 40, 25, false).hp == 30);
static_assert(calculate(0, 60, 40, 25, false).hp == 40);
static_assert(calculate(100, 60, 40, 25, true).hp == 9);
static_assert(calculate(10, 60, 40, 25, true).hp == 45);
static_assert(calculate(0, 60, 40, 25, true).hp == 60);
static_assert(calculate(100, 60, 40, 100, false).hp == 40);

// PERK_VEIL uses the original weight of both zones; PERK_LIFT does not
// change it. Millionths of min(1, .40 + max(0, load-15)^1.23 / 100).
// Table keeps both freestanding Wasm and native on the same integer path.
constexpr int veilScale(int load) {
    constexpr int scale[]={
        400000,410000,423457,438624,455022,472399,490600,
        509514,529063,549183,569824,590947,612517,634504,
        656884,679635,702738,726176,749933,773996,798352,
        822990,847899,873070,898494,924163,950069,976206
    };
    return load<=15 ? scale[0] : load>=43 ? 1000000 : scale[load-15];
}
struct Modifiers {
    bool crown = false, veil = false, aegis = false, flare = false, locked = false;
    int plating = 0; // sum BEFORE impact when PERK_HULL is active
    bool weakened = false;
    bool fault = false;
    int savedHP = 0;
    int armorLoad = 0; // reconstructed from the two fixed armor slots on restore
    constexpr int power() const { return (flare ? 125 : 100) * (fault ? 120 : 100) / 100; }
    constexpr int received() const { return (veil ? veilScale(armorLoad) : 1000000) / (aegis ? 2 : 1); }
    constexpr int armor2000() const { return 2000-plating; }
    constexpr unsigned flags() const {
        return crown | (veil<<1) | (aegis<<2) | (flare<<3) | (locked<<4) | (weakened<<5) |
               (fault<<6) | (savedHP<<7);
    }
};
struct Result {
    int zoneRoll, regularRoll, armorRoll, armorBefore, hpBefore;

    Modifiers mods{};
    int threshold = criticalChance; // derived from immutable action ID
    // CRITICAL historically selects the helmet slot. ZONE_PERCENT is
    // authoritative for the HP multiplier even on a protected helmet.
    bool critical() const { return zoneRoll > 0 && (mods.locked || zoneRoll <= threshold); }
    bool valid(int type, int maxHP = fixture().hp, int maxArmor = 100) const {
        const auto e = effect(type);
        return threshold == zoneChance(type) && zoneRoll >= 1 && zoneRoll <= 100 && e.contains(regularRoll) && e.contains(armorRoll) &&
               hpBefore > 0 && hpBefore <= maxHP && armorBefore >= 0 &&
               armorBefore <= maxArmor;
    }
    int armorDamage(Effect e) const {
        return int(1LL * armorRoll * e.power * e.armorPercent * mods.power() * mods.armor2000() /
                   (2000000000LL * (mods.aegis ? 2 : 1) * (mods.weakened ? 2 : 1)));
    }
    Loss impact(Effect e) const {
        const int regular = int(1LL * regularRoll * e.power * mods.power() * mods.received() /
                                (mods.weakened ? 20000000000LL : 10000000000LL));
        auto result = calculate(armorBefore, armorDamage(e), regular, e.directPercent, critical() && !mods.crown);
        if (result.hp > hpBefore) result.hp = hpBefore;
        return result;
    }
    Loss loss(Effect e) const {
        auto result = impact(e);
        if (mods.savedHP) result.hp = hpBefore > mods.savedHP ? hpBefore - mods.savedHP : 0;
        return result;
    }
    int hpAfter(Effect e) const { return mods.savedHP ? mods.savedHP : hpBefore - impact(e).hp; }
    double read(int key, int type, int maxHP = fixture().hp,int distance=1) const {
        if (!valid(type,maxHP,gear::ceiling(critical() ? HELMET : SUIT))) return -1;
        const auto e = effect(type,distance);
        const auto delta = loss(e);
        switch (key) {
            case ZONE_ROLL: return zoneRoll;
            case CRITICAL: return critical();
            case REGULAR_ROLL: return regularRoll;
            case ARMOR_ROLL: return armorRoll;
            case POWER_PERCENT: return e.power * mods.power() * (mods.weakened ? .005 : .01);
            case ZONE_PERCENT: return critical() && !mods.crown ? 150 : 100;
            case RECEIVED_PERCENT: return mods.received()/10000.;
            case PLATING_PERCENT: return mods.armor2000() / (mods.aegis ? 40. : 20.);
            case ARMOR_PERCENT: return e.armorPercent;
            case ARMOR_DAMAGE: return armorDamage(e);
            case DIRECT_PERCENT: return e.directPercent;
            case ARMOR_BEFORE: return armorBefore;
            case ARMOR_LOST: return delta.wear;
            case ARMOR_AFTER: return armorBefore - delta.wear;
            case DIRECT_DAMAGE: return delta.direct100 / 100.0;
            case OVERFLOW_DAMAGE: return delta.overflow;
            case HP_BEFORE: return hpBefore;
            case HP_LOST: return delta.hp;
            case HP_AFTER: return hpAfter(e);
            case REBIRTH_HP: return mods.savedHP;
            case FAULT_ACTIVE: return mods.fault;
        }
        return -1;
    }
};

inline Result apply(Vitals &vitals, int type, int (*roll)(int sides), int maxHP = fixture().hp, Modifiers mods = {},int distance=1) {
    if (!vitals.hp || !vitals.valid(maxHP,gear::ceiling(SUIT),gear::ceiling(HELMET)) || !roll) return {};
    const auto e = effect(type,distance);
    const int sides = e.high - e.low + 1;
    const int zone = roll(100);
    const int threshold = zoneChance(type);
    if (!threshold) mods.locked = false;
    int &armor = mods.locked || zone <= threshold ? vitals.head : vitals.body;
    // The two independent rolls always occur, including on an empty zone.
    const Result event{zone, e.low - 1 + roll(sides), e.low - 1 + roll(sides), armor, vitals.hp, mods, threshold};
    const auto loss = event.loss(e);
    armor -= loss.wear;
    vitals.hp -= loss.hp;
    return event;
}
} // namespace damage

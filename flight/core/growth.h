#pragma once
#include "turns.h"

// Р3. A level is earned from total XP. Its attribute choice may be deferred.
// These thresholds and the share calculation also serve smaller future crews.
namespace growth {
constexpr int maximum = 33;
constexpr int regular = 11;
constexpr int thresholds[regular+1] = {0,0,200,500,1000,2000,3500,5000,7000,9000,12000,15000};
constexpr int threshold(int level) {
    if (level < 1 || level > maximum) return -1;
    const int n = level - regular;
    return n <= 0 ? thresholds[level] : thresholds[regular] + 4000*n + 500*n*(n-1);
}
constexpr int levelFor(int xp) {
    int level = 1;
    while (level < maximum && xp >= threshold(level+1)) ++level;
    return level;
}
constexpr int count(unsigned mask) {
    int n = 0;
    for (; mask; mask &= mask-1) ++n;
    return n;
}
constexpr bool three(unsigned mask) { return mask < (1u<<ATTRIBUTE_COUNT) && count(mask) == 3; }

// Fixed-point units divisible by five and every possible number of recipients.
// Splits and all multiplicative bonuses stay exact through a complete fight.
static_assert(field::crew <= 12);
using Wide = long long;
constexpr Wide scale = 5 * 27720;
constexpr Wide share(int reward, int participants, bool finisher) {
    return participants > 0 && participants <= field::crew && reward > 0 ?
        Wide(reward)*(scale/5)*(4 + (finisher ? participants : 0))/participants : 0;
}
struct Modifiers {
    int rosterCount;
    int background = 100;
    int perk = 100;
    bool beginner = false;
    int trait = 100;
    int training = 100;

    // Published factors are multiples of 5%. Round down once, at settlement.
    // The full roster matters only for the small-company penalty.
    constexpr int apply(Wide raw) const {
        const int small = rosterCount == 1 ? 70 : rosterCount == 2 ? 85 : 100;
        return int(raw*17*(small/5)*(background/5)*(perk/5)*(beginner ? 22 : 20)*
                   (trait/5)*(training/5)/(scale*20*20*20*20*20*20*20));
    }
};

// The current training scenario has six opponents. The test reward comes
// from Р3's worked example. Campaign encounters supply their own values.
constexpr int trainingReward = 150;
constexpr int enemies = field::units-field::crew;
constexpr int enemySlots = field::slots-field::crew;
struct Credit {
    Wide raw{};
    int finishes{};
};
struct Ledger {
    // At most one award per defeated opponent. Record exactly who was present
    // then, independent of later withdrawals, casualties and journal truncation.
    unsigned eligible[enemySlots];

    void record(int victim, const turns::Schedule& queue) {
        if (victim < field::crew || !field::validUnit(victim)) return;
        const auto& target = queue.people[victim];
        const int by = target.gear.eliminatedBy;
        auto& mask = eligible[victim-field::crew];
        if (mask || target.vitals.hp || by < 0 || by >= field::crew || !queue.people[by].present()) return;
        for (int i = 0; i < field::crew; ++i)
            if (queue.people[i].present()) mask |= 1u<<i;
    }
    template<class Reward> Credit credit(int slot, const turns::Schedule& queue, Reward reward) const {
        Credit result{};
        if (slot < 0 || slot >= field::crew) return result;
        for (int i = 0; i < enemySlots; ++i) {
            if (!(eligible[i] & (1u<<slot))) continue;
            const int victim = field::crew+i;
            const bool last = queue.people[victim].gear.eliminatedBy == slot;
            result.raw += share(reward(victim),count(eligible[i]),last);
            result.finishes += last;
        }
        return result;
    }
    bool valid(const turns::Schedule& queue) const {
        unsigned present = 0;
        for (int i = 0; i < field::crew; ++i) if (queue.people[i].present()) present |= 1u<<i;
        for (int i = 0; i < enemySlots; ++i) {
            const unsigned mask = eligible[i];
            if (!mask) continue; // pre-v11 eliminations lack an attendance record
            const auto& target = queue.people[field::crew+i];
            const int by = target.gear.eliminatedBy;
            if (mask >= (1u<<field::crew) || (mask & present) != present || target.vitals.hp ||
                by < 0 || by >= field::crew || !(mask & (1u<<by))) return false;
        }
        return true;
    }
};
struct Record {
    // One byte per earned choice, including the 22 veteran levels.
    unsigned picks[(maximum-1)/4];
    int battles, victories, finishes, lastOutcome, lastXP, lastFinishes;
    unsigned mask(int row) const { return (picks[row/4] >> (8*(row%4))) & 255u; }
    int allocated() const {
        int n = 0;
        while (n < maximum-1 && mask(n)) ++n;
        return n;
    }
    bool choose(int level, unsigned selected) {
        const int row = allocated();
        if (row >= level-1 || !three(selected)) return false;
        picks[row/4] |= selected << (8*(row%4));
        return true;
    }
    bool valid(int level, int xp) const {
        if (xp < 0 || level != levelFor(xp) || xp > threshold(maximum) ||
            battles < 0 || victories < 0 || victories > battles || finishes < 0 ||
            finishes > Wide(battles)*enemySlots || lastOutcome < ONGOING || lastOutcome > RETREATED ||
            lastXP < 0 || lastXP > xp || lastFinishes < 0 || lastFinishes > enemySlots || lastFinishes > finishes ||
            (lastOutcome == VICTORY && !victories) ||
            (lastOutcome && !battles) || (!lastOutcome && (lastXP || lastFinishes))) return false;
        const int n = allocated();
        if (n >= level) return false;
        for (int i = 0; i < maximum-1; ++i)
            if (i < n ? !three(mask(i)) : mask(i) != 0) return false;
        return true;
    }
    static constexpr int words = (maximum-1)/4 + 6;
    template<class Visit> void fields(Visit v) {
        for (auto& pick : picks) v(pick);
        v(battles); v(victories); v(finishes); v(lastOutcome); v(lastXP); v(lastFinishes);
    }
};
} // namespace growth

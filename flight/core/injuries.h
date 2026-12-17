#pragma once
#include "perks.h"

// Б5 / К2. The kinetic and thermal sets are the two profiles used by the
// stage-09 test encounter. See progress-09A.md for sources and assumptions.
namespace injury {
constexpr unsigned bit(int i) { return 1u << i; }
constexpr int temporary = MEMORY_LOSS;
static_assert(INJURY_TYPES < 32);
constexpr unsigned temporaryMask = bit(temporary)-1;
constexpr unsigned permanentMask = (bit(INJURY_TYPES)-1) ^ temporaryMask;

struct Rule { int threshold, minDays, maxDays; };
constexpr Rule rules[] = {
    {50,5,7}, {50,5,7}, {50,5,7}, {25,2,3}, {25,2,3}, {50,5,7},
    {25,3,5}, {25,3,4}, {25,3,4}, {50,4,6}, {25,2,3}, // kinetic, suit
    {25,3,5}, {50,3,5}, {60,6,9}, {50,3,5},          // kinetic, helmet
    {25,2,3}, {50,4,5}, {25,3,4}, {50,4,6}           // thermal, suit / helmet
};
static_assert(sizeof(rules)/sizeof(*rules) == temporary);

constexpr bool matches(int i, int action, bool head) {
    if (!itemskills::ranged(action)) return i < LEG_BURN && (i >= NOSE_BREAK) == head;
    return i >= LEG_BURN && i < temporary && (i >= FACE_BURN) == head;
}
constexpr unsigned candidates(int action, bool head, int limit, unsigned current) {
    unsigned possible = 0;
    for (int i = 0; i < temporary; ++i)
        if (matches(i,action,head) && rules[i].threshold <= limit) possible |= bit(i);
    return possible & ~current;
}
constexpr int nth(unsigned mask, int index) {
    if (index >= 0)
        for (int i = 0; i < INJURY_TYPES; ++i)
            if ((mask & bit(i)) && index-- == 0) return i;
    return -1;
}

struct Effects {
    unsigned mask{};
    constexpr bool has(int i) const { return (mask & bit(i)) != 0; }
    constexpr int attribute(int key, int value) const {
        if (!mask) return value;
        const bool skill = key == CLOSE_SKILL || key == RANGE_SKILL;
        const bool defense = key == CLOSE_DEFENSE || key == RANGE_DEFENSE;
        const bool speed = key == SPEED;
        // Multiply effects in a fixed order and truncate once. A tiny
        // tolerance keeps whole-number results such as 100 * 1.15 exact.
        double result = value;
        if (skill) {
            if (has(ARM_BREAK)) result *= .5;
            if (has(FINGER_BRUISE)) result *= .95;
            if (has(HAND_CRACK)) result *= .80;
            if (has(HAND_CRUSH)) result *= .60;
            if (has(HAND_BURN)) result *= .75;
            if (has(STIFF_ELBOW)) result *= .80;
            if (has(GRIP_LOSS)) result *= .95;
            if (key == RANGE_SKILL && has(VISION_LOSS)) result *= .50;
        }
        if (key == CLOSE_DEFENSE) {
            if (has(ELBOW_CRACK)) result *= .75;
            if (has(STIFF_ELBOW)) result *= .70;
        }
        if (speed) {
            if (has(LEG_BREAK)) result *= .60;
            if (has(LEG_BRUISE)) result *= .80;
            if (has(ANKLE_TWIST)) result *= .80;
            if (has(LEG_BURN)) result *= .80;
            if (has(MEMORY_LOSS)) result *= .75;
            if (has(LIMP)) result *= .80;
            if (has(HEARING_LOSS)) result *= .90;
            if (has(SHOCK)) result *= .70;
        }
        if (skill || defense || speed) {
            if (has(SKULL_CRACK)) result *= .50;
            if (has(CONCUSSION)) result *= .50;
            if (!speed && has(FACE_BURN)) result *= .75;
            if (!skill && has(STIFF_KNEE)) result *= .60;
        }
        if (key == STAMINA) {
            if (has(RIB_BREAK)) result *= .60;
            if (has(RIB_CRACK)) result *= .70;
            if (has(THROAT_TRAUMA)) result *= .50;
            if (has(AIRWAY_BURN)) result *= .60;
            if (has(LUNG_SCAR)) result *= .60;
            if (has(BREATH_LOSS)) result *= .90;
        }
        if (key == WILL) {
            if (has(MEMORY_LOSS)) result *= 1.15;
            if (has(SHOCK)) result *= .60;
        }
        if (key == HEALTH && has(WEAK_HEART)) result *= .70;
        return int(result + 1e-9);
    }
    constexpr int extraMove() const {
        return 2*has(LEG_BREAK)+has(LEG_BRUISE)+has(ANKLE_TWIST)+has(LEG_BURN)+has(LIMP);
    }
    constexpr int apLoss() const { return 3*has(SHOULDER_SHIFT)+2*has(AIRWAY_BURN); }
    constexpr int recoveryLoss() const { return 5*has(NOSE_BREAK)+10*has(THROAT_TRAUMA); }
    constexpr int sight() const {
        const int range = 7 - 2*(has(FACE_BURN)+has(SKULL_CRACK)+has(CONCUSSION)+has(VISION_LOSS));
        return range > 0 ? range : 1;
    }
    constexpr int xp() const { return has(MEMORY_LOSS) ? 75 : 100; }
    constexpr bool contentInReserve() const {
        return has(STIFF_ELBOW) || has(STIFF_KNEE) || has(LUNG_SCAR) || has(LIMP) || has(SHOCK) || has(WEAK_HEART);
    }
};

struct Record : Effects {
    int days[temporary]{};
    static constexpr int words = 1+temporary;
    template<class Visit> void fields(Visit v) {
        v(mask);
        for (auto& d : days) v(d);
    }
    bool valid() const {
        if (mask >= bit(INJURY_TYPES)) return false;
        for (int i=0; i<temporary; ++i)
            if (days[i] < 0 || days[i] > rules[i].maxDays || has(i) != (days[i] != 0)) return false;
        return true;
    }
    template<class Die> int inflict(int action, bool head, int limit, Die die) {
        const unsigned possible = candidates(action,head,limit,mask);
        if (!possible) return -1;
        const int i = nth(possible,die(perks::count(possible))-1);
        mask |= bit(i);
        days[i] = rules[i].minDays-1+die(1+rules[i].maxDays-rules[i].minDays);
        return i;
    }
    int read(int index, int key, unsigned prior) const {
        const int i = nth(mask,index);
        if (i < 0) return -1;
        switch (key) {
            case INJURY_TYPE: return i;
            case PERMANENT: return i >= temporary;
            case DAYS_LEFT: return i < temporary ? days[i] : 0;
            case NEW_INJURY: return !(prior & bit(i));
        }
        return -1;
    }
    // Called at the daily supply tick, independently of hourly HP healing.
    // Stage 13 may supply the number of treatment days earned per paid day.
    void treat(int& medicine, int progress = 1) {
        if (progress <= 0) return;
        for (int i = 0; i < temporary && medicine > 0; ++i) {
            if (!days[i]) continue;
            --medicine;
            if (days[i] > progress) days[i] -= progress;
            else { days[i] = 0; mask &= ~bit(i); }
        }
    }
};

struct FateRoll {
    int fate = SAFE, chance = 0, roll = 0, permanent = -1;
};
template<class Die> FateRoll casualty(unsigned existing, bool survivor, bool retreating,
                                      bool finalLoss, bool indirect, Die die) {
    const unsigned pool = permanentMask & ~existing;
    if (!pool || retreating || finalLoss || indirect) return {LOST};
    const int chance = survivor ? 90 : 33, roll = die(100);
    if (roll > chance) return {LOST,chance,roll};
    return {RESCUED,chance,roll,nth(pool,die(perks::count(pool))-1)};
}
enum class Activity { Travel, Camp, Escort };
constexpr int hourlyHP(Activity activity) { return activity == Activity::Travel ? 1 : 2; }
} // namespace injury

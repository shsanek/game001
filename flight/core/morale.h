#pragma once
#include "turns.h"

// B5. The standalone fixture uses the resolve of the registry example.
namespace morale {
constexpr int baseResolve = 60;
// Keep the +10 lower bound used in 05A. Published interpretations of
// the cap differ. See progress-16A.md for the two sources.
constexpr double pressureBonus(int xp) { return xp>=400 ? 10 : 50-.1*xp; }
constexpr int resolve(int spirit, int will = baseResolve) {
    return spirit == CONFIDENT ? will : will * field::percent(spirit) / 100;
}
constexpr int threshold(double chance) { return chance > 95 ? 95 : chance < 0 ? 0 : int(chance); }
constexpr double wound(int hp, int maximum) { return -40.0 * (maximum - hp) / maximum; }
static_assert(threshold(60 + 3*2 - 3 + wound(45,60)) == 53);
static_assert(field::percent(CONFIDENT) == 110 && field::percent(STEADY) == 100 &&
              field::percent(WAVERING) == 90 && field::percent(BREAKING) == 80 &&
              field::percent(FLEEING) == 70);

constexpr int lower(int from) {
    return from == CONFIDENT ? STEADY : from == STEADY ? WAVERING : from + 1;
}
constexpr int raise(int from) {
    return from == STEADY ? CONFIDENT : from == WAVERING ? STEADY : WAVERING;
}
constexpr bool positive(int cause) { return cause == ENEMY_LOST || cause == RECOVER || cause == RALLIED; }

struct Check {
    unsigned sequence, round;
    int actor, source, cause, distance, allies, enemies, before, chance, roll;
    bool lone = false, revived = false;
    int after() const {
        if (cause == MAP_EDGE) return BREAKING;
        if (positive(cause)) return roll <= chance ? raise(before) : before;
        return roll > chance ? lower(before) : before;
    }
    int read(int key, int will = baseResolve) const {
        switch (key) {
            case ACTOR: return actor;
            case SOURCE: return source;
            case CAUSE: return cause;
            case DISTANCE: return distance;
            case ALLIES: return allies;
            case ENEMIES: return enemies;
            case BEFORE: return before;
            case AFTER: return after();
            case RESOLVE: return resolve(before,(lone ? 115*will/100 : will) + (revived ? 15 : 0));
            case CHANCE: return chance;
            case CHECK_ROLL: return roll;
        }
        return -1;
    }
    static constexpr int words = 11;
    template<class Visit> void fields(Visit v) {
        v(sequence); v(round); v(actor); v(source); v(cause); v(distance);
        // Preserve the v7 field width. The low three bits count neighbours,
        // bit 3 captures the resolve modifier as it was during this check.
        int adjacent = allies | (lone ? 8 : 0) | (revived ? 16 : 0);
        v(adjacent);
        lone = adjacent&8;
        revived = adjacent&16;
        allies = adjacent&~24;
        v(enemies); v(before); v(chance); v(roll);
    }
    bool valid() const {
        return sequence && round && field::validUnit(actor) && field::validUnit(source) &&
            cause >= WOUNDED && cause <= RALLIED && distance >= 0 && distance <= field::estateGrid.columns - 1 + field::estateGrid.rows/2 &&
            allies >= 0 && allies <= field::maxContacts && enemies >= 0 && enemies <= field::maxContacts && allies+enemies <= field::maxContacts &&
            before >= STEADY && before <= FLEEING && (cause == RALLIED ? before >= WAVERING && distance >= 1 && distance <= 4 :
            (before == FLEEING) == (cause == RECOVER)) &&
            !(before == CONFIDENT && positive(cause)) && chance >= 0 && chance <= 95 &&
            roll >= 1 && roll <= 100;
    }
};
struct Journal {
    static constexpr int limit = 64;
    static constexpr int bytes = (1 + limit * Check::words) * 4;
    int count;
    Check rows[limit];

    void append(Check check) {
        if (count < limit) ++count;
        for (int i = count-1; i > 0; --i) rows[i] = rows[i-1];
        rows[0] = check;
    }
    bool valid(unsigned sequence, const field::Board& b, const turns::Schedule& s) const {
        if (count < 0 || count > limit) return false;
        int spirit[field::slots]{};
        for (int i = 0; i < b.extent; ++i) {
            spirit[i] = b.spirit[i];
            if (spirit[i] < STEADY || spirit[i] > FLEEING ||
                (spirit[i] == FLEEING) != bool(s.people[i].fledRound)) return false;
        }
        unsigned round = s.round;
        for (int i = 0; i < count; ++i) {
            const auto& c = rows[i];
            if (!c.valid() || c.allies+c.enemies>b.edges() || c.actor>=b.extent || c.source>=b.extent || c.sequence > sequence || c.round > round ||
                (c.round>=s.people[c.actor].arrival && c.after() != spirit[c.actor]) ||
                (c.revived && !b.profiles[c.actor].perks.has(PERK_REBIRTH)) ||
                (c.lone && !b.profiles[c.actor].perks.has(PERK_SOLITUDE)) ||
                (c.cause == RALLIED && !b.profiles[c.source].perks.has(PERK_RALLY))) return false;
            sequence = c.sequence;
            round = c.round;
            if(c.round>=s.people[c.actor].arrival)spirit[c.actor] = c.before;
        }
        if (count < limit) for (int state : spirit) if (state != STEADY) return false;
        return true;
    }
};

struct Neighbours { int allies, enemies; };
inline Neighbours neighbours(const field::Board& b, int id) {
    Neighbours n{};
    const int cell = b.positions[id];
    for (int d = 0; d < b.edges(); ++d) {
        const int to = b.adjacent(cell,d);
        if (!b.inContact(cell,to)) continue;
        const int other = b.tiles[to].occupant;
        if (other < 0) continue;
        if ((id < field::crew) == (other < field::crew)) ++n.allies;
        else if(!b.parley)++n.enemies;
    }
    return n;
}

// The board has a finite diameter. d^2.4 rounded to hundredths reproduces
// the published distance table without a platform-dependent libm call.
// Beyond 13 the negative check exceeds the 500% immunity threshold.
constexpr double lossDistance(int d) {
    constexpr double value[] = {0.0, 1.0, 5.28, 13.97, 27.86, 47.59, 73.72, 106.72, 147.03, 195.07, 251.19, 315.75, 389.08, 471.48};
    return d < 14 ? value[d] : 501;
}

struct Resolution {
    field::Board& b;
    turns::Schedule& s;
    Journal& journal;
    unsigned sequence;
    int (*die)(int);

    double odds(int id, bool good, Neighbours n, double modifier) const {
        return resolve(b.spirit[id],b.will(id)+s.people[id].revivalBonus()) +
               (good ? 0 : 3*n.allies) - 3*n.enemies + modifier;
    }

    void check(int id, int source, int cause, double modifier, int distance) {
        if (!s.people[id].present()) return;
        const int before = b.spirit[id];
        const bool good = positive(cause);
        if ((cause == RALLIED ? before < WAVERING : (before == FLEEING) != (cause == RECOVER)) ||
            (good && (before == CONFIDENT || b.perimeter(b.positions[id])))) return;
        const auto n = neighbours(b,id);
        if (cause == RECOVER && n.enemies) return;
        const double chance = odds(id,good,n,modifier);
        if (chance > 500) return;
        const Check c{sequence,s.round,id,source,cause,distance,n.allies,n.enemies,before,threshold(chance),die(100),b.isolated(id),s.people[id].revived};
        journal.append(c);
        b.spirit[id] = c.after();
        if (before == b.spirit[id]) return;
        auto& p = s.people[id];
        p.fledRound = b.spirit[id] == FLEEING ? s.round : 0;
        if (!p.fledRound) return;
        p.shielded = false;
        p.guarding = false;
        s.moveLast(id);
        // A newly fleeing member cannot fail a further negative check.
        // Each person therefore propagates at most once in this cascade.
        for (int i = 0; i < b.extent; ++i) {
            if (i == id || !s.people[i].present() || (i < field::crew) != (id < field::crew)) continue;
            const int d = b.distance(b.positions[i],b.positions[id]);
            check(i,id,ALLY_FLED,30 - .035*b.profiles[id].moraleValue + d*d*d,d);
        }
    }

    int rallyChance(int actor, int id, bool apply = false) {
        if (actor < 0 || actor >= field::crew || id < 0 || id >= field::crew ||
            id == actor || !s.people[actor].present() || !s.people[id].present() ||
            s.people[id].rallied || b.spirit[id] < WAVERING || b.perimeter(b.positions[id])) return -1;
        const int d = b.distance(b.positions[actor],b.positions[id]);
        if (d < 1 || d > perks::range(PERK_RALLY)) return -1;
        const double bonus = .4*resolve(b.spirit[actor],b.will(actor)+s.people[actor].revivalBonus());
        const double modifier = bonus - (b.spirit[id] == FLEEING ? 0 : 10*d);
        const int chance = threshold(odds(id,true,neighbours(b,id),modifier));
        if (apply) {
            s.people[id].rallied = true;
            check(id,actor,RALLIED,modifier,d);
        }
        return chance;
    }
    bool rally(int actor, bool apply) {
        bool eligible = false;
        for (int id=0; id<field::crew; ++id)
            if (rallyChance(actor,id,apply) >= 0) eligible = true;
        return eligible;
    }

    void damage(int id, int attacker, int amount) {
        const int hp = s.people[id].vitals.hp;
        const auto& tree = b.profiles[attacker].perks;
        const int will = resolve(b.spirit[attacker],b.will(attacker)+s.people[attacker].revivalBonus());
        if (hp && amount >= (tree.has(PERK_DREAD) ? 1 : 15))
            check(id,attacker,WOUNDED,wound(hp,b.profiles[id].health) - tree.moralePenalty(will),
                  b.distance(b.positions[id],b.positions[attacker]));
    }

    // Only the position of the lost ally is retained. It no longer counts
    // towards the adjacent team when the witnesses are checked.
    void lost(int id, int cell, int attacker) {
        const int xp = b.profiles[id].moraleValue;
        for (int i = 0; i < b.extent; ++i) {
            if (!s.people[i].present()) continue;
            const int d = b.distance(b.positions[i],cell);
            if ((id < field::crew) == (i < field::crew))
                check(i,id,ALLY_LOST,20 - .035*xp + lossDistance(d),d);
            else check(i,id,ENEMY_LOST,-30 + .04*xp - d*d*d + (i == attacker ? 15 : 0),d);
        }
    }

    void resetPressure() {
        for (int id = 0; id < b.extent; ++id)
            s.people[id].pressure = neighbours(b,id).enemies;
    }

    void entered(int actor, bool withdrawing) {
        const int cell = b.positions[actor];
        if (!withdrawing && actor < field::crew && b.perimeter(cell) &&
            b.spirit[actor] != BREAKING && b.spirit[actor] != FLEEING)
            check(actor,actor,MAP_EDGE,-1000,0);
        if (b.spirit[actor] == FLEEING || (actor < field::crew && withdrawing)) return;
        const int own = neighbours(b,actor).enemies;
        if (own > s.people[actor].pressure) s.people[actor].pressure = own;
        for (int d = 0; d < b.edges(); ++d) {
            const int other = b.adjacent(cell,d);
            if (!b.inContact(cell,other)) continue;
            const int target = b.tiles[other].occupant;
            if (target < 0 || (target < field::crew) == (actor < field::crew)) continue;
            const int count = neighbours(b,target).enemies;
            if (count <= s.people[target].pressure) continue;
            s.people[target].pressure = count;
            if (count > 1) check(target,actor,ENCIRCLED,pressureBonus(b.profiles[actor].moraleValue),1);
        }
    }

    void recover() {
        const int id = s.active();
        if (id < 0 || !s.people[id].fledRound || s.round <= s.people[id].fledRound) return;
        check(id,id,RECOVER,2.0*(s.round - s.people[id].fledRound),0);
    }
};
} // namespace morale

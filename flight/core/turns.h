#pragma once
#include "field.h"
#include "gear.h"
#include "perks.h"

namespace turns {
using field::units;
// REFERENCE.md Б1. Ordinary participants without traits, skills or conditions.
constexpr int allowance = 9;
constexpr int recovery = 15;

// Stage 03 test inputs only, independent of character or equipment balance.
// The first suit has 100 - 20 = 80 initiative. Mix both teams into one line.
struct Stats {
    int initiative, load, stamina;
    int capacity() const { return stamina > load ? stamina - load : 0; }
    int effective(int fatigue) const { return initiative - load - fatigue; }
};
constexpr Stats fixture(int id) {
    constexpr int base[field::slots] = {
        100, 99, 97, 96, 94, 93, 91, 90, 88, 87, 85, 84,
        98, 95, 92, 89, 86, 83, 96, 93, 90, 87, 84, 81
    };
    return {base[id], 20, 80};
}

// Keep quarter points for sorting. A wait affects the next order only,
// never the actor's current initiative. Positive values throughout fixture.
constexpr int priority(int initiative, bool waited) {
    return initiative * (waited ? 3 : 4);
}

struct Participant {
    int ap, fatigue, score;
    bool waited;
    damage::Vitals vitals;
    bool evacuated, started;
    unsigned fledRound;
    unsigned arrival = 0; // regenerated from a mine wave, zero for the original roster
    int pressure;
    gear::Loadout gear;
    Stats initial;
    int gearOwner, maxHP, startingHP, initialCharges;
    perks::Tree perks{};
    int startingBody = 0, startingHead = 0, startingDurability = 0;
    injury::Record injuries{};
    injury::Effects roundHealth{};
    int tauntedBy = -1, suppression = 0;
    bool rallied = false, lifeSpent = false, revived = false, roundRevived = false;
    int revivalBonus() const { return revived ? 15 : 0; }
    int burden() const { return gear.load(perks.has(PERK_LIFT)); }
    int maxAP() const { return allowance-injuries.apLoss(); }
    int recoveryRate() const { return recovery-injuries.recoveryLoss(); }
    Stats adjusted(injury::Effects effects) const {
        return {effects.attribute(SPEED,initial.initiative) + revivalBonus(),burden(),effects.attribute(STAMINA,initial.stamina)};
    }
    void adjustAfterInjury() {
        const int capacity = adjusted(injuries).capacity();
        if (fatigue > capacity) fatigue = capacity;
        if (ap > maxAP()) ap = maxAP();
    }
    // Persistent counters are reset at activation, not on resuming WAIT.
    // Flags cover movement between turns, including reactions.
    int misses = 0, flare = 0;
    bool switched = false, refunded = false, marked = false, shielded = false, first = false;
    bool stunned = false, deflecting = false, guarding = false;
    void lowerStances() { guarding = deflecting = false; }
    void control(field::Board& board, int id) const {
        if (stunned) board.noContact |= 1u<<id;
        else gear.control(board,id);
    }
    int swapAP() const { return perks.has(PERK_SWITCH) && !switched ? 0 : gear::swapAP; }
    int initiative2(int load, int tired) const {
        return 2*(injuries.attribute(SPEED,initial.initiative) + revivalBonus() - load) - (perks.has(PERK_TEMPO) ? tired : 2*tired);
    }
    int initiative2() const { return initiative2(burden(),fatigue); }
    int dodge() const { return perks.dodge(initiative2()); }
    int nextPriority() const {
        const int normal = perks.has(PERK_TEMPO) ? 2*initiative2() : priority(initiative2()/2,waited);
        return normal + (first ? 4000 : 0) - (fledRound ? 4000 : 0);
    }
    void kill(bool ownTurn) {
        if (perks.has(PERK_FLARE)) flare = 2;
        if (perks.has(PERK_IMPETUS) && ownTurn && !refunded) {
            ap = ap+4 > maxAP() ? maxAP() : ap+4;
            refunded = true;
        }
    }
    unsigned flags() const {
        return switched | (refunded<<1) | (marked<<2) | (shielded<<3) | (first<<4) |
               ((tauntedBy+1)<<5) | (rallied<<9) | (suppression<<10) | (lifeSpent<<16) |
               (revived<<17) | (roundRevived<<18) | (stunned<<19) | (deflecting<<20) | (guarding<<21) |
               (unsigned(gear.phase)<<22);
    }
    bool restoreFlags(unsigned bits) {
        switched = bits&1; refunded = bits&2; marked = bits&4; shielded = bits&8; first = bits&16;
        tauntedBy = int((bits>>5)&15)-1;
        rallied = bits&(1<<9); suppression = (bits>>10)&63;
        lifeSpent = bits&(1<<16); revived = bits&(1<<17); roundRevived = bits&(1<<18);
        stunned = bits&(1<<19); deflecting = bits&(1<<20); guarding = bits&(1<<21);
        gear.phase=int((bits>>22)&3);
        return gear.phase<=WILD_RELEASE && (!gear.phase || (gear.form==WILD_SPECIAL && present())) &&
               flags() == bits && (!switched || perks.has(PERK_SWITCH)) &&
               tauntedBy < field::crew && (!lifeSpent || perks.has(PERK_REBIRTH)) &&
               (!(revived || roundRevived) || lifeSpent) &&
               (!refunded || perks.has(PERK_IMPETUS)) && (!marked || perks.has(PERK_MARK)) &&
               (!shielded || perks.has(PERK_AEGIS)) && (!first || perks.has(PERK_IGNITION)) &&
               misses >= 0 && (!misses || perks.has(PERK_TUNING)) &&
               flare >= 0 && flare <= 2 && (!flare || perks.has(PERK_FLARE));
    }
    void patrolGrant(const gear::Loadout& kit,field::Profile& profile,gear::Patrol patrol={},int id=-1) {
        if(patrol.specialists){
            const auto k=patrol.member(id);
            profile=k.stats;
            profile.role=k.role;
            profile.moraleValue=k.value;
            initial.initiative=k.speed;
            initial.stamina=90;
            startingHP=maxHP=profile.health;
        }
        initial.load=kit.load();
        startingBody=kit.maximum(SUIT);
        startingHead=kit.maximum(HELMET);
        startingDurability=kit.maximum(MODULE)+kit.maximum(BACKUP);
        profile.vision=kit.vision();
    }
    int spent() const { return initialCharges - gear.totalCharges(); }
    bool present() const { return vitals.hp && !evacuated; }
};

struct Schedule {
    unsigned round;
    int extent = units;
    Participant people[field::slots];
    // Each waiting actor appends one slot after the surviving participants.
    // Once the first pass is over we resume without refreshing resources.
    int line[field::slots * 2];
    int cursor, length, firstPass, crewOnField;

    Stats statsFor(int id) const {
        return people[id].adjusted(people[id].injuries);
    }
    int remaining() const { return length - cursor; }
    int active() const { return cursor < length ? line[cursor] : -1; }
    bool objective=false, objectiveWon=false;
    bool ended() const { return !crewOnField || (objective ? objectiveWon : firstPass == crewOnField); }
    bool canWait() const {
        if (remaining() < 2) return false;
        const auto &p = people[active()];
        return !p.waited && p.ap > 0;
    }
    bool finished(int id) const {
        for (int i = cursor; i < length; ++i)
            if (line[i] == id) return false;
        return true;
    }

    // One stable sort per round. For this fixture identical scores stay
    // in deployment order. Legacy saves use the initial order plus waits.
    void rebuild() {
        firstPass = crewOnField = 0;
        for (int id = 0; id < extent; ++id) {
            if (!people[id].present()) continue;
            if (id < field::crew) ++crewOnField;
            int index = firstPass++;
            while (index && people[line[index - 1]].score < people[id].score) {
                line[index] = line[index - 1];
                --index;
            }
            line[index] = id;
        }
        length = firstPass;
        for (int i = 0; i < firstPass; ++i)
            if (people[line[i]].waited) line[length++] = line[i];
    }

    void beginRound() {
        ++round;
        for (int id = 0; id < extent; ++id) {
            auto &p = people[id];
            if (!p.present()) continue;
            p.gear.roundLoad = p.gear.load();
            p.roundHealth = p.injuries;
            p.roundRevived = p.revived;
            p.rallied = false;
            p.score = p.nextPriority();
            p.first = false;
            p.started = false;
            p.waited = false;
            p.ap = p.maxAP();
        }
        cursor = 0;
        rebuild();
    }

    void activate() {
        if (ended()) return;
        if (cursor == length) beginRound();
        auto &p = people[active()];
        p.revived = false;
        if (!p.started) {
            p.switched = p.refunded = p.shielded = false;
            p.lowerStances();
            p.fatigue = p.fatigue > p.recoveryRate() ? p.fatigue - p.recoveryRate() : 0;
        }
        if (p.stunned) p.ap = 0;
        p.started = true;
    }

    // Panic moves just the remaining slot. An already activated participant
    // keeps the remaining AP and cannot recover fatigue twice this round.
    void moveLast(int id) {
        for (int i = cursor; i + 1 < length; ++i) {
            if (line[i] != id) continue;
            const bool changing = i == cursor;
            for (; i + 1 < length; ++i) line[i] = line[i+1];
            line[i] = id;
            if (changing) activate();
            break;
        }
    }

    template<class Assign> void reset(Assign assign, int size=units, bool mission=false) {
        *this = {};
        objective=mission;
        extent=size;
        for (int id = 0; id < extent; ++id) {
            auto& p = people[id];
            p.vitals = damage::fixture();
            p.gear = gear::fixture(id);
            p.initial = fixture(id);
            p.gearOwner = id;
            p.maxHP = p.vitals.hp;
            assign(id,p);
            p.startingHP = p.vitals.hp;
            p.initialCharges = p.gear.totalCharges();
            p.startingBody = p.vitals.body;
            p.startingHead = p.vitals.head;
            p.startingDurability = p.gear.items[MODULE].condition + p.gear.items[BACKUP].condition;
        }
        beginRound();
        activate();
    }
    void reset() { reset([](int, Participant&){}); }

    // A casualty or evacuation can remove a deferred slot too. Do not
    // reorder survivors when several people have broken formation.
    void remove(int id) {
        if (!field::validUnit(id) || people[id].present()) return;
        const bool current = active() == id;
        int n = 0, passed = 0;
        for (int i = 0; i < length; ++i) {
            if (line[i] == id) { if (i < cursor) ++passed; }
            else line[n++] = line[i];
        }
        if (n == length) return;
        length = n;
        cursor -= passed;
        --firstPass;
        if (id < field::crew) --crewOnField;
        people[id].ap = 0;
        people[id].waited = false;
        people[id].tauntedBy = -1;
        people[id].lowerStances();
        people[id].stunned = false;
        for (auto& p : people) if (p.tauntedBy == id) p.tauntedBy = -1;
        if (ended()) {
            cursor = length;
            for (auto &p : people) p.ap = 0;
        } else if (current) activate();
    }

    bool advance(int actor, bool wait) {
        if (actor < 0 || actor != active() || (wait && !canWait())) return false;
        if (wait) {
            people[actor].waited = true;
            line[length++] = actor;
        } else {
            people[actor].ap = 0;
            people[actor].tauntedBy = -1;
            people[actor].stunned = false;
            people[actor].suppression = 0;
            if (people[actor].flare > 0) --people[actor].flare;
        }
        ++cursor;
        activate();
        return true;
    }

    int availableFatigue() const {
        if (active() < 0) return 0;
        return statsFor(active()).capacity() - people[active()].fatigue;
    }

    bool spend(int actor, int ap, int fatigue) {
        if (actor < 0 || actor != active() || ap < 0 || ap > people[actor].ap ||
            fatigue < 0 || fatigue > availableFatigue()) return false;
        people[actor].ap -= ap;
        people[actor].fatigue += fatigue;
        return true;
    }

    double read(int id, int key) const {
        const Stats stats = statsFor(id);
        const auto &p = people[id];
        switch (key) {
            case DEFLECTING: return p.deflecting;
            case GUARDING: return p.guarding;
            case STUN_TURNS: return p.stunned;
            case CHARGES: return p.gear.charges();
            case CHARGES_USED: return p.spent();
            case ELIMINATED_BY: return p.gear.eliminatedBy;
            case EVACUATED: return p.evacuated;
            case AP: return p.ap;
            case MAX_AP: return p.maxAP();
            case MAX_HP: return p.maxHP;
            case MAX_HEAD_ARMOR: return p.gear.maximum(HELMET);
            case MAX_BODY_ARMOR: return p.gear.maximum(SUIT);
            case FATIGUE: return p.fatigue;
            case MAX_FATIGUE: return stats.capacity();
            case BASE_INITIATIVE: return stats.initiative;
            case LOAD: return stats.load;
            case INITIATIVE: return p.initiative2() * .5;
            case EVADE_BONUS: return p.dodge();
            case ACTIVE_FLARE: return p.flare;
            case ACTIVE_AEGIS: return p.shielded;
            case ADAPTATION: return p.misses * 10;
            case TARGET_LOCK: return p.marked;
            case REBIRTH_ACTIVE: return p.revived;
            case REBIRTH_USED: return p.lifeSpent;
            case RALLIED_THIS_ROUND: return p.rallied;
            case ORDER_INITIATIVE: return p.score * .25;
            case HAS_WAITED: return p.waited;
            case FINISHED: return finished(id);
        }
        return p.vitals.read(key);
    }

    // Call after reading bounded fields and rebuilding the derived queue.
    bool valid(unsigned sequence, bool traded=false, gear::Patrol patrol={}, bool formation=false) const {
        // Survivors participated in every earlier round. Participants
        // removed mid-battle need not have completed all those rounds.
        const unsigned minimum = crewOnField ? unsigned(crewOnField) : 1;
        if (round == 0 || round - 1 > sequence / minimum || (!firstPass && !objective) ||
            cursor < 0 || cursor > length || (cursor == length) != ended()) return false;
        unsigned actions = sequence - (round - 1) * minimum;
        int seen[field::slots]{};
        bool pending[field::slots]{};
        for (int i = 0; i < length; ++i) {
            const int id = line[i];
            if (!field::validUnit(id) || id>=extent) return false;
            const auto &p = people[id];
            ++seen[id];
            if (i < cursor && !ended()) {
                if (!p.started) return false;
                if (id < field::crew) {
                    if (!actions) return false;
                    --actions;
                }
            }
            if (i >= cursor) {
                if (pending[id] || (i == cursor && !p.started)) return false;
                pending[id] = true;
                if (i > cursor && !p.started && p.ap != p.maxAP()) return false;
            }
        }
        for (int id = 0; id < extent; ++id) {
            const auto &p = people[id];
            const bool equipped=patrol.count && id>=field::crew && p.startingHP;
            const auto grant=equipped ? patrol.grant(id) : formation ? gear::trainingKit(p.gearOwner) : gear::Loadout{};
            if (p.gear.eliminatedBy>=extent || !p.gear.valid(id,!p.vitals.hp,p.gearOwner,traded && id<field::crew && p.startingHP,
                              equipped || formation ? &grant : nullptr)) return false;
            if (p.gear.phase && (round<=unsigned(p.gear.phase) || p.stunned)) return false;
            if (p.deflecting && (!p.present() ||
                !(p.gear.actions() & gear::bit(WHIP_RETURN)))) return false;
            if (p.guarding && (!p.present() || p.stunned || p.fledRound ||
                !(p.gear.actions() & gear::bit(GUARD_WALL)))) return false;
            if (p.stunned && (!p.present() || p.shielded ||
                              (active()==id && p.ap))) return false;
            if (p.tauntedBy >= 0 && (id < field::crew || !p.present() ||
                !people[p.tauntedBy].present() || !people[p.tauntedBy].perks.has(PERK_TAUNT))) return false;
            if ((p.rallied && (id >= field::crew || !p.startingHP)) ||
                (p.suppression && (id < field::crew || !p.startingHP)) ||
                (p.roundRevived && round == 1)) return false;
            if (!p.startingHP) {
                if (p.present() || p.vitals.hp || p.evacuated || p.score || p.ap || p.fatigue || p.started ||
                    p.fledRound || p.pressure || p.waited || p.injuries.mask || p.gear.eliminatedBy != -1) return false;
                continue;
            }
            Stats stats = p.adjusted(p.roundHealth);
            if (round == 1 && p.gear.roundLoad != p.initial.load) return false;
            // roundLoad is the raw equipment value, unchanged by growth.
            stats.load = p.gear.roundLoad - (p.gear.load() - p.burden());
            stats.initiative += (p.roundRevived ? 15 : 0) - p.revivalBonus();
            if (!p.vitals.valid(p.lifeSpent ? p.maxHP : p.startingHP,p.startingBody,p.startingHead) || p.ap < 0 || p.ap > p.maxAP() ||
                p.fatigue < 0 || p.fatigue > statsFor(id).capacity() ||
                seen[id] != (p.present() ? 1 + p.waited : 0) ||
                p.fledRound > round || p.pressure < 0 || p.pressure > field::maxContacts ||
                (p.evacuated && !p.vitals.hp)) return false;
            if (p.waited && (!p.present() || id >= field::crew || !p.started)) return false;
            if (!pending[id] && p.ap != 0) return false;
            if (round == 1) {
                if (p.score != priority(stats.effective(0), false)) return false;
            } else {
                // A recovered participant keeps this round's sorting penalty.
                const int limit = p.started || p.roundHealth.mask != p.injuries.mask ? stats.capacity() : p.fatigue;
                // Bound before adding/subtracting the sorting offsets. Even
                // positive initiative can fall below 4*minimum after WAIT.
                const int minimum = stats.effective(limit);
                const int lower = minimum * (minimum < 0 ? 4 : 3);
                if (p.score < lower - 4000 || p.score > 4 * stats.effective(0) + 4000) return false;
                const auto possible = [&](int score, int factor) {
                    return score >= factor * stats.effective(limit) &&
                           score <= factor * stats.effective(0) && score % factor == 0;
                };
                const auto eligible = [&](int score) {
                    if (p.perks.has(PERK_TEMPO))
                        return score >= 4*stats.effective(0)-2*limit &&
                               score <= 4*stats.effective(0) && score%2 == 0;
                    return possible(score,4) || (id < field::crew && possible(score,3));
                };
                if (!eligible(p.score) && !eligible(p.score+4000) &&
                    (!p.perks.has(PERK_IGNITION) || !eligible(p.score-4000))) return false;
            }
        }
        return true;
    }
};
} // namespace turns

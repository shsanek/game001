#pragma once
#include "combat.h"
#include "debrief.h"

namespace voyage {
// The test departure borrows the medium initial supplies of the standard
// origin. Only the campaign clock (stage 11) will supply partial days.
constexpr int startingMedicine = 20;
struct Stores {
    int medicine = startingMedicine;
    debrief::Cargo cargo{};
    static constexpr int words = 1 + debrief::Cargo::words;
    template<class Visit> void fields(Visit v) {
        v(medicine);
        cargo.fields(v);
    }
    bool valid(const roster::Company& company) const {
        return medicine >= 0 && medicine <= startingMedicine && cargo.valid(company);
    }
    bool canRest(const roster::Company& company) const {
        for (int i = 0; i < company.count; ++i) {
            const auto& m = company.members[i];
            if (m.hp < m.value(HEALTH) || (medicine && (m.injuries.mask & injury::temporaryMask))) return true;
        }
        return false;
    }
    void restDay(roster::Company& company) {
        // Stable identity order makes the last unit of medicine independent
        // of a swap. No medical points are needed for ordinary HP recovery.
        for (int i = 0; i < company.count; ++i) {
            auto& m = company.members[i];
            m.healHours(24,injury::Activity::Camp);
            m.injuries.treat(medicine);
        }
    }
};

inline int limit(const combat::Entry& row, const roster::Company& company, const field::Board& b) {
    const auto& a = row.attempt;
    const bool resistant = a.victim < company.deployed() && (company.at(a.victim).traits & (1<<RESISTANT));
    const auto loss = row.result.loss(damage::effect(a.type,a.distance(b)));
    return b.profiles[a.actor].perks.injuryLimit(loss.hp,b.profiles[a.victim].health,
                                                row.result.critical(),resistant,a.type);
}

struct Report {
    injury::FateRoll fate[field::crew]{};
    template<class Die> void resolve(const roster::Company& company, const turns::Schedule& queue,
                                     int result, Die die) {
        *this = {};
        if (company.origin != VOYAGE || !result) return;
        for (int i=0; i<company.deployed(); ++i) {
            const auto& p = queue.people[i];
            if (p.vitals.hp) continue;
            const auto& m = company.at(i);
            // The test crew can evacuate a downed member only if they
            // control the site. No scripted final-loss actions in this set.
            fate[i] = injury::casualty(m.injuries.mask,m.traits & (1<<SURVIVOR),
                                       p.fledRound || result != VICTORY,false,
                                       p.gear.eliminatedBy == i,die);
        }
    }
    injury::Record health(const turns::Schedule& queue, int slot) const {
        auto updated = queue.people[slot].injuries;
        if (fate[slot].permanent >= 0) updated.mask |= injury::bit(fate[slot].permanent);
        return updated;
    }
    int hp(const turns::Schedule& queue, int slot) const {
        // Minimum live HP is a stage-09 test input for a successful rescue.
        return fate[slot].fate == RESCUED ? 1 : queue.people[slot].vitals.hp;
    }
    void apply(roster::Company& company, const turns::Schedule& queue) const {
        // Work backwards. Moving a survivor must never associate them with
        // the gear or medical record of someone removed earlier in the loop.
        for (int i=company.deployed()-1; i>=0; --i) {
            if (fate[i].fate == LOST) {
                company.release(i);
                continue;
            }
            const auto& p = queue.people[i];
            auto& m = company.at(i);
            m.injuries = health(queue,i);
            m.hp = hp(queue,i);
            m.body = p.vitals.body;
            m.head = p.vitals.head;
            m.kit = p.gear;
            m.kit.eliminatedBy = -1;
            m.kit.roundLoad = m.kit.load();
        }
    }
};

constexpr int battleWords = field::units*(injury::Record::words+1) + combat::Journal::limit;
template<class Visit>
void battleFields(turns::Schedule& s, combat::Journal& j, Visit v) {
    for (int id=0;id<s.extent;++id) {
        auto& p=s.people[id];
        p.injuries.fields(v);
        v(p.roundHealth.mask);
    }
    for (auto& row : j.rows) v(row.injury);
}

// Rebuild historical modifiers backwards. A new condition affects the
// *next* action, never the action that caused it. No RNG calls on restore.
inline bool rebuild(const roster::Company& company, turns::Schedule& queue, combat::Journal& j, field::Board& b) {
    if (j.count < 0 || j.count > combat::Journal::limit) return false;
    unsigned masks[field::slots]{}, initial[field::slots]{};
    for (int id=0; id<queue.extent; ++id) {
        const auto& p = queue.people[id];
        const auto& now = p.injuries;
        const auto prior = id < company.deployed() ? company.at(id).injuries : injury::Record{};
        if (!now.valid() || (now.mask & injury::permanentMask) != (prior.mask & injury::permanentMask) ||
            (prior.mask & ~p.roundHealth.mask) || (p.roundHealth.mask & ~now.mask) ||
            (queue.round == 1 && p.roundHealth.mask != prior.mask)) return false;
        for (int i = 0; i < injury::temporary; ++i)
            if (prior.days[i] && prior.days[i] != now.days[i]) return false;
        initial[id] = prior.mask;
        masks[id] = now.mask;
        b.injuries[id] = now;
    }
    const auto participant = [&](int id) {
        return field::validUnit(id) && queue.people[id].startingHP;
    };
    for (int i=0; i<j.count; ++i) {
        auto& row = j.rows[i];
        auto& a = row.attempt;
        if (!participant(a.actor) || (a.victim != -1 && !participant(a.victim)) ||
            (a.aimedAt != -1 && !participant(a.aimedAt)) || row.injury < -1 ||
            row.injury >= injury::temporary) return false;
        // In a long mine defence a berth can hold another animal. Check
        // archived blows with the original modifiers. Only roll injuries
        // back through the current life of each participant.
        const auto current=[&](int id){return row.round>=queue.people[id].arrival;};
        if (row.injury >= 0 && (a.victim<0 || current(a.victim))) {
            if (a.victim < 0 || !row.hit()) return false;
            const unsigned change = injury::bit(row.injury);
            const auto& target = queue.people[a.victim];
            if (!(masks[a.victim] & change) || (initial[a.victim] & change) ||
                target.injuries.days[row.injury] < injury::rules[row.injury].minDays ||
                (target.present() && bool(target.roundHealth.mask & change) != (row.round < queue.round))) return false;
            masks[a.victim] &= ~change;
        }
        if(current(a.actor))a.actorState.mask = masks[a.actor];
        if (a.aimedAt >= 0 && current(a.aimedAt)) a.aimedState.mask = masks[a.aimedAt];
        if (a.victim >= 0 && current(a.victim)) a.victimState.mask = masks[a.victim];
        if (!row.valid(b)) return false;
        if (row.hit()) {
            const bool alive = row.result.hpBefore > row.result.loss(damage::effect(a.type,a.distance(b))).hp;
            const auto pool = alive ? injury::candidates(a.type,row.result.critical(),limit(row,company,b),
                                                        a.victimState.mask) : 0u;
            if (row.injury < 0 ? bool(pool) : !(pool & injury::bit(row.injury))) return false;
        }
    }
    if (j.count < combat::Journal::limit)
        for (int i=0; i<queue.extent; ++i) if (masks[i] != initial[i]) return false;
    b.refreshVisibility();
    return true;
}
} // namespace voyage

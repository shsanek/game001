#pragma once
#include "hit.h"
#include "turns.h"

// B3/B4. The action journal keeps separate, queryable entries for multiple
// reactions or a secondary check resulting from a single player command.
namespace combat {
struct Entry {
    unsigned sequence, round;
    int event;
    hit::Attempt attempt;
    int passRoll, hitRoll, secondRoll, fatigue;
    damage::Result result;
    int injury = -1;
    int wear = 0;
    bool archived = false; // Before v8, history had no item consumption.
    int charges() const { return !archived && itemskills::ranged(attempt.type) && event == ATTACKED; }
    // Only ATTACKED spends a charge. Its redirected or scattered check
    // must not bill a second shot. Preserve the old training kit's wear.
    int useWear() const { return event == ATTACKED ? itemskills::useWear(attempt.type) : 0; }
    bool stance() const { return itemskills::self(attempt.type) && event == ATTACKED; }
    // The second-check word holds the stun die, destination+1 or the
    // cancelled stance ID, or the friendly berths affected by a chord.
    // These actions have no second accuracy roll.
    bool pushed() const { return itemskills::displacement(attempt.type) && secondRoll > 0; }
    bool stunned() const { return itemskills::stunChance(attempt.type) && secondRoll > 0 && secondRoll <= itemskills::stunChance(attempt.type); }

    // A solid stationary drum has no evasion or body zones. Keep its
    // charge and wear in the same journal as a shot against a combatant.
    bool drum() const { return event==ATTACKED && attempt.victim<0 && attempt.target==attempt.aim; }
    bool hit() const { return result.zoneRoll != 0; }
    double read(const field::Board& b, int key) const {
        switch (key) {
            case SEQUENCE: return sequence;
            case ACTION_ROUND: return round;
            case COVER_ROLL: return passRoll;
            case HIT_ROLL: return hitRoll;
            case DRUM_HIT: return drum();
            case DRUM_STUNNED: return drum() ? secondRoll : 0;
            case HIT: return hit() || pushed() || drum();
            case CHANCE: case AIM_CHANCE: case PROBABILITY:
                if(drum())return 100;
                return attempt.read(b,key,event);
            case PUSH_CELL: return pushed() ? secondRoll-1 : -1;
            case STUN_ROLL: return itemskills::stunChance(attempt.type) ? secondRoll : 0;
            case CHORD_AFFECTED:return attempt.type==IRT_CHORD ? secondRoll : 0;
            case STANCE_BROKEN: return attempt.type == DECK_TRIP ? secondRoll : 0;
            case STUN_APPLIED: return stunned();
            case WEAR_COST: return wear;
            case CHARGE_COST: return charges();
            case DEFENDER_FATIGUE: return fatigue;
            default: return attempt.read(b,key,event);
        }
    }

    // Visit individual integers in wire order without relying on layout.
    static constexpr int words = 20;
    template<class Visit> void fields(Visit v) {
        v(sequence); v(round); v(event);
        auto& a = attempt;
        v(a.actor); v(a.from); v(a.aim); v(a.target); v(a.victim); v(a.type);
        v(a.adjacent);
        // The obstruction list never reaches 512 entries. Use its spare
        // bit for hexes >=1023 without moving the original low ten bits
        // of the intermediate hex or either defensive field.
        static_assert(field::capacity<2048 && field::slots<32 &&
                      4*(field::estateGrid.columns+field::estateGrid.rows/2)<512);
        const unsigned via=unsigned(a.via+1);
        unsigned line=unsigned(a.obstacles) | ((via&1023)<<10) | ((via>>10)<<9) |
                      (a.guard.encode()<<20) | (a.intendedGuard.encode()<<26);
        v(line);
        a.obstacles=line&511;
        a.via=int(((line>>10)&1023)|((line&512)<<1))-1;
        a.guard=hit::Protection::decode(line>>20);
        a.intendedGuard=hit::Protection::decode(line>>26);
        v(passRoll); v(hitRoll); v(secondRoll); v(fatigue);
        v(result.zoneRoll); v(result.regularRoll); v(result.armorRoll);
        v(result.armorBefore); v(result.hpBefore);
        result.threshold = damage::zoneChance(a.type);
    }
    bool valid(const field::Board& b) const {
        const auto& a = attempt;
        if (!sequence || !round || (event != ATTACKED && event != REACTED && event != SCATTERED && event != SECTOR_IMPACT) ||
            a.actor>=b.extent || a.victim>=b.extent || a.aimedAt>=b.extent ||
            !field::validUnit(a.actor) || !b.validCell(a.from) || !b.validCell(a.target) ||
            !b.validCell(a.aim) || (a.victim != -1 && !field::validUnit(a.victim)) ||
            !itemskills::valid(a.type) || a.adjacent < 0 || a.adjacent > b.edges() ||
            a.obstacles < 0 || a.obstacles > b.cells || fatigue < 0 || fatigue > 5 + itemskills::impactFatigue(a.type))
            return false;
        if (a.attackerSpirit < STEADY || a.attackerSpirit >= FLEEING ||
            a.defenderSpirit < STEADY || a.defenderSpirit > FLEEING) return false;
        if (a.aimedAt == -1 ? a.aimedSpirit != STEADY :
            (!field::validUnit(a.aimedAt) || a.aim == a.target || a.aimedAt == a.actor ||
             a.aimedSpirit < STEADY || a.aimedSpirit > FLEEING)) return false;
        if (itemskills::local(a.type) && (itemskills::technique(b.profiles[a.actor].role)!=a.type ||
            (event!=ATTACKED && !(itemskills::ranged(a.type) && event==SCATTERED))))return false;
        if (a.via!=-1 && (a.type!=PIKE_REACH || a.distance(b)!=2)) return false;
        if (a.type==GUARD_WALL && (!stance() || !a.guard.active || a.guard.source!=a.actor))return false;
        if (stance()) {
            return a.from == a.target && a.from == a.aim && a.actor == a.victim && a.aimedAt == -1 &&
                   !a.obstacles && !a.adjacent && !wear && !fatigue && !passRoll && !hitRoll && !secondRoll &&
                   !hit() && !result.regularRoll && !result.armorRoll && !result.armorBefore && !result.hpBefore &&
                   !result.mods.flags() && !result.mods.plating && injury < 0;
        }
        if (a.target == a.from || a.aim == a.from || a.victim == a.actor) return false;
        const bool remote = itemskills::ranged(a.type);
        if(itemskills::spread(a.type)){
            if((event!=ATTACKED && event!=SECTOR_IMPACT) || a.aim!=a.target || a.victim<0 ||
               a.distance(b)<1 || a.distance(b)>a.range(b) ||
               (event==ATTACKED && (a.actor<field::crew)==(a.victim<field::crew)))return false;
        }else if(event==SECTOR_IMPACT)return false;
        if (useWear() ? wear < 1 || wear > useWear() :
            wear < 0 || wear > (remote || !hit() ? 0 : gear::wear(result.armorBefore))) return false;
        if (remote) {
            if (event == REACTED || a.adjacent || (event == SCATTERED && a.obstacles)) return false;
        } else {
            if(a.obstacles || event==SCATTERED)return false;
            if(itemskills::pull(a.type)){
                if(a.distance(b)!=2 || a.distance(b)>a.range(b) || a.adjacent)return false;
                bool path=false;
                for(int d=0;d<6;++d)
                    if(hit::bridge(b,a.from,b.adjacent(a.from,d),a.target,true))path=true;
                if(!path)return false;
            }else if(a.type==PIKE_REACH && a.distance(b)==2){
                if(event!=ATTACKED || !hit::bridge(b,a.from,a.via,a.target,true) || a.distance(b)>a.range(b))return false;
            }else if(!a.adjacent || !b.inContact(a.from,a.target))return false;
        }
        const auto& offense = b.profiles[a.actor].perks;
        const auto defense = a.victim >= 0 ? b.profiles[a.victim].perks : perks::Tree{};
        const auto& m = result.mods;
        if ((a.revived && !defense.has(PERK_REBIRTH)) ||
            (a.intendedRevived && (a.aimedAt < 0 || !b.profiles[a.aimedAt].perks.has(PERK_REBIRTH))) ||
            (a.suppression && a.actor < field::crew)) return false;
        if ((a.misses && !offense.has(PERK_TUNING)) || (a.lone && !offense.has(PERK_SOLITUDE)) ||
            (a.evade && !defense.has(PERK_FLICKER)) || (a.loneDefender && !defense.has(PERK_SOLITUDE)) ||
            (a.intendedEvade && (a.aimedAt < 0 || !b.profiles[a.aimedAt].perks.has(PERK_FLICKER))) ||
            (a.loneIntended && (a.aimedAt < 0 || !b.profiles[a.aimedAt].perks.has(PERK_SOLITUDE)))) return false;
        if (hit()) {
            if (itemskills::displacement(a.type) || (!damage::zoneChance(a.type) && m.locked)) return false;
            if (a.victim<0 || !result.valid(a.type,b.profiles[a.victim].health,
                                          gear::ceiling(result.critical() ? HELMET : SUIT))) return false;
            if (m.fault != (offense.has(PERK_FAULT) && (a.victimState.mask & injury::temporaryMask))) return false;
            if (m.savedHP && (!defense.has(PERK_REBIRTH) || m.savedHP < 11 || m.savedHP > 15 ||
                result.impact(damage::effect(a.type,a.distance(b))).hp != result.hpBefore)) return false;
            if (m.weakened != a.actorState.has(ARM_BREAK) || m.crown != defense.has(PERK_CROWN) || m.veil != defense.has(PERK_VEIL) ||
                (m.aegis && !defense.has(PERK_AEGIS)) || (m.locked && !offense.has(PERK_MARK)) ||
                (m.flare && !offense.has(PERK_FLARE))) return false;
        } else if (m.flags() || m.plating) return false;
        const auto c = a.compute(b);
        if (a.obstacles ? passRoll < 1 || passRoll > 100 : passRoll != 0) return false;
        if (passRoll>c.pass && itemskills::spread(a.type))
            return !hit() && !hitRoll && !secondRoll && !fatigue && injury<0 &&
                   !result.regularRoll && !result.armorRoll && !result.armorBefore && !result.hpBefore;
        if ((a.target != a.aim) != (passRoll > c.pass)) return false;
        if (drum()) {
            return !archived && a.actor<field::crew && b.prop(a.target)==BURNT_DRUM &&
                remote && a.distance(b)>=itemskills::minimum(a.type) && a.distance(b)<=a.range(b) &&
                !a.obstacles && !hitRoll && !fatigue && !hit() && !result.regularRoll &&
                !result.armorRoll && !result.armorBefore && !result.hpBefore && injury<0 &&
                !(unsigned(secondRoll)>>b.extent) && !(secondRoll&(1<<a.actor)) && __builtin_popcount(secondRoll)<=6;
        }
        if (a.victim < 0) {
            if (hit() || a.target == a.aim || hitRoll || fatigue || b.tiles[a.target].cover != LOW_COVER) return false;
        } else if (hitRoll < 1 || hitRoll > 100 || c.accepts(hitRoll) != (hit() || pushed())) return false;
        if (pushed()) {
            const int to = secondRoll-1;
            if(itemskills::pull(a.type)){
                if(!hit::bridge(b,a.from,to,a.target,true))return false;
            }else if (!b.inContact(a.target,to) || b.distance(a.from,to) != 2 || (b.tiles[to].cover != OPEN && b.prop(to)!=DOOR_SHUT)) return false;
        } else if(a.type==IRT_CHORD && hit() && a.victim<field::crew && !m.aegis){
            if(unsigned(secondRoll)>>field::crew || (secondRoll&(1<<a.victim)) ||
               __builtin_popcount(secondRoll)>6)return false;
        } else if (a.type == DECK_TRIP && hit() && !m.aegis) {
            if(secondRoll && secondRoll!=GUARD_WALL && secondRoll!=WHIP_RETURN)return false;
        } else if (itemskills::stunChance(a.type) && hit() && !m.aegis && result.hpAfter(damage::effect(a.type,a.distance(b)))) {
            if (secondRoll < 1 || secondRoll > 100) return false;
        } else if (secondRoll) return false;
        if (hit()) return true;
        return !result.regularRoll && !result.armorRoll && !result.armorBefore && !result.hpBefore;
    }
};

struct Journal {
    static constexpr int limit = 64;
    static constexpr int bytes = (1 + limit * Entry::words) * 4;
    int count;
    Entry rows[limit];

    Entry& append(unsigned sequence, unsigned round, int event, hit::Attempt a) {
        if (count < limit) ++count;
        for (int i = count-1; i > 0; --i) rows[i] = rows[i-1];
        return rows[0] = {sequence,round,event,a,0,0,0,0,{}};
    }
    bool valid(unsigned sequence, const field::Board& b, const turns::Schedule& s) const {
        if (count < 0 || count > limit) return false;
        unsigned round = s.round;
        damage::Vitals vitals[field::slots];
        int used[field::slots]{}, wear[field::slots]{};
        unsigned burnt=0;
        bool archived = false, rescued[field::slots]{};
        for (int i = 0; i < s.extent; ++i) vitals[i] = s.people[i].vitals;
        for (int i = 0; i < count; ++i) {
            const auto& row = rows[i];
            if (row.sequence > sequence || row.round > round || !row.valid(b)) return false;
            if(row.event==SECTOR_IMPACT){
                // The journal rolls over from the oldest end, sometimes
                // dropping the primary of the oldest volley.
                bool primary=false;
                for(int j=i+1;j<count && rows[j].sequence==row.sequence;++j){
                    const auto& other=rows[j];
                    if(other.attempt.actor!=row.attempt.actor || other.attempt.type!=row.attempt.type ||
                       other.attempt.from!=row.attempt.from || other.attempt.victim==row.attempt.victim ||
                       other.attempt.target==row.attempt.target || primary)return false;
                    if(other.event==ATTACKED){
                        if(!hit::inSector(b,other.attempt,row.attempt.target))return false;
                        primary=true;
                    }
                }
                if(!primary && (count<limit || rows[count-1].sequence!=row.sequence))return false;
            }
            if(itemskills::spread(row.attempt.type) && row.event==ATTACKED &&
               i+1<count && rows[i+1].sequence==row.sequence)return false;
            if(row.drum()){
                const unsigned bit=1u<<b.fixtureIndex(row.attempt.target);
                if(burnt&bit)return false;
                burnt|=bit;
                for(int seat=0;seat<s.extent;++seat)
                    if((row.secondRoll&(1<<seat)) && !s.people[seat].startingHP)return false;
            }
            if (archived && !row.archived) return false;
            archived = row.archived;
            const int id = row.attempt.actor;
            const auto fieldValid=[&](hit::Protection guard,int target){
                if(guard.source<0)return !guard.active;
                if(guard.source>=s.extent || target<0 || (guard.source<field::crew)!=(target<field::crew))return false;
                const auto& p=s.people[guard.source];
                return !archived && p.startingHP &&
                    ((p.gear.dome() && guard.active && row.round>=3) ||
                     p.gear.items[MODULE].kind==MOD_GUARD || p.gear.items[BACKUP].kind==MOD_GUARD);
            };
            if(!fieldValid(row.attempt.guard,row.attempt.victim) ||
               !fieldValid(row.attempt.intendedGuard,row.attempt.aimedAt))return false;
            if (row.attempt.type > FOCUSED) {
                const auto& gear = s.people[id].gear;
                const int module = itemskills::profile(row.attempt.type).module;
                if (archived || (gear.items[MODULE].kind != module && gear.items[BACKUP].kind != module)) return false;
            }
            if(row.attempt.type==IRT_CHORD)
                for(int seat=0;seat<field::crew;++seat)
                    if((row.secondRoll&(1<<seat)) && !s.people[seat].startingHP)return false;
            if(row.round>=s.people[id].arrival){
                used[id] += row.charges();
                wear[id] += row.wear;
            }
            sequence = row.sequence;
            round = row.round;
            if (!row.hit()) continue;
            const auto& d = row.result;
            auto& target = vitals[row.attempt.victim];
            int& zone = d.critical() ? target.head : target.body;
            const auto& original=s.people[row.attempt.victim];
            if (row.round<original.arrival)continue;
            if (d.armorBefore>(d.critical() ? original.startingHead : original.startingBody)) return false;
            const auto loss = d.loss(damage::effect(row.attempt.type,row.attempt.distance(b)));
            if (!target.hp && !archived && s.people[row.attempt.victim].gear.eliminatedBy != id) return false;
            if (d.hpAfter(damage::effect(row.attempt.type,row.attempt.distance(b))) != target.hp || d.armorBefore - loss.wear != zone) return false;
            if (d.mods.savedHP) {
                if (rescued[row.attempt.victim] || !s.people[row.attempt.victim].lifeSpent) return false;
                rescued[row.attempt.victim] = true;
            }
            target.hp = d.hpBefore;
            zone = d.armorBefore;
            const auto& tree = b.profiles[row.attempt.victim].perks;
            if (d.mods.plating != (tree.has(PERK_HULL) ? target.head + target.body : 0)) return false;
        }
        for (int id = 0; id < s.extent; ++id) {
            const auto& kit = s.people[id].gear;
            const int lost = s.people[id].startingDurability - kit.items[MODULE].condition - kit.items[BACKUP].condition;
            if (used[id] > s.people[id].spent() || wear[id] > lost) return false;
            if ((count < limit || archived) && (used[id] != s.people[id].spent() || wear[id] != lost)) return false;
        }
        if(count<limit && (burnt>>field::Board::doors)!=(b.changedProps>>field::Board::doors))return false;
        // Until rollover all changes must trace back to the starting suits.
        if (count < limit) {
            for (int id = 0; id < s.extent; ++id) {
                const auto& v = vitals[id];
                if (s.people[id].lifeSpent != rescued[id]) return false;
                if (v.hp != s.people[id].startingHP || v.head != s.people[id].startingHead || v.body != s.people[id].startingBody) return false;
            }
        }
        return true;
    }
};

struct Resolution {
    field::Board& board;
    turns::Schedule& schedule;
    Journal& journal;
    unsigned sequence;
    int (*die)(int);

    // All callers have already paid the cost of the action or attempted
    // step. Reactions can wear out a module but cost no AP or fatigue.
    bool apply(hit::Attempt a, int event, const field::Interference* cover = nullptr) {
        // All rays were captured together, before rolls, morale or injuries.
        const bool sector=itemskills::spread(a.type);
        if(!sector)a.capture(board,schedule);
        auto& row = journal.append(sequence,schedule.round,event,a);
        auto& actor = schedule.people[a.actor];
        if (row.stance()) {
            if(a.type==GUARD_WALL)actor.guarding=true;
            else actor.deflecting=true;
            return false;
        }
        // One stack per deliberate attack, before any cover redirection
        // or scatter. A completed turn cannot acquire a stack for next round.
        if (event == ATTACKED && actor.perks.has(PERK_PRESSURE) && a.victim >= field::crew &&
            !schedule.finished(a.victim)) ++schedule.people[a.victim].suppression;
        auto& kit = actor.gear;
        const bool remote = itemskills::ranged(a.type);
        if (row.charges()) --kit.items[BATTERY].condition;
        if (row.useWear()) {
            auto& current = kit.items[MODULE].condition;
            row.wear = current < row.useWear() ? current : row.useWear();
            current -= row.wear;
            actor.control(board,a.actor);
        }
        if(row.drum()){
            actor.misses=0;
            // Resolve on the real board. Store only victims known *before*
            // the pulse opens sight, never a count of concealed lookouts.
            for(int d=0;d<6;++d){
                const int v=board.adjacent(a.target,d);
                if(!board.inContact(a.target,v))continue;
                const int id=board.tiles[v].occupant;
                if(id<0 || schedule.people[id].shielded)continue;
                auto& p=schedule.people[id];
                p.stunned=true;
                p.lowerStances();
                p.control(board,id);
                if(!board.hidden(id))row.secondRoll|=1<<id;
            }
            field::props::change(board,board.fixtureIndex(a.target));
            board.refreshVisibility();
            return true;
        }
        if (a.obstacles && (sector || cover)) {
            row.passRoll = die(100);
            if (row.passRoll > a.compute(board).pass) {
                if(sector)return false; // no redirection or second hit on cover
                a.aimedAt = a.victim;
                a.aimedSpirit = a.defenderSpirit;
                a.target = cover->obstacles[die(cover->count)-1];
                a.victim = board.tiles[a.target].occupant;
                a.defenderSpirit = a.victim >= 0 ? board.spirit[a.victim] : STEADY;
                a.capture(board,schedule);
                row.attempt = a;
                if (a.victim < 0) {
                    actor.misses = 0;
                    return false; // impact on terrain
                }
            }
        }
        const auto c = a.compute(board);
        const bool hit = c.test(die,row.hitRoll,row.secondRoll);
        if (hit) actor.misses = 0;
        else if (!sector && actor.perks.has(PERK_TUNING) && event != SCATTERED) ++actor.misses;
        auto& person = schedule.people[a.victim];
        const int room = schedule.statsFor(a.victim).capacity() - person.fatigue;
        const int fatigue = hit ? 5 + itemskills::impactFatigue(a.type) : remote ? 0 : 2;
        row.fatigue = fatigue < room ? fatigue : room;
        person.fatigue += row.fatigue;
        if (hit && itemskills::displacement(a.type)) {
            if (!board.step(a.victim,a.landing)) return false;
            row.secondRoll = a.landing + 1;
            person.lowerStances();
            return true;
        }
        if (hit) {
            const auto& defense = person.perks;
            damage::Modifiers mods{defense.has(PERK_CROWN),defense.has(PERK_VEIL),
                person.shielded,actor.flare > 0,actor.marked,
                defense.has(PERK_HULL) ? person.vitals.head + person.vitals.body : 0,a.actorState.has(ARM_BREAK),
                actor.perks.has(PERK_FAULT) && (a.victimState.mask & injury::temporaryMask)};
            if (mods.veil) mods.armorLoad = person.gear.protectionLoad();
            row.result = damage::apply(person.vitals,a.type,die,person.maxHP,mods,a.distance(board));
            if (!person.vitals.hp && defense.has(PERK_REBIRTH) && !person.lifeSpent) {
                person.lifeSpent = person.revived = true;
                row.result.mods.savedHP = person.vitals.hp = 10 + die(5);
            }
            actor.marked = actor.perks.has(PERK_MARK) && !mods.locked && row.result.critical();
            // The note propagates once, from the actual impact. A
            // redirected pulse on a wall or a member of the choir is silent.
            if(a.type==IRT_CHORD && a.victim<field::crew && !person.shielded){
                for(int d=0;d<6;++d){
                    const int cell=board.adjacent(a.target,d);
                    if(!board.inContact(a.target,cell))continue;
                    const int id=board.tiles[cell].occupant;
                    if(id<0 || id>=field::crew || schedule.people[id].shielded)continue;
                    auto& t=schedule.people[id];
                    const int room=schedule.statsFor(id).capacity()-t.fatigue;
                    if(room<=0)continue;
                    t.fatigue+=room<9 ? room : 9;
                    row.secondRoll|=1<<id;
                }
            }
            if (a.type == DECK_TRIP && !person.shielded) {
                // Capture the affected stance before it disappears, including
                // redirected pulses. The passive field remains in service.
                row.secondRoll=person.guarding ? GUARD_WALL : person.deflecting ? WHIP_RETURN : 0;
                person.lowerStances();
            }
            if (itemskills::stunChance(a.type) && !person.shielded && person.vitals.hp) {
                row.secondRoll = die(100);
                if (row.stunned()) {
                    person.stunned = true;
                    person.lowerStances();
                    person.control(board,a.victim);
                }
            }
            if (!remote) {
                row.wear = kit.strain(row.result.armorBefore);
                if (!kit.items[MODULE].condition) actor.lowerStances();
                actor.control(board,a.actor);
            }
            if (!person.vitals.hp) {
                person.gear.eliminatedBy = a.actor;
                if ((a.actor < field::crew) != (a.victim < field::crew))
                    actor.kill(a.actor == schedule.active());
            }
        } else if (event == ATTACKED && !remote && person.deflecting && board.inContact(a.from,a.target) &&
                   board.spirit[a.victim] != FLEEING && (person.gear.actions() & gear::bit(WHIP_RETURN))) {
            // Only a deliberate miss can provoke a counter. A reaction
            // never answers another reaction or starts a second recursion.
            auto counter = hit::contact(board,a.victim,a.from,person.gear);
            counter.type = WHIP_RETURN;
            apply(counter,REACTED);
        } else if (event == ATTACKED && remote && !sector && a.distance(board) > 2) {
            // No shields on the dock. A missed pulse
            // disperses to a neighbour once, even outside the original range.
            const int next = board.adjacent(a.target,die(6)-1);
            if (board.validCell(next) && board.tiles[next].occupant >= 0)
                apply({a.actor,a.from,next,next,board.tiles[next].occupant,a.type,0,0,
                       a.attackerSpirit,board.spirit[board.tiles[next].occupant]},SCATTERED);
        }
        return hit;
    }
};
} // namespace combat

// The historical inputs travel with each combat event so scrolling and
// restoring never recomputes yesterday's dodge or armor from live gear.
namespace perks {
constexpr int battleBytes = 4*(3*field::units + 4*combat::Journal::limit);
template<class Put>
void writeBattle(const turns::Schedule& s, const combat::Journal& j, Put put) {
    for (int id=0;id<s.extent;++id) {
        const auto& p=s.people[id];
        put(p.flags()); put(p.misses); put(p.flare);
    }
    for (const auto& row : j.rows) {
        const auto& a = row.attempt;
        put(a.misses);
        put(a.evade | (a.intendedEvade<<8) | (a.lone<<16) | (a.loneDefender<<17) | (a.loneIntended<<18) |
            (a.suppression<<19) | (a.revived<<25) | (a.intendedRevived<<26));
        put(row.result.mods.flags());
        put(row.result.mods.plating);
    }
}
template<class Get>
bool readBattle(turns::Schedule& s, combat::Journal& j, Get get) {
    for (int id=0;id<s.extent;++id) {
        auto& p=s.people[id];
        const unsigned flags = get();
        p.misses = int(get()); p.flare = int(get());
        if (!p.restoreFlags(flags) || p.misses > 0x7fffffff/10-100) return false;
    }
    for (auto& row : j.rows) {
        auto& a = row.attempt;
        a.misses = int(get());
        const unsigned bits = get();
        if (a.misses < 0 || a.misses > 0x7fffffff/10-100 || bits >> 27) return false;
        a.suppression = (bits>>19)&63;
        a.revived = bits&(1<<25); a.intendedRevived = bits&(1<<26);
        a.evade = bits&255; a.intendedEvade = (bits>>8)&255;
        a.lone = bits&(1<<16); a.loneDefender = bits&(1<<17); a.loneIntended = bits&(1<<18);
        const unsigned flags = get();
        auto& m = row.result.mods;
        m.crown = flags&1; m.veil = flags&2; m.aegis = flags&4;
        m.flare = flags&8; m.locked = flags&16; m.weakened = flags&32;
        m.fault = flags&64; m.savedHP = (flags>>7)&15;
        m.plating = int(get());
        if (m.veil && field::validUnit(a.victim)) m.armorLoad = s.people[a.victim].gear.protectionLoad();
        if (m.flags() != flags || m.plating < 0 ||
            m.plating > gear::ceiling(HELMET) + gear::ceiling(SUIT)) return false;
    }
    return true;
}
} // namespace perks

#pragma once
#include "movement.h"
#include "gear.h"
#include "turns.h"

// Б3, ordinary actions. Keep the two random checks separate. Equipment,
// traits and difficulty are inputs rather than new character progression.
namespace hit {
struct Profile {
    int skill, defense;
    bool beginner = false, precise = false, lucky = false;
    bool flank = false, ring = false;
};
using Action = itemskills::Action;
constexpr Action action(int type) { return itemskills::profile(type).cost; }

constexpr Action action(int type, const perks::Tree& perks) {
    auto base = action(type);
    base.fatigue = perks.fatigueCost(type, base.fatigue);
    return base;
}

struct Check {
    int surround, height, distance, diversion, pass, adjustment;
    double defense, chance;
    bool lucky;

    constexpr bool accepts(int roll) const { return roll + adjustment <= chance; }
    template<class Die> bool test(Die die, int& first, int& second) const {
        second = 0;
        first = die(100);
        if (!accepts(first)) return false;
        if (!lucky) return true;
        second = die(100);
        return accepts(second);
    }
    // A threshold of 74.5 admits 74 integers. Keep halves through the clamp.
    constexpr double probability() const {
        const int percent = int(chance) - adjustment;
        return pass * percent * (lucky ? percent : 100) / 10000.;
    }
};
constexpr Check check(Profile p, Action a, bool ranged, bool player, int adjacent,
                      int elevation, int distance, int line, bool diverted = false) {
    const int surround = !ranged && adjacent > 1 ? 5 * (adjacent - 1) * (1 + p.flank - p.ring) : 0;
    const int value = p.defense - surround;
    const double defense = value <= 50 ? value : 50 + (value - 50) * .5;
    const int height = elevation > 0 ? 10 : 10 * elevation;
    const int reach = (distance - 1) * a.perCell;
    const int stray = diverted ? -15 : 0;
    const double sum = p.skill - defense + a.accuracy + height + reach + stray;
    const int pass = line == BLOCKED_LINE ? 0 : line == PARTIAL_LINE ? (p.precise ? 50 : 25) : 100;
    return {surround, height, reach, stray, pass, p.beginner ? (player ? -5 : 5) : 0,
            defense, sum < 5 ? 5 : sum > 95 ? 95 : sum, p.lucky};
}

// B3 boundary examples, compiled into both the native and WebAssembly builds.
static_assert(check({70,0},{},false,true,2,0,1,CLEAR_LINE).probability() == 75);
static_assert(check({80,0},{},true,true,0,0,2,PARTIAL_LINE).probability() == 20);
static_assert(check({80,70},{},false,true,1,0,1,CLEAR_LINE).defense == 60);
static_assert(check({125,51},{},false,true,1,0,1,CLEAR_LINE).probability() == 74);

// Only the strongest adjacent field applies. Prefer the wearer on a tie.
// Store the source and mode at impact, independent of later movement.
struct Protection {
    int source=-1;
    bool active=false;
    int bonus(int id) const {
        return source<0 ? 0 : itemskills::protection(active,id!=source);
    }
    unsigned encode() const { return unsigned(source+1) | (unsigned(active)<<5); }
    static Protection decode(unsigned bits) { return {int(bits&31)-1,bool(bits&32)}; }
};
inline Protection protection(const field::Board& b,const turns::Schedule& s,int id,int cell=-1) {
    Protection best{};
    if(id<0 || id>=b.extent || !b.validCell(b.positions[id]))return best;
    if(cell<0)cell=b.positions[id];
    // During transit the mover can use their own field, the ally
    // letting them through and the guards adjacent to the crossing.
    for(int dir=-2;dir<b.edges();++dir){
        const int to=dir<0 ? cell : b.adjacent(cell,dir);
        if(dir>=0 && !b.inContact(cell,to))continue;
        const int who=dir==-2 ? id : b.tiles[to].occupant;
        if(dir!=-2 && who==id)continue;
        if(who<0 || (who<field::crew)!=(id<field::crew))continue;
        const auto& person=s.people[who];
        const bool dome=person.gear.dome() && person.gear.phase==WILD_RELEASE;
        if((!dome && person.gear.role()!=ROLE_GUARD) || person.stunned || !person.present() || b.spirit[who]==FLEEING)continue;
        const Protection candidate{who,dome || person.guarding};
        if(candidate.bonus(id)>best.bonus(id))best=candidate;
    }
    return best;
}

// At distance two, each shared neighbour is one exact shortest route.
// Historical validation can replay the terrain but not past occupancy.
inline bool bridge(const field::Board& b,int from,int via,int to,bool historical=false) {
    return b.inContact(from,via) && b.inContact(via,to) &&
           (b.tiles[via].cover==OPEN || (historical && b.prop(via)==DOOR_SHUT)) &&
           field::absInt(b.tiles[from].level-b.tiles[to].level)<2;
}
inline int reachCell(const field::Board& b,int actor,int target) {
    const int from=b.positions[actor];
    for(int dir=0;dir<6;++dir){
        const int via=b.adjacent(from,dir);
        if(!bridge(b,from,via,target))continue;
        const int who=b.tiles[via].occupant;
        if(who<0 || (who<field::crew)==(actor<field::crew))return via;
    }
    return -1;
}

// Stored inputs of an attempt. Levels are immutable for this board. Only
// contact counts and cover depend on the positions at the time of the roll.
struct Attempt {
    int actor, from, aim, target, victim, type, adjacent, obstacles;
    int attackerSpirit = STEADY, defenderSpirit = STEADY;
    int aimedAt = -1, aimedSpirit = STEADY;
    int misses = 0, evade = 0, intendedEvade = 0;
    bool lone = false, loneDefender = false, loneIntended = false;
    injury::Effects actorState{}, victimState{}, aimedState{};
    int suppression = 0;
    bool revived = false, intendedRevived = false;
    int landing = -1; // preview only, resolved destination saved in the event
    int via = -1;
    Protection guard{}, intendedGuard{};
    void capture(const field::Board& b, const turns::Schedule& s) {
        guard = type==GUARD_WALL ? Protection{actor,true} : protection(b,s,victim,target);
        intendedGuard = protection(b,s,aimedAt);
        actorState = b.injuries[actor];
        victimState = victim < 0 ? injury::Effects{} : b.injuries[victim];
        if (aimedAt >= 0) aimedState = b.injuries[aimedAt];
        misses = s.people[actor].misses;
        suppression = s.people[actor].suppression;
        revived = victim >= 0 && s.people[victim].revived;
        lone = b.isolated(actor);
        evade = victim >= 0 ? s.people[victim].dodge() : 0;
        loneDefender = victim >= 0 && b.isolated(victim);
        if (aimedAt >= 0) {
            intendedEvade = s.people[aimedAt].dodge();
            intendedRevived = s.people[aimedAt].revived;
            loneIntended = b.isolated(aimedAt);
        }
    }
    Profile stats(const field::Board& b) const {
        const auto& source = b.profiles[actor];
        const auto& other = victim >= 0 ? b.profiles[victim] : field::Profile{};
        const bool ranged = itemskills::ranged(type);
        Profile p{actorState.attribute(ranged ? RANGE_SKILL : CLOSE_SKILL,ranged ? source.rangedSkill : source.closeSkill),
                  victimState.attribute(ranged ? RANGE_DEFENSE : CLOSE_DEFENSE,ranged ? other.rangedDefense : other.closeDefense)};
        p.precise = source.perks.has(PERK_SIGHT);
        p.flank = source.perks.has(PERK_FLANK);
        p.ring = other.perks.has(PERK_RING);
        const int focus = suppression >= 10 ? 0 : 10 - suppression;
        p.skill = p.skill * field::percent(attackerSpirit) * (lone ? 115 : 100) * focus / 100000 + misses*10;
        if (revived) p.defense += 15;
        p.defense += evade + (ranged ? other.perks.anticipate(p.defense,distance(b)) : 0);
        p.defense = p.defense * field::percent(defenderSpirit) * (loneDefender ? 115 : 100) / 10000;
        p.defense += guard.bonus(victim);
        return p;
    }
    int elevation(const field::Board& b) const { return b.elevation(from,target); }
    int range(const field::Board& b) const {
        const int base = action(type).range, vision = b.profiles[actor].sight(actorState);
        return (vision < base ? vision : base) + (itemskills::ranged(type) && !itemskills::spread(type) && elevation(b)>0 ? elevation(b) : 0);
    }
    int distance(const field::Board& b) const { return b.distance(from,target); }
    int penalty(const field::Board& b) const { return distance(b)==1 ? itemskills::penalty(type) : 0; }
    Check compute(const field::Board& b, bool blocked = false) const {
        const int line = blocked ? BLOCKED_LINE : obstacles ? PARTIAL_LINE : CLEAR_LINE;
        auto cost=action(type);
        cost.accuracy+=penalty(b);
        return check(stats(b), cost, itemskills::ranged(type), actor < field::crew, adjacent,
                     elevation(b), distance(b), line, target != aim);
    }
    Check original(const field::Board& b, bool blocked) const {
        Attempt intended = *this;
        intended.target = aim;
        if (aimedAt >= 0) {
            intended.victim = aimedAt;
            intended.victimState = aimedState;
            intended.defenderSpirit = aimedSpirit;
            intended.evade = intendedEvade;
            intended.guard = intendedGuard;
            intended.revived = intendedRevived;
            intended.loneDefender = loneIntended;
        }
        return intended.compute(b,blocked);
    }
    double read(const field::Board& b, int key, int event, int reason = READY) const {
        const auto cost = action(type,b.profiles[actor].perks);
        const auto p = compute(b, reason == OBSCURED);
        if (event==ATTACKED && victim<0 && target==aim && b.prop(target)==PULSE_DRUM &&
            (key==CHANCE || key==AIM_CHANCE || key==PROBABILITY))return reason==READY ? 100 : 0;
        if (itemskills::self(type) && event == ATTACKED) {
            if (key == MAX_RANGE || key == CHANCE || key == AIM_CHANCE) return 0;
            if (key == PROBABILITY) return reason == READY ? 100 : 0;
        }
        switch (key) {
            case ACTOR: return actor;
            case FROM_CELL: return from;
            case AIM_CELL: return aim;
            case TARGET: return target;
            case VICTIM: return victim;
            case EVENT: return event;
            case ACTION_TYPE: return type;
            case CHARGE_COST: return itemskills::ranged(type) && event == ATTACKED;
            case REACH_CELL: return via;
            case PROTECTION: return guard.bonus(victim);
            case GUARD_SOURCE: return b.hidden(guard.source) ? -1 : guard.source;
            case CONTACT_PENALTY: return penalty(b);
            case MIN_RANGE: return event==ATTACKED ? itemskills::minimum(type) : 1;
            case SELF_TARGET: return itemskills::self(type) && event==ATTACKED;
            case PUSH_CELL: return landing;
            case REASON: return reason;
            case MAX_RANGE: return range(b);
            case DISTANCE: return distance(b);
            case EFFECT_POWER: return damage::effect(type,distance(b)).power;
            case VALUE: return event == ATTACKED ? cost.ap : 0;
            case EXTRA: return event == ATTACKED ? cost.fatigue : 0;
            case SKILL: return stats(b).skill;
            case DEFENSE: return stats(b).defense;
            case ADJACENT: return adjacent;
            case SURROUND: return p.surround;
            case EFFECTIVE_DEFENSE: return p.defense;
            case ACTION_BONUS: return cost.accuracy;
            case HEIGHT_BONUS: return p.height;
            case DISTANCE_BONUS: return p.distance;
            case DIVERSION_PENALTY: return p.diversion;
            case OBSTRUCTIONS: return obstacles;
            case PASS_CHANCE: return p.pass;
            case CHANCE: return victim < 0 ? 0 : p.chance;
            case AIM_CHANCE: return original(b,reason == OBSCURED).chance;
            case PROBABILITY: return reason != READY ? 0 : original(b,false).probability();
        }
        return -1;
    }
};

struct Preview {
    Attempt attempt;
    field::Interference cover;
    ActionReason reason;

    double read(const field::Board& b, int key) const {
        if (key == REASON) return reason;
        if (reason == BAD_ACTOR || reason == BAD_TARGET || reason == BAD_SKILL) return -1;
        if (key == SCREEN_COVER) {
            for (int i=0; i<cover.count; ++i) {
                const auto& t=b.tiles[cover.obstacles[i]];
                if (t.part==LOT_WALL && t.cover==LOW_COVER) return 1;
            }
            return 0;
        }
        return attempt.read(b,key,ATTACKED,reason);
    }
};

// A departure reaction targets the mover even when a stationary
// ally occupies the threatened hex. The journal keeps both facts.
inline Attempt contact(const field::Board& b, int actor, int target, int mover=-1) {
    const int victim = mover<0 ? b.tiles[target].occupant : mover;
    // The opening strike during salvage talks has one attacker. Neither
    // side exercised control yet, so allies confer no surround bonus.
    const int count = b.parley ? 1 : movement::controllers(b,victim,target,movement::dockControl);
    return {actor,b.positions[actor],target,target,victim,0,count,0,b.spirit[actor],victim >= 0 ? b.spirit[victim] : STEADY};
}

inline Attempt contact(const field::Board& b, int actor, int target, const gear::Loadout& kit,int mover=-1) {
    auto attempt = contact(b,actor,target,mover);
    attempt.type = itemskills::first(kit.actions() & itemskills::contactMask);
    return attempt;
}

// Prefer the continuation of the approach line. Side exits must still
// increase separation and satisfy the board's normal one-step height rule.
inline int pushCell(const field::Board& b, int from, int target) {
    for (int dir=0; dir<6; ++dir) {
        if (b.adjacent(from,dir) != target) continue;
        constexpr int options[] = {0,1,5};
        for (const int side : options) {
            const int to = b.adjacent(target,(dir+side)%6);
            if (b.vacant(to) && b.inContact(target,to) && (!b.wide() || b.tiles[to].visible)) return to;
        }
    }
    return -1;
}

inline Preview preview(const field::Board& b, int actor, int target, int ap, int fatigueLeft,
                       const gear::Loadout* equipped = nullptr, const turns::Schedule* schedule = nullptr,
                       int requested = -1, bool reachOnly = false) {
    Preview p{};
    p.reason = BAD_ACTOR;
    if (actor>=b.extent || !field::validUnit(actor) || !b.validCell(b.positions[actor]) || b.spirit[actor] == FLEEING) return p;
    p.reason = BAD_TARGET;
    if (!b.validCell(target)) return p;
    const int victim = b.tiles[target].occupant;
    const bool stance = itemskills::self(requested);
    if(b.truce && !stance)return p;
    const bool drum=actor<field::crew && victim<0 && b.prop(target)==PULSE_DRUM && b.tiles[target].visible;
    if (stance ? victim != actor : victim < 0 ? !drum && (!reachOnly || !b.vacant(target)) :
        (victim < field::crew) == (actor < field::crew)) return p;
    const int from = b.positions[actor];
    const bool near = b.inContact(from,target);
    const auto& kit = equipped ? *equipped : gear::fixture(actor);
    const auto& module = kit.items[MODULE];
    const auto actions = kit.species ? kit.actions() : gear::spec(module.kind).actions;
    // The automatic choice is retained for AI, old replays and a direct
    // click on an opponent. A specified skill never falls through to it.
    const auto remote = actions & ~itemskills::contactMask;
    int type = requested;
    if (type == -1) {
        type = itemskills::first(remote && (!near || !(actions & itemskills::contactMask)) ? remote : actions);
        // Dual-mode emitters default to a pulse. At their far edge the
        // paired focus is the only mode in reach. Never auto-select a stance.
        if (type >= GLINT_PULSE && itemskills::ranged(type) && (actions & gear::bit(type+1))) {
            const int sight = b.profiles[actor].sight(b.injuries[actor]);
            const int base = action(type).range;
            const int dh = b.elevation(from,target);
            if (sight > base && b.distance(from,target) > base + (!itemskills::spread(type) && dh > 0 ? dh : 0)) ++type;
        }
    }
    if (!itemskills::valid(type)) return {{},{},BAD_SKILL};
    p.attempt = {actor,from,target,target,victim,type,0,0,b.spirit[actor],victim < 0 ? STEADY : b.spirit[victim]};
    p.attempt.actorState = b.injuries[actor];
    p.reason = READY;
    if (!kit.species && module.kind == EMPTY_GEAR) p.reason = NO_MODULE;
    else if (!kit.species && !module.condition) p.reason = BROKEN_MODULE;
    else if (!((actions | kit.technique(b.profiles[actor].role)) & gear::bit(type))) p.reason = BAD_SKILL;
    else if (schedule && schedule->people[actor].stunned) p.reason = BAD_ACTOR;
    else if (drum && (!itemskills::ranged(type) || itemskills::spread(type))) p.reason = NO_PULSE;
    else if (stance) {
        if (schedule && (schedule->people[actor].deflecting || schedule->people[actor].guarding))
            p.reason = ACTIVE_STANCE;
    } else if (itemskills::pull(type)) {
        // A straight or oblique two-hex gap can have two shared neighbours.
        // Pull through an empty one only. Never pass through a figure, a
        // blocked tile or an elevation difference greater than one level.
        const int distance=b.distance(from,target);
        if(distance>p.attempt.range(b))p.reason=TOO_FAR;
        else if(distance!=2)p.reason=POINT_BLANK;
        else if(victim>=0 && schedule && schedule->people[victim].shielded)p.reason=IMMUNE;
        else{
            p.reason=NO_LANDING;
            for(int d=0;d<6;++d){
                const int to=b.adjacent(from,d);
                if(!b.vacant(to) || !bridge(b,from,to,target))continue;
                p.attempt.landing=to;
                p.reason=READY;
                break;
            }
        }
    } else if (type==PIKE_REACH) {
        const int distance=b.distance(from,target);
        if(distance>p.attempt.range(b))p.reason=TOO_FAR;
        else if(!near && field::absInt(p.attempt.elevation(b))>=2)p.reason=NO_CONTACT;
        else if(distance==2 && (p.attempt.via=reachCell(b,actor,target))<0)p.reason=OBSCURED;
        else if(victim>=0)
            p.attempt.adjacent=b.parley ? int(near) : movement::controllers(b,victim,target,movement::dockControl);
    } else if (!itemskills::ranged(type)) {
        if (!near) p.reason = requested == -1 ? NO_PULSE : b.distance(from,target) > 1 ? TOO_FAR : NO_CONTACT;
        else {
            if (victim >= 0) {
                p.attempt = contact(b,actor,target);
                p.attempt.type = type;
            }
            if (type == TICK_PUSH) {
                if (victim >= 0 && schedule && schedule->people[victim].shielded) p.reason = IMMUNE;
                else if ((p.attempt.landing = pushCell(b,from,target)) < 0) p.reason = NO_LANDING;
            }
        }
    } else {
        const int line = b.line(from,target,&p.cover);
        p.attempt.obstacles = p.cover.count;
        if (p.attempt.distance(b)<itemskills::minimum(type)) p.reason = requested == -1 ? NO_CONTACT : POINT_BLANK;
        else if (!kit.charges()) p.reason = EMPTY_CELL;
        else if (p.attempt.distance(b) > p.attempt.range(b)) p.reason = TOO_FAR;
        else if (line == BLOCKED_LINE || (drum && line!=CLEAR_LINE)) p.reason = OBSCURED;
        else if (!itemskills::spread(type) && movement::controllers(b,actor,from,movement::dockControl)) p.reason = ENGAGED;
    }
    if (schedule) p.attempt.capture(b,*schedule);
    if (p.reason != READY) return p;
    const auto cost = action(p.attempt.type,b.profiles[actor].perks);
    p.reason = ap < cost.ap ? NO_AP : fatigueLeft < cost.fatigue ? TIRED : READY;
    return p;
}
// Exact axial dot product. The inclusive edge matters on a hex grid.
// For 15 degrees the rational threshold lies between the same two
// lattice rays as cos²(15°) at every distance up to four.
inline bool inSector(const field::Board& b,const Attempt& a,int cell){
    const int range=b.distance(a.from,cell);
    if(range<1 || range>a.range(b))return false;
    const int v=b.r(a.aim)-b.r(a.from), u=2*(b.q(a.aim)-b.q(a.from))+v;
    const int y=b.r(cell)-b.r(a.from), x=2*(b.q(cell)-b.q(a.from))+y;
    const int dot=u*x+3*v*y;
    if(dot<=0)return false;
    const int norm=(u*u+3*v*v)*(x*x+3*y*y);
    const int angle=itemskills::angle(a.type);
    return angle==120 ? 4*dot*dot>=norm : angle==60 ? 4*dot*dot>=3*norm :
           angle==30 && 1000LL*dot*dot>=933LL*norm;
}
// A blocked ray is never tested. Figures and low objects screen each
// individual ray. Every exposed figure gets exactly one independent test.
inline bool sectorRay(const field::Board& b,const turns::Schedule& s,const Attempt& axis,
                      int cell,Attempt& ray) {
    if(!inSector(b,axis,cell) || b.tiles[cell].cover!=OPEN)return false;
    field::Interference cover;
    if(b.line(axis.from,cell,&cover)==BLOCKED_LINE)return false;
    const int who=b.tiles[cell].occupant;
    ray={axis.actor,axis.from,cell,cell,who,axis.type,0,cover.count,
         axis.attackerSpirit,who<0 ? STEADY : b.spirit[who]};
    if(who>=0)ray.capture(b,s);
    return true;
}
} // namespace hit

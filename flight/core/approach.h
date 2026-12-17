#pragma once
#include "pirates.h"
#include "world.h"

namespace approach {
// A signed bounty names one fleet in one system. An unrelated interception,
// even on the way to that same objective, still starts an ordinary battle.
inline bool assigned(const world::Clock& clock) {
    const auto& job=clock.jobs.active;
    if (!clock.bank.pressure || !clock.cluster.enabled || clock.ground.active() ||
        job.id<=0 || job.returning || job.kind()!=JOB_HUNT) return false;
    const int group=clock.pending();
    return group>=0 && job.target==clock.cluster.atlas[clock.cluster.here].map.uid(FLEET,group) &&
           clock.cluster.local[clock.cluster.here].fleet.band[group].contract==job.id;
}
// A nearby marked base can supply the tactical location of this one
// encounter. Keep the actual ship, the contact and all travel data intact.
inline world::Meeting meeting(const world::Clock& clock) {
    auto place=clock.contact();
    if (place.site!=DECK || !assigned(clock)) return place;
    const auto& system=clock.cluster;
    const auto& map=system.atlas[system.here].map;
    const auto& group=system.local[system.here].fleet.band[place.group];
    if (intercept::distance(group.pos,map.routes[place.group].base)>chart::baseRadius) return place;
    const int refuge=jobs::hideout(map,place.group);
    if (refuge<0) return place;
    const int id=jobs::localOf(refuge);
    if (((refuge>>8)&255)==TILE) {
        if (intercept::distance(group.pos,geography::position(map.ports[id]))>chart::dockingRadius(map,id)+4.) return place;
        place.site=SURFACE;
    } else place.site=ASTEROID;
    place.location=id;
    return place;
}

// Only the resolved location matters. Either ship may have initiated contact,
// and a hunt near its base can still end up at a warehouse or a mine.
enum Start { STANDARD, QUIET, BOARDING };
inline Start start(const world::Clock& clock,int site) {
    if (!assigned(clock)) return STANDARD;
    return site==DECK ? BOARDING : QUIET;
}

// The same test drives the public warning and an actual footfall on either
// side. Figures do not cast shadows. Low cover halves the four-hex area.
inline bool sees(const field::Board& b,int observer,int cell) {
    const int from=b.positions[observer];
    if (from<0) return false;
    const int d=b.distance(from,cell);
    if (d>4 || d>b.profiles[observer].sight(b.injuries[observer])) return false;
    const int line=b.line(from,cell);
    return line==CLEAR_LINE || (line==PARTIAL_LINE && d<=2);
}
inline bool spotted(const field::Board& b) {
    for (int id=0;id<field::crew;++id) if (b.positions[id]>=0)
        for (int other=field::crew;other<b.extent;++other)
            if (sees(b,other,b.positions[id])) return true;
    return false;
}
inline bool warning(const field::Board& b,int cell) {
    if (!b.tiles[cell].visible || b.tiles[cell].cover!=OPEN) return false;
    for (int other=field::crew;other<b.extent;++other)
        if (!b.hidden(other) && sees(b,other,cell)) return true;
    return false;
}

// Plan the circuit without the crew's positions, occupancy or control. Each
// lookout makes at most one short MOVE per activation. The rest keep their
// posts but can see a crossing, and keep their usual slots in the queue.
inline void unaware(field::Board& b) {
    for (int id=0;id<field::crew;++id) if (b.positions[id]>=0) {
        b.tiles[b.positions[id]].occupant=-1;
        b.positions[id]=-1;
    }
}
inline int circuit(const turns::Schedule& s,int actor) {
    int index=0;
    for (int id=field::crew;id<actor;++id) if (s.people[id].startingHP) ++index;
    return index;
}
struct Watch {
    unsigned alarm=0, cursors=0;
    // On a bounty the occupant carries the beacon until they fall,
    // flee or deposit it at the inner post. An empty cell is a pickup.
    int beacon=-1;
    bool boarding=false; // open deck bounty, no lookouts or alarm sequence
    int carrier(const field::Board& b) const {
        if(beacon<0)return -1;
        const int id=b.tiles[beacon].occupant;
        if(id<0 || b.spirit[id]==FLEEING)return -1;
        return id>=field::crew && beacon==objective::cache(b) ? -1 : id;
    }
    bool quiet(const field::Board& b) const {return b.infiltration && !alarm;}
    int point(int index) const {return (cursors>>(2*index))&3u;}
    void advance(int index,int next) {
        cursors=(cursors&~(3u<<(2*index))) | (unsigned(next&3)<<(2*index));
    }
    void arrived(const field::Board& b,const turns::Schedule& s,int actor) {
        if (actor<field::crew) return;
        const int index=circuit(s,actor);
        if (index>=3) return;
        const int current=point(index);
        // A post or another lookout can occupy a waypoint. Don't skip
        // an empty one just because the route crosses a later waypoint.
        for (int i=0;i<4;++i) {
            const int goal=b.patrol[index][(current+i)&3];
            if (b.positions[actor]==goal) {
                advance(index,current+i+1);
                return;
            }
            if (b.tiles[goal].occupant<field::crew) return;
        }
    }
    pirates::Decision choose(const field::Board& b,const turns::Schedule& s) const {
        constexpr pirates::Decision end{END_TURN,0};
        const int actor=s.active(),index=circuit(s,actor);
        const auto& p=s.people[actor];
        if (index>=3 || p.ap!=p.maxAP()) return end;
        auto map=b;
        unaware(map);
        const movement::detail::Routes routes(map,actor);
        for (int i=0;i<4;++i) {
            const int goal=map.patrol[index][(point(index)+i)&3];
            movement::Path path{};
            if (!map.vacant(goal) || !routes.trace(path,goal)) continue;
            movement::Cost spent{};
            int dest=-1;
            for (int j=1;j<=path.steps && j<=2;++j) {
                spent=spent+path.costs[j];
                if (spent.ap>p.ap || spent.fatigue>s.availableFatigue()) break;
                if (map.vacant(path.cells[j])) dest=path.cells[j];
            }
            if (dest>=0) return {MOVE,dest};
        }
        return end;
    }
};
}

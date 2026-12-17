#pragma once
#include "movement.h"
#include "turns.h"

namespace fauna {
constexpr int pollenRadius=3, pollenFatigue=18;
inline bool capable(const field::Board& b,const turns::Schedule& s,int slot){
    return b.positions[slot]>=0 && b.spirit[slot]!=FLEEING && !s.people[slot].stunned;
}
inline int relative(const field::Board& b,const turns::Schedule& s,int actor,int form){
    int best=-1,near=b.cells;
    for(int id=field::crew;id<b.extent;++id){
        const auto& g=s.people[id].gear;
        if(g.form!=form || g.species!=s.people[actor].gear.species || !capable(b,s,id))continue;
        if(form==WILD_SPECIAL && g.phase!=WILD_RELEASE)continue;
        const int d=b.distance(b.positions[actor],b.positions[id]);
        if(d<near){best=id;near=d;}
    }
    return best;
}
// A call overrides fear. A true rout still uses the normal evacuation
// rules. Once an orphan has nobody left to follow it fights independently.
inline int follow(const field::Board& b,const turns::Schedule& s,int actor){
    const auto& p=s.people[actor];
    if(!capable(b,s,actor) || p.tauntedBy>=0)return -1;
    if(p.gear.form==WILD_ELDER)return relative(b,s,actor,WILD_YOUNG);
    if(p.gear.form!=WILD_YOUNG)return -1;
    if(p.gear.species==SPARKPAW || p.gear.species==SHELLBACK){
        const int caller=relative(b,s,actor,WILD_SPECIAL);
        if(caller>=0)return caller;
    }
    if(b.spirit[actor]<WAVERING && p.vitals.hp*2>p.maxHP)return -1;
    const int elder=relative(b,s,actor,WILD_ELDER);
    return elder>=0 ? elder : relative(b,s,actor,WILD_COMMON);
}
inline bool pollen(const field::Board& b,const turns::Schedule& s,int id){
    if(id<0 || id>=field::crew || b.positions[id]<0)return false;
    for(int k=field::crew;k<b.extent;++k){
        const auto& g=s.people[k].gear;
        if(g.species==NEEDLEBLOOM && g.phase==WILD_RELEASE &&
           b.distance(b.positions[k],b.positions[id])<=pollenRadius)return true;
    }
    return false;
}
inline bool prepare(const field::Board& b,const turns::Schedule& s,int actor){
    if(b.hidden(actor))return false;
    const auto& g=s.people[actor].gear;
    if(g.species==SPARKPAW)return relative(b,s,actor,WILD_YOUNG)>=0;
    // Reserve two seeds beyond the possible focused shot this round.
    if(g.species==SUNCROWN)return g.charges()>=3;
    if(g.species==SHELLBACK)return true;
    for(int i=0;i<field::crew;++i){
        const int cell=b.positions[i];
        if(cell>=0 && b.distance(cell,b.positions[actor])<=pollenRadius && b.visibleTo(PIRATES,cell))
            return true;
    }
    return false;
}
// A full warning round before release. Only an accepted action can move
// the clock. Stun or flight breaks the display immediately. The spore
// cloud takes effect after recovery once per activation, never after WAIT.
inline void signals(const field::Board& b,turns::Schedule& s,bool round,bool changed){
    for(int id=field::crew;id<b.extent;++id){
        auto& g=s.people[id].gear;
        if(g.form!=WILD_SPECIAL)continue;
        if(!capable(b,s,id))g.phase=WILD_IDLE;
        else if(round){
            if(g.phase==WILD_WARNING)g.phase=WILD_RELEASE;
            else if(g.phase==WILD_RELEASE)g.phase=WILD_IDLE;
            else if(prepare(b,s,id))g.phase=WILD_WARNING;
        }
    }
    const int next=s.active();
    if(changed && pollen(b,s,next) && !s.people[next].waited){
        auto& p=s.people[next];
        const int cap=s.statsFor(next).capacity();
        p.fatigue=p.fatigue+pollenFatigue<cap ? p.fatigue+pollenFatigue : cap;
    }
}
// Choose a real, affordable hex nearer to the visible goal. The
// usual allowance, reactions and interrupted MOVE apply.
inline int gather(const field::Board& b,const turns::Schedule& s,int goal,int range=1){
    const int actor=s.active(),ap=s.people[actor].ap,room=s.availableFatigue();
    const int target=b.positions[goal],start=b.distance(b.positions[actor],target);
    if(start<=range)return -1;
    const movement::detail::Routes routes(b,actor);
    int near=start,to=-1;
    movement::Cost best{};
    for(int cell=0;cell<b.cells;++cell){
        const auto& node=routes.nodes[cell];
        if(node.parent<0 || node.cost.ap>ap)continue;
        const int d=b.distance(cell,target);
        if(d<range || d>near || d>=start)continue;
        movement::Path path{};
        if(!movement::preview(path,b,actor,cell,ap,room,movement::dockControl,&routes))continue;
        if(d==near && !movement::detail::cheaper(path.costs[0],best))continue;
        to=cell;near=d;best=path.costs[0];
    }
    return to;
}
} // namespace fauna

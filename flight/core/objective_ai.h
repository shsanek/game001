#pragma once
#include "fauna_behavior.h"

namespace objective {
// A goal is a known post, object or ally. A priority is an opponent
// already seen by the group. Neither can grant vision or a free move.
struct Order {
    int intent=INTENT_NONE, goal=-1, priority=-1;
    bool hold=false;
};

inline int closest(const field::Board& b,const turns::Schedule& s,int target,int except=-1) {
    int best=-1,near=b.cells;
    for(int id=field::crew;id<b.extent;++id){
        if(id==except || !fauna::capable(b,s,id) || s.people[id].tauntedBy>=0)continue;
        const int distance=b.distance(b.positions[id],target);
        if(distance<near){best=id;near=distance;}
    }
    return best;
}

// Both guard posts are generated and reachable even for a lone pirate.
// The second post lies further inside the district, away from the lock.
inline int cache(const field::Board& b){return b.entry[field::crew+1];}
inline Order hunt(const field::Board& b,const turns::Schedule& s,int beacon) {
    const int actor=s.active(),from=b.positions[actor],owner=b.tiles[beacon].occupant;
    if(owner>=0 && owner<field::crew)
        return b.visibleTo(PIRATES,beacon) ? Order{INTENT_RETAKE,-1,owner} : Order{};
    if(beacon==cache(b))return {}; // deposited, resume the ordinary search
    if(owner<0)
        return actor==closest(b,s,beacon) ? Order{INTENT_RECOVER,beacon} : Order{};
    if(actor==owner)return {INTENT_CARRY,cache(b)};
    if(actor==closest(b,s,beacon,owner) && b.distance(from,beacon)>2)
        return {INTENT_ESCORT,beacon};
    return {};
}

// Leave one pair to regroup. Stunned allies cannot close the gap
// themselves. Once reunited both can act normally, including guard stances.
inline Order regroup(const field::Board& b,const turns::Schedule& s) {
    const int actor=s.active();
    for(int id=field::crew;id<b.extent;++id){
        const auto& p=s.people[id];
        const int cell=b.positions[id];
        if(cell<0 || b.spirit[id]==FLEEING || (!p.stunned && p.vitals.hp*2>p.maxHP))continue;
        const int helper=closest(b,s,cell,id);
        if(helper<0 || b.distance(b.positions[helper],cell)<=1)continue;
        if(actor==helper)return {INTENT_RESCUE,cell};
        if(actor==id)return {INTENT_REGROUP,b.positions[helper]};
        break;
    }
    return {};
}

inline int nest(const field::Board& b,const turns::Schedule& s) {
    // Two families share a den in an outer colony. Their young, elders
    // and signal animals keep their own rules. Free adults guard the den.
    int families=0,young=0;
    for(int id=field::crew;id<b.extent;++id){
        const int form=s.people[id].gear.form;
        if(s.people[id].startingHP && form==WILD_ELDER)++families;
        if(b.positions[id]>=0 && form==WILD_YOUNG)++young;
    }
    return families>=2 && young ? b.patrol[0][3] : -1;
}
inline Order den(const field::Board& b,const turns::Schedule& s) {
    const int actor=s.active(),from=b.positions[actor];
    if(s.people[actor].gear.form!=WILD_COMMON)return {};
    const int home=nest(b,s);
    if(home<0)return {};
    int invader=-1,near=4;
    for(int id=0;id<field::crew;++id){
        const int cell=b.positions[id];
        if(cell<0)continue;
        const int d=b.distance(home,cell);
        if(d<near && b.visibleTo(PIRATES,cell)){invader=id;near=d;}
    }
    if(invader>=0)return {INTENT_DRIVE_OFF,-1,invader};
    return b.distance(home,from)>1 ? Order{INTENT_DEN,home} : Order{INTENT_DEN,-1,-1,true};
}
} // namespace objective

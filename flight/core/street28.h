#pragma once
#include "world.h"
#include "objective_ai.h"

namespace street28 {
inline bool ready(const world::Clock& clock,const orbit::Flight& ship) {
    const auto& job=clock.jobs.active;
    return job.id>0 && job.kind()==JOB_URBAN && !job.returning &&
        !clock.cluster.flying() && !clock.ground.active() && clock.pending()<0 &&
        jobs::systemOf(job.target)==clock.cluster.here && jobs::localOf(job.target)==world::docked(ship);
}
inline world::Meeting meeting(const world::Clock& clock){
    auto m=clock.contact();
    const auto& job=clock.jobs.active;
    m.site=SURFACE;
    m.location=jobs::localOf(job.target);
    m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^unsigned(job.id));
    m.mask=(1u<<job.urbanCount())-1;
    return m;
}
struct Battle {
    int kind=-1,goal=-1;
    bool active() const {return kind>=0;}
    bool held(const field::Board& b)const{
        int actor=b.tiles[goal].occupant;
        return actor>=0 && actor<field::crew && b.spirit[actor]!=FLEEING;
    }
    void advance(const field::Board& b,turns::Schedule& s)const{
        if(!held(b))return;
        s.objectiveWon=true;
        s.cursor=s.length;
        for(auto& p:s.people)p.ap=0;
    }
    // A stranded marksman can still reach a free console. Check both
    // hands and both batteries before abandoning a guarded one.
    static bool armed(const field::Board& b,const turns::Schedule& s){
        for(int i=0;i<field::crew;i++)if(b.positions[i]>=0){
            auto kit=s.people[i].gear;
            if(!kit.charges())kit.exchange(SPARE);
            if(kit.actions())return true;
            kit.exchange(BACKUP);
            if(kit.actions())return true;
        }
        return false;
    }
    int approach(const field::Board& b,const turns::Schedule& s)const{
        auto known=b;
        known.conceal();
        const int actor=s.active();
        movement::Path path{};
        movement::preview(path,known,actor,goal,s.people[actor].ap,s.availableFatigue());
        for(int i=1;i<=path.steps;++i)if(known.vacant(path.cells[i]))return path.cells[i];
        return -1;
    }
    objective::Order orders(const field::Board& b,const turns::Schedule& s)const{
        const int actor=s.active(),owner=b.tiles[goal].occupant;
        if(owner==actor)return {INTENT_NONE,-1,-1,true};
        const bool crew=actor<field::crew;
        const bool known=crew ? b.tiles[goal].visible : b.visibleTo(PIRATES,goal);
        if(owner>=0 && known){
            if((owner<field::crew)!=crew)return {INTENT_NONE,-1,owner};
            return {};
        }
        if(crew || actor==objective::closest(b,s,goal))return {INTENT_NONE,goal};
        return objective::regroup(b,s);
    }
};
}

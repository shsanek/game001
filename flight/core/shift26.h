#pragma once
#include "world.h"
#include "objective_ai.h"

namespace shift {
inline bool ready(const world::Clock& clock,const orbit::Flight& ship){
    const auto& work=clock.jobs.active;
    return work.id>0 && work.kind()==JOB_SHIFT && !work.returning &&
        !clock.cluster.flying() && !clock.ground.active() && clock.pending()<0 &&
        jobs::systemOf(work.target)==clock.cluster.here && jobs::localOf(work.target)==world::docked(ship);
}
inline world::Meeting meeting(const world::Clock& clock){
    auto m=clock.contact();
    const auto& work=clock.jobs.active;
    m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^unsigned(work.id));
    m.site=ASTEROID;
    m.location=5+int(m.seed&1);
    m.mask=(1u<<work.risk)-1;
    return m;
}

// The shift shares an escort's hex. It waits there if the escort falls,
// turns back or flees. Only an actual forward step can move the group.
struct Rescue {
    int stage=-1;
    unsigned power=0,lift=0,walk=0;
    bool active() const {return stage>=0;}
    static int lower(const field::Board& b){return b.footprint[0];}
    static int exit(const field::Board& b){return b.stairs[1];}
    static int finish(const field::Board& b){return b.cells-b.base()+2;}
    int workers(const field::Board& b) const {
        return stage<2 ? lower(b) : stage==finish(b) ? exit(b) : b.base()+stage-2;
    }
    int target(const field::Board& b) const {return stage==1 ? b.base() : workers(b);}
    void survey(field::Board& b) const {
        // The emergency call gives the location of the lift. The workers
        // supply the rest of the maintenance plan when power is restored.
        int previous[field::capacity]{},queue[field::capacity];
        int start=b.entry[0]+1,goal=lower(b),tail=0;
        previous[start]=start;
        queue[tail++]=start;
        for(int i=0;i<tail && !previous[goal];++i){
            const int p=queue[i];
            for(int d=0;d<6;++d){
                const int next=b.adjacent(p,d);
                if(next<=0 || previous[next] || b.deployment(next)==CREW ||
                   b.tiles[next].cover!=OPEN || !b.inContact(p,next))continue;
                queue[tail++]=next;
                previous[next]=p;
            }
        }
        for(int at=goal;at && at!=start;at=previous[at])b.tiles[at].explored=true;
        b.tiles[b.stairs[0]].explored=true;
        if(!stage)return;
        for(int p=b.base();p<b.cells;++p)b.tiles[p].explored=true;
        b.tiles[exit(b)].explored=true;
    }
    int action(const field::Board& b,const turns::Schedule& s) const {
        const int actor=s.active();
        if(unsigned(actor)>=field::crew || b.spirit[actor]==FLEEING || s.people[actor].stunned ||
           b.positions[actor]!=target(b))return JOB_NONE;
        return !stage ? JOB_SHIFT_POWER : stage==1 ? JOB_SHIFT_LIFT :
               stage==finish(b) ? JOB_SHIFT_EXIT : JOB_NONE;
    }
    Event operate(field::Board& b,turns::Schedule& s,unsigned sequence){
        if(!stage){
            power=sequence;
            stage=1;
            survey(b);
            return SHIFT_POWERED;
        }
        if(stage==1){
            stage=2;
            lift=sequence;
            return SHIFT_LIFTED;
        }
        s.objectiveWon=true;
        s.cursor=s.length;
        for(auto& p:s.people)p.ap=0;
        return SHIFT_SAVED;
    }
    void follow(const field::Board& b,const movement::Path& path,int destination,unsigned sequence){
        for(int i=0;i<path.steps && path.cells[i]!=destination;++i){
            if(stage<2 || stage==finish(b))return;
            const int from=workers(b);
            const int to=from==b.cells-1 ? exit(b) : from+1;
            if(path.cells[i]==from && path.cells[i+1]==to){
                walk=sequence;
                ++stage;
            }
        }
    }
    template<class State>
    bool valid(const field::Board& b,const State& state,bool retreating,bool saved) const {
        if(!b.gallery() || stage>finish(b) || bool(power)!=(stage>0) ||
           bool(lift)!=(stage>1) || bool(walk)!=(stage>2) ||
           (lift && lift<=power) || (walk && walk<=lift) ||
           power>state.sequence || lift>state.sequence || walk>state.sequence)return false;
        const auto logged=[&](unsigned seq,int event){
            return !seq || state.sequence-seq>=state.count ||
                state.history[seq%(sizeof(state.history)/sizeof(state.history[0]))].event==unsigned(event);
        };
        if(!logged(power,SHIFT_POWERED) || !logged(lift,SHIFT_LIFTED) ||
           (!logged(walk,MOVED) && !logged(walk,INTERRUPTED)))return false;
        if(saved && (retreating || stage!=finish(b) || walk==state.sequence))return false;
        return true;
    }
    // Walk the shortest surveyed path to the post. A fighter already
    // escorting the shift has priority. The others engage the blockade.
    int nextStep(const field::Board& b,const turns::Schedule& s) const {
        auto seen=b;
        seen.conceal();
        const int actor=s.active(),post=target(b);
        // The narrow gallery cannot be passed side by side. Clear
        // friendly blockers first, especially a guard waiting on the exit.
        const int from=seen.positions[actor];
        if(stage>=2 && post!=exit(b)){
            if(from==exit(b)){
                for(int d=0;d<6;++d){
                    const int to=seen.adjacent(from,d);
                    if(seen.vacant(to) && seen.inContact(from,to))return to;
                }
            }else if(seen.upper(from) && from>post){
                const int to=from==b.cells-1 ? exit(b) : from+1;
                if(seen.vacant(to))return to;
            }
        }
        int goal=post;
        if(from==post){
            if(stage<2 || stage==finish(b))return -1;
            goal=post==b.cells-1 ? exit(b) : post+1;
        }else if(!seen.vacant(post))return -1;
        if(!seen.vacant(goal))return -1;
        int runner=-1,best=100000,next=-1;
        for(int id=0;id<field::crew;++id){
            if(seen.positions[id]<0 || seen.spirit[id]==FLEEING || s.people[id].stunned)continue;
            if(goal!=post && id!=actor)continue;
            const movement::detail::Routes routes(seen,id,movement::dockControl,goal);
            const auto& n=routes.nodes[goal];
            if(n.parent<0 || n.cost.ap>=best)continue;
            best=n.cost.ap;
            runner=id;
            next=goal;
            for(int at=goal;at!=seen.positions[id];at=routes.nodes[at].parent)
                if(seen.vacant(at))next=at;
        }
        return runner==actor ? next : -1;
    }
};
}

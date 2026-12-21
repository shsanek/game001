#pragma once
#include "world.h"
#include "objective_ai.h"

// Timed control of a terminal. A data contract uses its assigned venue,
// a relay assault uses the orbit of a surveyed pirate hideout. The latter
// has guards on duty before the reserve responds to the alarm.
namespace download {
inline bool ready(const world::Clock& clock,const orbit::Flight& ship) {
    if(clock.jobs.active.kind()==JOB_RAID)return jobs::base31::ready(clock,ship);
    return jobs::dropzone::ready(clock,ship,JOB_DOWNLOAD);
}
inline world::Meeting meeting(const world::Clock& clock){
    auto m=clock.contact();
    const auto& job=clock.jobs.active;
    const jobs::DownloadTerms terms(job);
    m.site=terms.site;
    m.location=jobs::localOf(job.client());
    // A later visit to this hideout finds the same deck and guard posts.
    const int key=job.kind()==JOB_RAID ? job.target : job.id;
    m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^unsigned(key));
    m.mask=(1u<<terms.count)-1;
    return m;
}

struct Raid {
    unsigned linked=0; // round of connection, zero while exploring
    int progress=0;
    unsigned arrived=0; // one bit per berth, including fallen or evacuated guards
    int terminal=-1,gate[2]{-1,-1};
    bool active() const {return terminal>=0;}
    int next() const {return __builtin_ctz(~arrived);}
    // The generator reserves a post reachable with twelve occupied berths.
    // Flood the real terrain to select two existing doors or perimeter exits.
    // This uses immutable entry cells, never current occupancy or visibility.
    void layout(const field::Board& b,int districtGoal=-1){
        terminal=b.entry[field::crew];
        if(districtGoal>=0)terminal=districtGoal;
        else if(b.planned && b.site()==SURFACE)terminal=field::fixtures27::terminal(b);
        else if(b.tiles[terminal].part==LOT_GATE){
            for(int d=0;d<6;++d){
                const int v=b.adjacent(terminal,d);
                if(v>=0 && b.tiles[v].cover==OPEN && b.tiles[v].part!=LOT_GATE &&
                   !b.perimeter(v) && b.inContact(terminal,v)){terminal=v;break;}
            }
        }
        int depth[field::capacity]{},queue[field::capacity];
        int head=0,tail=0;
        queue[tail++]=terminal;
        depth[terminal]=1;
        while(head<tail){
            const int p=queue[head++];
            for(int d=0;d<(districtGoal<0 ? 6 : b.edges());d++){
                const int v=b.adjacent(p,d);
                if(v<0 || depth[v] || b.tiles[v].cover!=OPEN || !b.inContact(p,v))continue;
                depth[v]=depth[p]+1;
                queue[tail++]=v;
            }
        }
        for(int i=0;i<2;++i){
            int best=100000;
            for(int j=1;j<tail;++j){
                const int p=queue[j];
                if(p==gate[0] || (!b.perimeter(p) && b.tiles[p].part!=LOT_GATE))continue;
                int score=field::absInt(depth[p]-6)*4+(b.tiles[p].part==LOT_DOCK ? 12 : 0);
                if(i && b.distance(p,gate[0])<4)score+=16;
                if(score<best){best=score;gate[i]=p;}
            }
        }
    }
    int holder(const field::Board& b,bool retreating) const {
        const int who=b.tiles[terminal].occupant;
        return who<0 || who>=field::crew || retreating || b.spirit[who]==FLEEING ? -1 : who;
    }
    objective::Order defend(const field::Board& b,int actor) const {
        const int owner=b.tiles[terminal].occupant;
        if(owner==actor)return {INTENT_NONE,-1,-1,true};
        if(owner<0 || !b.visibleTo(PIRATES,terminal))return {INTENT_NONE,terminal};
        return owner<field::crew ? objective::Order{INTENT_NONE,-1,owner} : objective::Order{};
    }
    int wave(int risk) const {
        const int slots=arrived ? 32-__builtin_clz(arrived) : 0;
        return risk==1 ? slots : (slots+1)/2;
    }
    int due(const jobs::DownloadTerms& terms,unsigned round) const {
        if(next()>=terms.count)return -1;
        const int delay=terms.after(next());
        return !linked ? 0 : round-linked>=unsigned(delay) ? 0 : delay-int(round-linked);
    }
    gear::Patrol patrol(const jobs::DownloadTerms& terms,unsigned seed) const {
        gear::Patrol p{seed,terms.count,true,true};
        p.assign(terms.site,(1u<<p.count)-1);
        if(terms.specialist!=RAIDER_NONE && p.berth>=0)p.local=terms.specialist;
        return p;
    }
    // Reinforcements join at the back of this pass. A blocked door delays
    // entry. Nobody is displaced and no existing actor gets fresh AP.
    void reinforce(field::Board& b,turns::Schedule& s,const jobs::DownloadTerms& terms,unsigned seed){
        const auto group=patrol(terms,seed);
        for(int i=0;i<group.count;++i){
            if(s.round-linked<unsigned(terms.after(i)))break;
            const int cell=gate[i%2];
            if(!b.vacant(cell) || (arrived&(1u<<i)))continue;
            arrived|=1u<<i;
            const int id=field::crew+i;
            b.positions[id]=cell;
            b.tiles[cell].occupant=id;
            auto& p=s.people[id];
            p.gear=group.grant(id);
            p.patrolGrant(p.gear,b.profiles[id],group,id);
            p.vitals={p.startingHP,p.startingBody,p.startingHead};
            p.initialCharges=p.gear.totalCharges();
            p.ap=p.maxAP();
            p.score=p.nextPriority();
            p.control(b,id);
            const int at=s.firstPass>s.cursor ? s.firstPass : s.cursor+1;
            for(int j=s.length;j>at;--j)s.line[j]=s.line[j-1];
            s.line[at]=id;
            ++s.firstPass;
            ++s.length;
        }
    }
    void advance(field::Board& b,turns::Schedule& s,const jobs::DownloadTerms& terms,unsigned seed,bool retreating){
        if(!linked || s.ended() || retreating)return;
        if(holder(b,false)>=0 && ++progress==terms.rounds){
            s.objectiveWon=true;
            s.cursor=s.length;
            for(auto& p:s.people)p.ap=0;
            return;
        }
        reinforce(b,s,terms,seed);
    }
    bool valid(const field::Board& b,const turns::Schedule& s,const jobs::DownloadTerms& terms,bool retreating) const {
        if((arrived>>2)&~arrived)return false;
        const unsigned garrison=(1u<<terms.posted)-1;
        if((arrived&garrison)!=garrison)return false;
        if(!linked)return !progress && arrived==garrison;
        if(linked>s.round || unsigned(progress)>unsigned(terms.rounds) || unsigned(progress)>s.round-linked ||
           (arrived && unsigned(terms.after(31-__builtin_clz(arrived)))>s.round-linked))return false;
        return progress<terms.rounds || holder(b,retreating)>=0;
    }
};
}

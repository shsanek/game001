#pragma once
#include "world.h"
#include "objective_ai.h"

namespace shuttle {
using jobs::ShuttleTerms;

inline bool ready(const world::Clock& clock,const orbit::Flight& ship){
    return jobs::dropzone::ready(clock,ship,JOB_SHUTTLE);
}
inline world::Meeting meeting(const world::Clock& clock){
    auto m=clock.contact();
    const auto& job=clock.jobs.active;
    const ShuttleTerms terms(job);
    m.site=terms.site;
    m.location=jobs::localOf(job.client());
    m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^unsigned(job.id));
    m.mask=(1u<<terms.count)-1;
    return m;
}

struct Sortie {
    int crate=-1,carrier=-1;
    unsigned called=0,deadline=0;
    int index=-1,volume=-1; // immutable archive fixtures, rebuilt with the map
    // A second locker for supplies. Its location is regenerated from the
    // initial map and the durable seal is kept with the dispatch.
    int spare=-1;
    bool packed=false,cooling=false;
    bool atSpare(const field::Board& b,int actor) const {
        return spare>=0 && !packed && b.positions[actor]==spare && (cooling || carrier==actor);
    }
    // The local client reserves the actual two ranks for the return
    // shuttle. Some old street maps marked just the kerb as a dock.
    void layout(field::Board& b,const jobs::Order& job){
        deadline=ShuttleTerms(job).rounds;
        if(job.district()>=0)for(int i=0;i<field::crew;i++)b.tiles[b.entry[i]].part=LOT_DOCK;
    }
    bool active() const {return crate>=0;}
    bool arrived(unsigned round) const {return called && round>called;}
    bool expired(unsigned round) const {return round>deadline;}
    // The landing bay includes both ranks and the spare lane on either
    // side. This leaves free berths even with twelve deployed people.
    static bool pad(const field::Board& b,int p){
        return b.validCell(p) && b.tiles[p].part==LOT_DOCK && b.tiles[p].cover==OPEN &&
            b.distance(b.entry[0],p)<=4;
    }
    // Flood after doors, fittings and all reserved actors have been put
    // in place. A full squad can reach the marker without using a shortcut.
    static int locker(const field::Board& b,int volume=-1){
        int depth[field::capacity]{},queue[field::capacity],tail=1,best=-1,score=-100000;
        queue[0]=b.entry[0]+1;
        depth[queue[0]]=1;
        for(int i=0;i<tail;++i){
            const int p=queue[i];
            int space=0;
            for(int d=0;d<6;++d){
                const int v=b.adjacent(p,d);
                if(!b.vacant(v) || !b.inContact(p,v))continue;
                ++space;
                if(depth[v])continue;
                depth[v]=depth[p]+1;
                queue[tail++]=v;
            }
            if(b.tiles[p].part==LOT_DOCK || b.perimeter(p) || b.pipeEnd(p)>=0)continue;
            if(volume>=0){
                if(p==volume)continue;
                const int value=space-10*field::absInt(depth[p]-4)-5*field::absInt(b.distance(p,volume)-4);
                if(value>score){best=p;score=value;}
                continue;
            }
            if(b.deckModel==DECK_STATION && b.tiles[p].zone!=BAY_FREIGHT)continue;
            const int service=b.planned && b.site()==SURFACE ? field::fixtures27::service(b,p) : 0;
            if(service<0)continue;
            const int value=space+24*service-10*field::absInt(depth[p]-6)-2*b.distance(p,b.entry[field::crew])
                -field::absInt(b.distance(p,b.entry[0])-6);
            if(value>score){best=p;score=value;}
        }
        // Unoccupied fourth watch post is itself a reachable fallback
        // in a district with no spare open floor beyond the dock.
        if(volume>=0 && best<0)return b.entry[0]+1;
        return best<0 ? b.entry[field::crew+3] : best;
    }
    static int manifest(const field::Board& b,bool inside){
        int mask=0;
        for(int id=0;id<field::crew;id++)
            if(b.positions[id]>=0 && (!inside || pad(b,b.positions[id])))mask|=1<<id;
        return mask;
    }
    bool readyToLaunch(const field::Board& b,unsigned round) const {
        return carrier>=0 && arrived(round) && !expired(round) &&
            manifest(b,false)==manifest(b,true);
    }
    int action(const field::Board& b,const turns::Schedule& s) const {
        int actor=s.active();
        if(unsigned(actor)>=field::crew || b.spirit[actor]==FLEEING || s.people[actor].stunned)return JOB_NONE;
        if(atSpare(b,actor))return JOB_PICKUP;
        if(carrier<0)return b.positions[actor]==crate ? JOB_PICKUP : JOB_NONE;
        if(!called && s.round<deadline)return JOB_CALL;
        return readyToLaunch(b,s.round) ? JOB_LIFTOFF : JOB_NONE;
    }
    void drop(const field::Board& b,int id){
        if(carrier!=id)return;
        crate=b.positions[id];
        carrier=-1;
    }
    static void stop(turns::Schedule& s){
        s.objectiveWon=true;
        s.cursor=s.length;
        for(auto& p:s.people)p.ap=0;
    }
    void track(const field::Board& b,turns::Schedule& s,bool retreating){
        if(carrier>=0){
            crate=b.positions[carrier];
            if(b.spirit[carrier]==FLEEING || retreating)drop(b,carrier);
        }
        if(!retreating && expired(s.round) && !s.ended())stop(s);
    }
    bool valid(const field::Board& b,const turns::Schedule& s,bool retreating,bool flew) const {
        if(!b.validCell(crate) || b.tiles[crate].cover!=OPEN || called>s.round ||
           called>=deadline || carrier< -1 || carrier>=field::crew)return false;
        if(carrier>=0 && (b.positions[carrier]!=crate || retreating || b.spirit[carrier]==FLEEING))return false;
        if(!retreating && s.round>deadline+1)return false;
        return !flew || (!retreating && readyToLaunch(b,s.round));
    }
    // A runner retrieves the crate. Everyone else defends the bay. Ignore
    // routes ending in another occupied berth and regroup at the nearest
    // reachable pad hex, so a full squad does not queue on a single point.
    objective::Order orders(const field::Board& b,const turns::Schedule& s) const {
        const int actor=s.active(),from=b.positions[actor];
        auto seen=b;
        seen.conceal();
        if(carrier<0){
            const int occupant=seen.tiles[crate].occupant;
            if(occupant>=field::crew)return {INTENT_NONE,-1,occupant};
            int runner=occupant,best=100000;
            if(runner<0)for(int id=0;id<field::crew;++id){
                if(seen.positions[id]<0 || seen.spirit[id]==FLEEING || s.people[id].stunned)continue;
                const movement::detail::Routes route(seen,id);
                const auto& node=route.nodes[crate];
                if(node.parent>=0 && node.cost.ap<best){runner=id;best=node.cost.ap;}
            }
            if(runner<0)return {};
            if(actor==runner)return {INTENT_NONE,crate};
        }
        if(actor==carrier && spare>=0 && !packed && s.round+3<=deadline && seen.vacant(spare))
            return {INTENT_NONE,spare};
        // Two escorts may leave the bay to break a blockade around the
        // case. They, too, have to return before anyone can launch.
        if(actor!=carrier && actor<3){
            for(int guard=field::crew;guard<seen.extent;++guard)
                if(seen.positions[guard]>=0 && seen.distance(seen.positions[guard],crate)<=1)
                    return {INTENT_NONE,-1,guard};
        }
        if(pad(seen,from))return {INTENT_NONE,-1,-1,true};
        const movement::detail::Routes route(seen,actor);
        int goal=-1;
        for(int p=0;p<b.cells;++p){
            if(!pad(seen,p) || route.nodes[p].parent<0 || !seen.vacant(p))continue;
            if(goal<0 || movement::detail::cheaper(route.nodes[p].cost,route.nodes[goal].cost))goal=p;
        }
        return {INTENT_NONE,goal};
    }
};
}

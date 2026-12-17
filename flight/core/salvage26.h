#pragma once
#include "shuttle.h"
#include "pirates.h"

namespace salvage {
using field::crew;
constexpr int parts=3, med=0, pump=1, core=2;
constexpr int price[]={190,250,740};
constexpr int ours=-1,theirs=-2;
enum Phase { Absent=-3, Feud=-2, Grudge=-1, Race, Pact, Partners };

inline bool ready(const world::Clock& clock,const orbit::Flight& ship){
    const auto& job=clock.jobs.active;
    return job.id>0 && job.kind()==JOB_SALVAGE && !job.returning &&
        !clock.cluster.flying() && !clock.ground.active() && clock.pending()<0 &&
        jobs::systemOf(job.target)==clock.cluster.here && jobs::localOf(job.target)==world::docked(ship);
}
inline world::Meeting meeting(const world::Clock& clock){
    auto m=clock.contact();
    const auto& job=clock.jobs.active;
    m.site=DECK;
    m.location=jobs::localOf(job.target);
    m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^unsigned(job.id));
    m.mask=3;
    return m;
}

// A recovered module occupies an ordinary fitting with no yard charge.
// Every part has its own receipt within this signed contract.
inline bool redeem(world::Clock& clock,roster::Company& squad,int cmd,int contract,int part){
    auto& jobs=clock.jobs;
    const auto& a=jobs.active;
    if(!clock.port || clock.dialogue || clock.cluster.flying() || clock.pending()>=0 || !squad.count ||
       contract<=0 || contract!=a.id || a.kind()!=JOB_SALVAGE || a.action(clock.dockUID())!=JOB_CLAIM ||
       unsigned(part)>=parts || !(jobs.salvageCargo&(1<<part)))return false;
    auto& bank=clock.bank;
    if(cmd==JOB_SCRAP_SELL){
        if(!bank.deposit(price[part],bank.sales))return false;
    }else{
        const int module=part==core ? QUARTERS : INFIRMARY;
        if(!clock.hull.install(module,squad,bank,true,false,true))return false;
    }
    jobs.salvageSpent|=1<<part;
    jobs.salvageCargo&=~(1<<part);
    return true;
}

// Place the two loose fittings on reachable floor with the actual doors
// closed, even for a 12-person formation. The rival is already at a pump.
// Their second hatch is reached by walking away from the party's berths.
struct Layout {
    int cell[parts],hatch;
    Layout(const field::Board& b){
        int depth[field::capacity]{},queue[field::capacity];
        int tail=1;
        depth[queue[0]=b.entry[0]+1]=1;
        for(int i=0;i<tail;i++)for(int d=0;d<6;d++){
            int p=b.adjacent(queue[i],d);
            if(!b.vacant(p) || depth[p] || !b.inContact(queue[i],p))continue;
            depth[p]=depth[queue[i]]+1;
            queue[tail++]=p;
        }
        cell[pump]=b.entry[crew];
        const movement::detail::Routes runner(b,crew);
        auto pick=[&](int steps,int skip,int skip2,int bay){
            const bool rival=bay==BAY_HATCH;
            int best=-1,score=-1000000;
            for(int i=0;i<tail;i++){
                const int p=queue[i];
                if(p==skip || p==skip2 || b.tiles[p].part==LOT_DOCK || b.perimeter(p) ||
                   b.fixtureIndex(p)>=0 || b.pipeEnd(p)>=0)continue;
                if(b.deckModel==DECK_WRECK){
                    // The rival launch is moored off the loading road,
                    // never at the escape tube past the bridge.
                    if(b.tiles[p].zone!=bay || (rival && p%b.columns>b.columns/2))continue;
                }
                int space=0;
                for(int d=0;d<6;d++)if(b.vacant(b.adjacent(p,d)))++space;
                const auto& path=runner.nodes[p];
                if(rival && (path.parent<0 || b.distance(p,cell[pump])<3))continue;
                int value=rival ? 4*depth[p]-10*field::absInt(path.cost.ap-10)
                                : -20*field::absInt(depth[p]-steps)+3*space;
                if(skip>=0)value+=b.distance(p,skip);
                if(skip2>=0)value+=b.distance(p,skip2);
                if(value>score){best=p;score=value;}
            }
            return best;
        };
        cell[med]=pick(b.deckModel==DECK_WRECK?4:5,cell[pump],-1,BAY_SICKBAY);
        cell[core]=pick(11,cell[med],cell[pump],BAY_CORE);
        hatch=pick(0,cell[med],cell[core],BAY_HATCH);
    }
};
struct Part {
    // A part is either loose, attached to exactly one actor at their
    // current cell, or stowed irrevocably at one of the two hatches.
    int cell=-1,carrier=-1;
};
struct Run {
    int phase=Absent;
    Part load[parts]{};
    int hatch=-1; // regenerated, never read from a save
    bool active() const {return phase!=Absent;}
    bool pact() const {return phase>Race;}
    void sync(field::Board& b) const {
        b.parley=phase>=Race;
        b.truce=pact();
    }
    void start(field::Board& b,int trust){
        const Layout layout(b);
        hatch=layout.hatch;
        for(int i=0;i<parts;i++)load[i].cell=layout.cell[i];
        phase=trust<0 ? Grudge : Race;
        sync(b);
    }
    void anger(field::Board& b){phase=Feud;sync(b);}
    int owner(int i) const {
        if(!pact())return 0;
        return i==pump || (i==core && phase==Pact) ? theirs : ours;
    }
    int hold(bool rival) const {
        int mask=0;
        for(int i=0;i<parts;i++)if(load[i].cell==(rival ? theirs : ours))mask|=1<<i;
        return mask;
    }
    bool pad(const field::Board& b,int p,bool rival) const {
        return rival ? b.validCell(p) && b.tiles[p].cover==OPEN && !b.upper(p) &&
            (p==hatch || b.inContact(hatch,p)) : shuttle::Sortie::pad(b,p);
    }
    bool loose(int p) const {
        for(auto& part:load)if(part.cell==p && part.carrier<0)return true;
        return false;
    }
    int carrying(int actor) const {
        for(int i=0;i<parts;i++)if(load[i].carrier==actor)return i;
        return -1;
    }
    int pickup(int p,bool rival) const {
        for(int i=parts-1;i>=0;i--)
            if(load[i].cell==p && load[i].carrier<0 && owner(i)!=(rival ? ours : theirs))return i;
        return -1;
    }
    void drop(const field::Board& b,int actor){
        int i=carrying(actor);
        if(i>=0)load[i]={b.positions[actor],-1};
    }
    bool readyToGo(const field::Board& b) const {
        return hold(false) && shuttle::Sortie::manifest(b,false)==shuttle::Sortie::manifest(b,true);
    }
    bool split(const turns::Schedule& t) const {
        return phase==Race && t.round<=2 && unsigned(t.active())<crew &&
            t.firstPass>t.crewOnField && load[core].carrier<0 && load[core].cell>=0;
    }
    int action(const field::Board& b,const turns::Schedule& t) const {
        const int actor=t.active();
        if(actor<0 || b.spirit[actor]==FLEEING || t.people[actor].stunned)return JOB_NONE;
        const bool rival=actor>=crew;
        const int p=b.positions[actor];
        if(carrying(actor)>=0)return pad(b,p,rival) ? JOB_STOW : JOB_NONE;
        if(pickup(p,rival)>=0)return JOB_STRIP;
        return !rival && readyToGo(b) ? JOB_DEPART : JOB_NONE;
    }
    Event issue(field::Board& b,turns::Schedule& t,const jobs::Board& jobs,int cmd,unsigned& detail){
        const int actor=t.active(),p=b.positions[actor];
        if(cmd==JOB_SPLIT){
            if(!split(t))return STARTED;
            phase=jobs.salvageTrust>0 ? Partners : Pact;
            sync(b);
            return SALVAGE_AGREED;
        }
        if(!cmd || cmd!=action(b,t))return STARTED;
        if(cmd==JOB_DEPART){shuttle::Sortie::stop(t);return SALVAGE_LEFT;}
        const bool rival=actor>=crew;
        const int i=cmd==JOB_STRIP ? pickup(p,rival) : carrying(actor);
        detail|=unsigned(i)<<8;
        if(cmd==JOB_STOW){
            load[i]={rival ? theirs : ours,-1};
            return SALVAGE_STOWED;
        }
        if(!rival && !pact() && i!=med)anger(b);
        load[i]={p,actor};
        return SALVAGE_TAKEN;
    }
    bool expired(unsigned round) const {return round>jobs::salvageRounds;}
    void track(const field::Board& b,turns::Schedule& t,bool withdrawing){
        for(auto& item:load)if(item.carrier>=0){
            item.cell=b.positions[item.carrier];
            if(b.spirit[item.carrier]==FLEEING || withdrawing)item.carrier=-1;
        }
        if(!withdrawing && expired(t.round) && !t.ended())shuttle::Sortie::stop(t);
    }
    void settle(jobs::Board& jobs,int outcome) const {
        if(outcome==VICTORY)jobs.salvageCargo=jobs.salvageManifest=hold(false);
        if(phase==Feud)jobs.salvageTrust=-1;
        else if(outcome==VICTORY)jobs.salvageTrust=pact() ? 1 : 0;
    }
    // Move by normal AP and fatigue costs. A blocked hatch has several
    // landing cells. Neither team can pick up, pass or deposit at range.
    pirates::Decision decision(const field::Board& b,const turns::Schedule& t,int risk) const {
        const int actor=t.active(),from=b.positions[actor];
        const bool rival=actor>=crew;
        const int a=action(b,t);
        if(a!=JOB_NONE)return {JOB_ORDER,a};
        constexpr pirates::Decision wait{END_TURN,0};
        const bool loaded=carrying(actor)>=0;
        bool home=loaded;
        int goal=-1;
        if(!loaded){
            if(rival){
                if(phase<0 && (actor!=crew || hold(true)))return pirates::choose(b,t);
                if(actor!=crew && b.positions[crew]>=0)return wait;
                constexpr int order[]={pump,core,med};
                for(int i:order){
                    if(i==core && phase==Race && t.round<unsigned(7-risk))return wait;
                    if(load[i].cell>=0 && load[i].carrier<0 && owner(i)!=ours){goal=load[i].cell;break;}
                }
            }else{
                if(hold(false) || load[med].carrier>=0 || load[med].cell<0)home=true;
                else{
                    // Pick just one runner, letting an ally already at the
                    // part take priority over a faster distant companion.
                    const int part=load[med].cell;
                    int runner=-1,best=field::capacity;
                    for(int i=0;i<crew;++i)if(b.positions[i]>=0 && b.spirit[i]!=FLEEING){
                        const int d=b.distance(b.positions[i],part);
                        if(!d){runner=i;break;}
                        const movement::detail::Routes approach(b,i,movement::dockControl,part);
                        const auto& node=approach.nodes[part];
                        if(node.parent>=0 && node.cost.ap<best){runner=i;best=node.cost.ap;}
                    }
                    if(actor==runner)goal=part;
                    else home=true;
                }
            }
        }
        if(home && pad(b,from,rival))return wait;
        if(!home && (goal<0 || !b.vacant(goal)))return wait;
        const movement::detail::Routes route(b,actor);
        if(home)for(int p=0;p<b.cells;p++)
            if(b.vacant(p) && pad(b,p,rival) && route.nodes[p].parent>=0 &&
               (goal<0 || movement::detail::cheaper(route.nodes[p].cost,route.nodes[goal].cost)))goal=p;
        if(goal<0 || route.nodes[goal].parent<0)return wait;
        int dest=goal;
        while(dest!=from){
            const auto& node=route.nodes[dest];
            if(node.cost.ap<=t.people[actor].ap && node.cost.fatigue<=t.availableFatigue())return {MOVE,dest};
            dest=node.parent;
        }
        return wait;
    }
    int read(const field::Board& b,const turns::Schedule& t,int id,int key,bool blocked) const {
        const bool rival=id==1;
        switch(key){
            case SALVAGE_HOLD:return hold(rival);
            case SALVAGE_PAD:return rival ? hatch : b.entry[0];
            case SALVAGE_ZONE:return pad(b,id,false) ? 1 : pad(b,id,true) ? 2 : 0;
            case SALVAGE_CELL:return unsigned(id)>=parts ? -1 :
                b.hidden(load[id].carrier) ? -3 : load[id].cell;
            case SALVAGE_CARRIER:return unsigned(id)>=parts ? -1 :
                b.hidden(load[id].carrier) ? -2 : load[id].carrier;
            case SALVAGE_ACTION:return blocked ? JOB_NONE : action(b,t);
            case SALVAGE_PACT:return phase;
            case SALVAGE_SPLIT:return !blocked && split(t);
            case SALVAGE_EXPIRED:return expired(t.round);
        }
        return -1;
    }
    template<class V> void fields(V visit){
        visit(phase);
        for(auto& item:load){visit(item.cell);visit(item.carrier);}
    }
    bool valid(const field::Board& b,const turns::Schedule& t,bool retreating,bool flew,int trust) const {
        if(phase<Feud || phase>Partners || (phase==Partners && trust<1) || (phase==Pact && trust!=0) ||
           (phase==Grudge && trust>=0) || (phase>=Race && trust<0) ||
           (!retreating && t.round>jobs::salvageRounds+1))return false;
        unsigned occupied=0;
        for(int i=0;i<parts;i++){
            const auto& part=load[i];
            const int id=part.carrier,p=part.cell;
            if(id< -1 || id>=b.extent || p<theirs || (p<0 && (id>=0 || (owner(i) && owner(i)!=p))))return false;
            if(p>=0 && (!b.validCell(p) || b.tiles[p].cover!=OPEN))return false;
            if(id<0)continue;
            if(b.positions[id]!=p || p<0 || b.spirit[id]==FLEEING || (occupied&(1u<<id)) ||
               (owner(i) && owner(i)!=(id<crew ? ours : theirs)))return false;
            occupied|=1u<<id;
        }
        if(phase==Race && ((hold(false)&6) || (unsigned(load[core].carrier)<crew) ||
                            (unsigned(load[pump].carrier)<crew)))return false;
        return !flew || (!retreating && !expired(t.round) && readyToGo(b));
    }
};
constexpr int bytes=4*(1+2+1+2*parts);
inline bool used(const world::Clock& clock,const Run& run){
    return run.active() || clock.hull.salvaged || clock.jobs.salvageManifest || clock.jobs.salvageTrust;
}
// Three disjoint masks describe the signed manifest and its disposition.
// A spent part may not reappear after loading a partially settled contract.
inline unsigned receipt(const world::Clock& clock){
    const auto& j=clock.jobs;
    return j.salvageCargo | (j.salvageSpent<<3) | (j.salvageManifest<<6) | (clock.hull.salvaged<<9);
}
inline bool unpack(world::Clock& clock,unsigned value){
    auto& j=clock.jobs;
    j.salvageCargo=value&7;
    j.salvageSpent=(value>>3)&7;
    j.salvageManifest=(value>>6)&7;
    clock.hull.salvaged=value>>9;
    if((clock.hull.salvaged&~clock.hull.installed) || (j.salvageSpent&j.salvageCargo) ||
       (j.salvageSpent|j.salvageCargo)!=j.salvageManifest)return false;
    return !j.salvageManifest || (j.active.kind()==JOB_SALVAGE && j.active.returning);
}
}

#pragma once
#include "world.h"
#include "shuttle.h"

namespace mine31 {
constexpr int fee=180,kits=5,kind=-31,siteIndex=8,hostiles=field::slots-field::crew;
constexpr int serial(int uid){return ground::serial(uid>>16,uid&255);}
inline const ground::Map& area(const world::Clock& c,int uid){
    return ground::generate(c.cluster.atlas[uid>>16].map,uid&255);
}
inline globe::Vec point(const ground::Map& g){return jobs::dropzone::site(g,siteIndex);}
inline bool free(const world::Clock& c){return c.jobs.active.id<0 && c.jobs.stories.active()<0;}
inline int price(int index){return index<0 ? 105 : 95+5*((index*7+3)%9);}
inline bool available(const world::Clock& c,int uid){
    if(!ground::validUID(uid) || ground::satellite(uid) || c.mine.spent(serial(uid)))return false;
    const auto& g=area(c,uid);
    return g.height(point(g))>=.24;
}
inline int offer(const world::Clock& c){
    const int id=c.dockUID();
    if(id<0 || c.mine.uid>=0 || !free(c))return -1;
    const int home=c.cluster.here,b=ground::parent(id);
    // A surveyor on a station refers the crew to a nearby planet. A port
    // whose own vein has already collapsed can still sell the next claim.
    for(int n=0;n<ground::perSystem;++n){
        const int uid=ground::uid(home,ground::bodies[(ground::serial(0,b)+n)%ground::perSystem],0);
        if(available(c,uid))return uid;
    }
    return -1;
}
inline bool ready(const world::Clock& c,const orbit::Flight& ship){
    int uid=c.mine.uid;
    const auto& g=c.ground;
    return uid>=0 && free(c) && !c.cluster.flying() && c.pending()<0 &&
        c.cluster.here==(uid>>16) && world::docked(ship)==(uid&255) && g.active() &&
        g.map.id(0)==uid && !g.ship.moving() && g.ship.target<0 && g.packs.tracking<0 &&
        globe::distance(g.ship.pos,point(g.map),g.map.radius)<=.9;
}
inline bool allowed(const world::Clock& c,int action,int token){
    if(c.dialogue || c.cluster.flying() || c.pending()>=0 || !c.hull.integrity)return false;
    if(action==MINE_LAND)return !c.port && token==c.mine.uid && ready(c,orbit::state);
    if(!c.port || c.marketIndex()<0)return false;
    if(action==MINE_BUY)return token>=0 && token==offer(c) && c.bank.credits>=fee;
    if(token!=c.dockUID() || !c.mine.cargo())return false;
    if(action==MINE_SELL)return c.bank.canDeposit(price(c.marketIndex()));
    return action==MINE_REFINE && c.bank.kits+c.bank.workshop.kitSpace()+kits*15<=150*15;
}
inline bool transact(world::Clock& c,int action,int token){
    if(!allowed(c,action,token))return false;
    auto& m=c.mine;
    auto& bank=c.bank;
    if(action==MINE_BUY){
        bank.credits-=fee;
        bank.outlay+=fee;
        m.uid=token;
    }else if(action==MINE_SELL){
        const int amount=price(c.marketIndex());
        if(!bank.deposit(amount,bank.sales))return false;
        ++m.sold;
        m.returns+=amount;
    }else if(action==MINE_REFINE){
        bank.kits+=kits*15;
        ++m.refined;
    }else return false;
    return true;
}
inline bool valid(const world::Clock& c){
    const auto& m=c.mine;
    if(!m.used() || m.uid < -1 || (m.uid!=-1 && !available(c,m.uid)))return false;
    int claims=0,total=0;
    for(auto wave:m.sealed)if(wave){
        if(wave<2)return false;
        ++claims;
        total+=Claim::output(wave);
    }
    return m.raised==total && m.sold>=0 && m.refined>=0 && m.returns%5==0 &&
        m.sold+1LL*m.refined<=m.raised && m.returns>=95LL*m.sold && m.returns<=135LL*m.sold &&
        m.returns<=c.bank.sales && m.lost>=0 && (claims+(m.uid>=0))*fee<=c.bank.outlay;
}
inline world::Meeting meeting(const world::Clock& c){
    auto m=c.contact();
    m.site=SURFACE;m.location=c.mine.uid&255;
    m.seed=geography::mix(c.ground.map.seed^0x73686166u);
    m.mask=(1u<<hostiles)-1;
    return m;
}

// A shortest walk through the actual, connected quarry. Geometry, including
// the pads, comes from the seed. No tactical cell numbers go into the save.
struct Flood {
    int list[field::capacity],size=0,depth[field::capacity]{},prev[field::capacity];
    Flood(const field::Board& b,int start,bool avoid=false){
        list[size++]=start;
        depth[start]=1;
        prev[start]=-1;
        for(int h=0;h<size;++h){
            const int p=list[h];
            for(int j=0;j<b.edges();++j){
                const int q=b.adjacent(p,j);
                if(q<0 || depth[q] || b.tiles[q].cover!=OPEN || !b.inContact(p,q))continue;
                if(avoid && b.tiles[q].occupant>=field::crew && b.tiles[q].visible)continue;
                depth[q]=depth[p]+1;
                prev[q]=p;
                list[size++]=q;
            }
        }
    }
};
struct Run {
    int drill=-1,tunnel[3]{-1,-1,-1};
    unsigned started=0,sequence=0,birth[hostiles]{},deployed=0;
    static constexpr int words=4+hostiles;
    template<class Visit> void fields(Visit v){
        unsigned flag=active();v(flag);drill=flag>1 ? -2 : int(flag)-1;
        v(started);v(sequence);v(deployed);
        for(auto& round:birth)v(round);
    }
    bool active() const {return drill>=0;}
    bool pad(const field::Board& b,int p) const {
        if(!b.validCell(p) || b.tiles[p].cover!=OPEN)return false;
        for(int i=0;i<field::crew;++i)if(p==b.entry[i])return true;
        return b.distance(b.entry[0],p)<=2;
    }
    bool layout(const field::Board& b){
        const Flood trail(b,b.entry[0]);
        int best=100000;
        for(int i=1;i<trail.size;++i){
            int q=trail.list[i];
            if(b.perimeter(q) || pad(b,q))continue;
            int cost=15*field::absInt(trail.depth[q]-6)+b.distance(q,b.entry[field::crew]);
            if(cost<best){best=cost;drill=q;}
        }
        if(best==100000)return false;
        const Flood shaft(b,drill);
        for(int n=0;n<3;++n){
            best=100000;
            for(int i=1;i<shaft.size;++i){
                int q=shaft.list[i];
                if(pad(b,q))continue;
                int gap=b.distance(q,b.entry[0]);
                for(int j=0;j<n;++j)if(b.distance(q,tunnel[j])<gap)gap=b.distance(q,tunnel[j]);
                if(gap<2)continue;
                const int cost=field::absInt(shaft.depth[q]-(6+n))*6-3*(gap<7 ? gap : 7);
                if(cost<best){best=cost;tunnel[n]=q;}
            }
            if(tunnel[n]<0)return false;
        }
        return true;
    }
    int missing(const field::Board& b) const {
        int n=0;
        for(int i=0;i<field::crew;++i)if(b.positions[i]>=0 && !pad(b,b.positions[i]))++n;
        return n;
    }
    int wave(unsigned round) const {return started && round>=started ? int(round-started+1) : 0;}
    // The active board has twelve hostile berths, the tunnels do not.
    // Reinforcements keep gathering even when every berth is occupied.
    static long long summoned(int wave){return 1LL*wave*(wave+1LL)/2;}
    long long waiting(unsigned round) const {return summoned(wave(round))-deployed;}
    int cargo(unsigned round) const {return Claim::output(wave(round));}
    int action(const field::Board& b,const turns::Schedule& s) const {
        const int id=s.active();
        if(id<0 || id>=field::crew || b.spirit[id]==FLEEING || s.people[id].stunned)return MINE_NONE;
        if(!started && b.positions[id]==drill)return MINE_START;
        return cargo(s.round) && !missing(b) ? MINE_GO : MINE_NONE;
    }
    int destination(const field::Board& b,int actor,int* steps=nullptr) const {
        if(actor<0 || actor>=field::crew || b.positions[actor]<0)return -1;
        const int from=b.positions[actor];
        if(started && pad(b,from))return -1;
        const Flood walk(b,from,true);
        for(int i=1;i<walk.size;++i){
            const int p=walk.list[i];
            if(started ? !pad(b,p) : p!=drill)continue;
            if(b.tiles[p].occupant>=0 && b.tiles[p].occupant<field::crew)continue;
            if(steps)for(int q=p;q!=from;q=walk.prev[q])steps[q]=walk.depth[q]-1;
            return p;
        }
        return -1;
    }
    unsigned mask() const {
        unsigned bits=0;
        for(int i=0;i<hostiles;++i)if(birth[i])bits|=1u<<i;
        return bits;
    }
    static fauna::Member species(int slot){
        if(slot<3)return {SPARKPAW,slot ? WILD_COMMON : WILD_YOUNG};
        if(slot==3 || slot==6)return {NEEDLEBLOOM,slot==3 ? WILD_COMMON : WILD_ELDER};
        if(slot==4 || slot==8)return {SHELLBACK,slot==4 ? WILD_COMMON : WILD_ELDER};
        if(slot==5 || slot==9)return {SPARKPAW,WILD_ELDER};
        return {SUNCROWN,slot==7 ? WILD_COMMON : WILD_ELDER};
    }
    void animal(field::Board& b,turns::Schedule& s,int slot) const {
        const int id=field::crew+slot;
        auto& p=s.people[id];
        auto beast=species(slot);
        const auto t=beast.profile();
        p={};p.arrival=birth[slot];
        p.gearOwner=id;
        p.gear.eliminatedBy=-1;
        p.gear.wildlife(beast.kind,beast.form);
        p.initialCharges=p.gear.totalCharges();
        p.maxHP=p.startingHP=t.stats.health;
        p.startingBody=t.body;p.startingHead=t.head;
        p.initial={t.speed,0,t.stamina};
        p.vitals={p.maxHP,t.body,t.head};
        p.ap=p.maxAP();p.score=p.nextPriority();
        b.profiles[id]=t.stats;b.profiles[id].moraleValue=t.xp;
        b.spirit[id]=STEADY;b.injuries[id]={};
        p.control(b,id);
    }
    void advance(field::Board& b,turns::Schedule& s,growth::Ledger& awards){
        const int w=wave(s.round);
        if(!w || s.ended())return;
        for(int i=0;i<hostiles && waiting(s.round)>0;++i){
            // Fill unused berths first. Once full, pressure resumes at
            // every vacancy, favouring the largest surviving brood.
            int slot=-1;
            for(int k=0;k<hostiles;++k)if(!birth[k]){slot=k;break;}
            if(slot<0)for(int k=hostiles-1;k>=0;--k)
                if(b.positions[field::crew+k]<0){slot=k;break;}
            if(slot<0)break;
            const Flood entry(b,tunnel[(w-1+i)%3]);
            int cell=-1;
            for(int j=0;j<entry.size;++j){
                const int q=entry.list[j];
                if(q!=drill && !pad(b,q) && b.vacant(q)){cell=q;break;}
            }
            if(cell<0)break;
            const int id=field::crew+slot;
            birth[slot]=s.round;
            ++deployed;
            awards.eligible[slot]=0;
            b.positions[id]=cell;b.tiles[cell].occupant=id;
            animal(b,s,slot);
            const int at=s.firstPass>s.cursor ? s.firstPass : s.cursor+1;
            for(int j=s.length;j>at;--j)s.line[j]=s.line[j-1];
            s.line[at]=id;++s.firstPass;++s.length;
        }
        b.refreshVisibility();
    }
    bool valid(const field::Board& b,const turns::Schedule& s,unsigned last,bool retreat,bool flew) const {
        if(!started)return !sequence && !mask() && !flew && !deployed;
        if(!sequence || sequence>last || started>s.round || s.round>last+1u || !birth[0])return false;
        if(deployed<unsigned(__builtin_popcount(mask())) || deployed>summoned(wave(s.round)) ||
           (deployed<=hostiles && birth[0]!=started) || deployed>12LL*(last+1LL))return false;
        if(flew && (retreat || !cargo(s.round) || missing(b)))return false;
        int earliest=0;
        for(int k=0;k<hostiles;++k){
            if(k>=(earliest+1)*(earliest+2)/2)++earliest;
            if(birth[k] && (birth[k]>s.round || birth[k]<started+earliest))return false;
            if(!birth[k] && b.positions[field::crew+k]>=0)return false;
        }
        return !(mask()&(mask()+1));
    }
};
}

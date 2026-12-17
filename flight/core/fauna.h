#pragma once
#include "ground.h"
#include "growth.h"

// All ecology and rewards are prototype data. The event, injury, morale,
// charge, damage and XP sharing rules are shared with normal encounters.
namespace fauna {
using globe::Vec;
constexpr int count=8, territoryLimit=count+4;
constexpr double bump=1.35;
static_assert(int(FLEET_UID)==int(UID));
struct Traits {
    field::Profile stats;
    int speed, stamina, body, head, xp;
    double alert, chase, roam;
};
constexpr Traits traits(int kind){
    switch(kind){
        case SPARKPAW:    return {{38,44,55,0,8,7},99,74,12,10,55,pace::historical ? 7.5 : 9.5,pace::historical ? 5.5 : 7.6,2.1};
        case SHELLBACK:   return {{66,72,61,0,2,0},55,57,85,69,95,pace::historical ? 4.2 : 6.5,pace::historical ? 2.6 : 4.5,.9};
        case NEEDLEBLOOM: return {{42,52,40,59,3,6},69,55,18,24,80,pace::historical ? 5.7 : 7.8,pace::historical ? 3.8 : 6.5,1.35};
        case SUNCROWN:    return {{58,68,57,68,8,7},75,70,44,55,175,8.5,5.6,1.8};
        default:          return {};
    }
}
// The home fixes this profile once. Retreats remove slots without
// promoting a youngster or transferring a crest to a surviving neighbour.
struct Member {
    int kind,form;
    Traits profile() const {
        auto t=traits(kind);
        if(form==WILD_YOUNG){
            t.stats.health=t.stats.health*2/3;
            t.stats.will-=10;
            t.stats.closeSkill-=9;
            if(t.stats.rangedSkill)t.stats.rangedSkill-=11;
            t.body/=2;t.head/=2;
            t.stamina-=9;t.speed+=6;t.xp=t.xp*3/5;
        }else if(form==WILD_ELDER){
            t.stats.health=t.stats.health*4/3;
            t.stats.will+=11;
            t.stats.closeSkill+=7;
            if(t.stats.rangedSkill)t.stats.rangedSkill+=6;
            t.body+=18;t.head+=12;
            t.stamina+=15;t.speed-=7;t.xp=t.xp*3/2;
        }else if(form==WILD_SPECIAL){
            t.stats.will+=6;t.speed+=4;
            t.xp=t.xp*5/4;
        }
        return t;
    }
};
inline int samples(const turns::Schedule& queue,int outcome,int reserved){
    if(outcome!=VICTORY)return 0;
    int amount=0;
    for(const auto& p:queue.people)
        if(p.gear.species && !p.vitals.hp && reserved+amount<100)++amount;
    return amount;
}

// Sample territories near towns and in the wilds. The spatial stream is
// independent of the original species roll and of combat rolls.
struct Habitat {
    Vec path[3]{};
    int kind[field::slots-field::crew]{};
    Member family[field::slots-field::crew]{};
    unsigned members,original;
    double radius;
    bool near(Vec p,Vec q,double d) const {
        const double half=d/(radius*2);
        // Chord length gives the exact same threshold as arc distance.
        const double chord=2*globe::turn(half).s;
        return dot(p-q,p-q)<=chord*chord;
    }
};
// Independent local draw: don't perturb den placement, the legacy first
// rank, the size roll or the encounter seed. Siblings deploy near each
// other. The scale of a colony increases with distance from the capital.
inline void families(Habitat& h,const ground::Map& map,int id,const int* kinds){
    // A lone adult, then a pair with a young follower, then two young.
    // Keep mixed encounters intact. No elders or early signals.
    if(id==1 || id==2){
        if(h.kind[0]==h.kind[1]){
            h.family[0]={h.kind[0],id==2 ? WILD_YOUNG : WILD_COMMON};
            h.family[1]={h.kind[1],WILD_YOUNG};
        }
        return;
    }
    if(id<4)return;
    const int n=__builtin_popcount(h.members);
    geography::Stream r{map.seed^intercept::mix(0x631bcf02u+id)};
    const bool wet=globe::moisture(map.seed,map.kind,h.path[0])>.55;
    const bool high=map.height(h.path[0])>1.05;
    // Local outcrops favour shells, wet ground seed heads. Elsewhere the
    // resident pair for this climate supplies most of the families.
    const int den=high ? SHELLBACK : wet ? NEEDLEBLOOM : SPARKPAW;
    const int main=r.next()%3 ? kinds[r.next()%4==0] : den;
    const int other=main==kinds[0] ? kinds[1] : kinds[0];
    const auto family=[&](int first,int species){
        const int reverse=r.next()%2;
        h.family[first]={species,WILD_YOUNG};
        h.family[first+1]={species,reverse ? WILD_ELDER : WILD_SPECIAL};
        h.family[first+2]={species,reverse ? WILD_SPECIAL : WILD_ELDER};
        h.family[first+3]={species,WILD_YOUNG};
    };
    if(id>=count){
        // Two small foraging groups by outlying towns. Farther afield a
        // caller can be accompanied by young alone or a mature guardian.
        h.family[0]={main,id==count ? WILD_YOUNG : id==count+1 ? WILD_COMMON : WILD_SPECIAL};
        for(int i=1;i<n;++i)h.family[i]={main,WILD_YOUNG};
        if(n>=4)h.family[2]={main,WILD_ELDER};
        if(id==count+3){
            h.family[3]={other,WILD_COMMON};
            if(n>=5)h.family[4]={other,WILD_YOUNG};
        }
        return;
    }
    if(id==4){
        h.family[0]={main,r.next()%2 ? WILD_COMMON : WILD_SPECIAL};
        for(int i=1;i<n;++i)h.family[i]={main,WILD_YOUNG};
    }else{
        family(0,main);
        // Meet a lone, ordinary Sun before the numerous outer colonies.
        if(id==5)h.family[4]={SUNCROWN,WILD_COMMON};
        if(id==6){
            const int second=high || r.next()%2 ? SUNCROWN : other;
            h.family[4]={second,WILD_YOUNG};
            h.family[5]={second,r.next()%2 ? WILD_COMMON : WILD_SPECIAL};
            h.family[6]={other,WILD_COMMON};
            if(n==8)h.family[7]={second,WILD_YOUNG};
        }
        if(id==7){
            // Some colonies shelter a second local brood and a solitary
            // Sun. A full outer nest has two different kinds of signals.
            const bool solar=n==12 || (n==11 && (high || r.next()%2));
            family(4,solar ? SUNCROWN : other);
            h.family[8]={SUNCROWN,WILD_COMMON};
            h.family[9]={solar ? other : main,solar ? WILD_ELDER : WILD_YOUNG};
            for(int i=10;i<n;++i)h.family[i]={other,r.next()%3 ? WILD_YOUNG : WILD_COMMON};
        }
    }
}
inline Habitat habitat(const ground::Map& map,int id,const Habitat* prior){
    Habitat h{};
    h.radius=map.radius;
    geography::Stream sites{map.seed^intercept::mix(id+0x9fe0afd2u)};
    double best=-1e9;
    auto anchor=map.towns[id<3 ? 0 : 1+int(sites.next()%(map.size-1))].pos;
    const bool outer=id>=count,foragers=outer && id<count+2;
    if(foragers){
        double gap=-1;
        for(int i=1;i<map.size;++i){
            const auto town=map.towns[i].pos;
            double nearest=2;
            for(int j=0;j<id;++j)
                nearest=geography::minimum(nearest,norm(town-prior[j].path[0]));
            if(nearest>gap){gap=nearest;anchor=town;}
        }
    }
    for(int k=0;k<52 || (k<(outer ? 1024 : 240) && best<0);++k){
        if(foragers && k==46 && best>=0)break;
        Vec p=ground::sample(sites);
        if(k<46 && foragers)
            p=offset(anchor,tangent(anchor,p),map.radius,sites.range(20,33));
        else if(k<46 && id<6){
            const auto ray=tangent(anchor,p);
            const double distance=id<3 ? sites.range(18.8,27) : sites.range(21,46);
            p=offset(anchor,ray,map.radius,distance);
        }
        double clearance=200;
        for(int j=0;j<map.size;++j)
            clearance=geography::minimum(clearance,norm(p-map.towns[j].pos)*map.radius);
        double gap=200;
        for(int j=0;j<id;++j)
            gap=geography::minimum(gap,norm(p-prior[j].path[0])*map.radius*.96);
        clearance=geography::minimum(clearance,gap);
        if(clearance<18)continue;
        const double elevation=map.height(p);
        if(outer && elevation<.16)continue;
        const double score=2+sites.range(0,.63)-__builtin_fabs(elevation-.83)*.22
            -(elevation<.16 ? 6.4 : 0)+(id>=6 ? clearance*.017 : 0)
            +(outer ? gap*.035 : 0);
        if(score>best){best=score;h.path[0]=p;}
    }
    const auto den=h.path[0],radial=tangent(den,ground::sample(sites));
    // Patrol dry land. Try a turn along the coast, then smaller loops on
    // narrow spits. The triangular path uses the same arcs as pursuit.
    auto dry=[&](Vec a,Vec b){
        for(int i=1;i<=12;++i)
            if(map.height(normalized(a*(12-i)+b*i))<.035)return false;
        return true;
    };
    double span=1;
    for(int attempt=0;attempt<48;++attempt){
        if(attempt && !(attempt%8))span*=.59;
        const auto axis=attempt ? tangent(den,ground::sample(sites)) : radial;
        h.path[1]=offset(den,axis,map.radius,2.8*span,-2.5*span);
        h.path[2]=offset(den,axis,map.radius,-2.2*span,-1.7*span);
        if(dry(den,h.path[1]) && dry(h.path[1],h.path[2]) && dry(h.path[2],den))break;
    }
    geography::Stream rng{map.seed^intercept::mix(0x41537461u+id)};
    rng.next();
    if(id>=3)rng.next();
    // Each biome has a common and a companion species. The first three
    // packs include one of each so learning a new planet is always viable.
    constexpr int affinity[6][3]={
        {SPARKPAW,NEEDLEBLOOM,SHELLBACK}, {SHELLBACK,SPARKPAW,NEEDLEBLOOM},
        {NEEDLEBLOOM,SHELLBACK,SPARKPAW}, {SPARKPAW,SHELLBACK,NEEDLEBLOOM},
        {SHELLBACK,NEEDLEBLOOM,SPARKPAW}, {NEEDLEBLOOM,SPARKPAW,SHELLBACK}
    };
    const auto& kinds=affinity[map.kind];
    int n=outer ? 1+id-count+int(rng.next()%(id==count+3 ? 3 : 2)) :
          id<3 ? 1+(id>0) : id<6 ? 2+int(rng.next()%2) : 4+int(rng.next()%3);
    h.members=(1u<<n)-1;
    h.kind[0]=kinds[id<3 ? id : (rng.next()%4==0)];
    for(int i=1;i<n;++i)h.kind[i]=(i==1 && id>=3) ? kinds[h.kind[0]==kinds[0]] :
        rng.next()%4==0 ? kinds[1] : h.kind[0];
    // Deep territories keep their original first rank. An existing band
    // stays the exact size it was on the first visit, even after a reload.
    h.original=h.members;
    if(!pace::historical && id>=5 && !outer){
        const int size=id==5 ? 5 : id==6 ? 7+int(rng.next()%2) : 10+int(rng.next()%3);
        for(int i=n;i<size;++i)h.kind[i]=(i-n)%4==0 ? SUNCROWN : kinds[(i-n-1)%3];
        h.members=(1u<<size)-1;
    }
    if(!pace::historical)families(h,map,id,kinds);
    return h;
}

// Positions and one breadcrumb are quantized on every simulation step,
// never just on save. The same compact state survives a detour via orbit.
struct Track {
    int x=0,y=0,z=0;
    static constexpr int scale=100000000;
    static int fixed(double n){return int(n*scale+(n<0 ? -.5 : .5));}
    void place(Vec p){x=fixed(p.x);y=fixed(p.y);z=fixed(p.z);}
    Vec raw() const {return {x/double(scale),y/double(scale),z/double(scale)};}
    Vec point() const {return normalized(raw());}
    bool within() const {return __builtin_fabs(norm(raw())-1)<1e-8;}
    bool empty() const {return !x && !y && !z;}
};
struct Band {
    Track pos{},foot{};
    unsigned mask=0;
    int leg=0,state=PATROLLING,result=ONGOING;
    bool regional=false;
    static constexpr int words=7;
    template<class V> void fields(V v){
        v(pos.x);v(pos.y);v(pos.z);v(foot.x);v(foot.y);v(foot.z);
        // The low twelve bits retain the original mask, leg, state and
        // result layout. Bits 12..17 carry the second rank. Bit 18 is
        // assigned only at first landing. Older bands stay unchanged.
        unsigned flags=(mask&63)|((mask&~63u)<<6)|(unsigned(leg)<<6)|(unsigned(state)<<8)|(unsigned(result)<<10)|(unsigned(regional)<<18);
        v(flags);
        regional=flags&(1u<<18);flags&=~(1u<<18);
        mask=(flags&63)|((flags>>6)&~63u);leg=(flags>>6)&3;state=(flags>>8)&3;result=int((flags>>10)&3);
    }
    bool empty() const {
        return pos.empty() && foot.empty() && !mask && !leg && !state && !result && !regional;
    }
    Member member(const Habitat& h,int slot) const {
        if(!(mask&(1u<<slot)))return {};
        if(regional && h.family[slot].kind)return h.family[slot];
        return {h.kind[slot],WILD_COMMON};
    }
    int leader(const Habitat& h) const {return mask ? member(h,__builtin_ctz(mask)).kind : NO_SPECIES;}
    bool valid(const Habitat& h,bool local) const {
        if(regional && (!h.family[0].kind || (!result && mask!=h.members)))return false;
        if(!pos.within() || !foot.within() || result>RETREATED || leg>2 ||
           (mask&~h.members) || (!result && mask!=h.members && mask!=h.original) ||
           (state==DISBANDED)!=(!mask) || (result==VICTORY && mask) ||
           (state==HUNTING && !local))return false;
        return h.near(pos.point(),foot.point(),2) && h.near(h.path[0],pos.point(),14);
    }
    void start(const Habitat& h){
        regional=!pace::historical && h.family[0].kind;
        mask=h.members;
        foot.place(h.path[0]);
        const double step=geography::minimum(1.2,distance(h.path[0],h.path[1],h.radius)*.5);
        pos.place(offset(h.path[0],tangent(h.path[0],h.path[1]),h.radius,step));
        leg=1;
    }
    Vec heading(const Habitat& h,bool trail) const {
        const auto p=pos.point(),f=foot.point();
        if(p==f)return tangent(p,h.path[leg]);
        return trail ? tangent(f,p) : tangent(p,f)*(-1);
    }
    bool tick(const Habitat& h, Vec player, bool safe){
        if(!mask)return false;
        const auto info=traits(leader(h));
        const auto from=pos.point(),base=h.path[0];
        // An encounter can be declined even at the den itself. Wait until
        // the player clears the area before rearming the territorial check.
        const bool returning=state==GOING_HOME;
        if(returning && h.near(from,base,.01) && !h.near(from,player,info.alert+1))state=PATROLLING;
        if(!returning){
            const bool follow=!safe && h.near(from,player,info.alert*(state==HUNTING ? 1.4 : 1.)) &&
                              h.near(base,player,13);
            state=follow ? HUNTING : PATROLLING;
        }
        const auto dest=state==HUNTING ? player : state==GOING_HOME ? base : h.path[leg];
        const double step=(state==HUNTING ? info.chase : info.roam)/(60*pace::surface);
        const bool reached=h.near(from,dest,step);
        if(!h.near(foot.point(),from,1.65))foot=pos;
        pos.place(reached ? dest : offset(from,tangent(from,dest),h.radius,step));
        if(reached && state==PATROLLING)leg=(leg+1)%3;
        return state==HUNTING && h.near(player,pos.point(),bump);
    }
};

inline const Habitat* territories(const ground::Map& map,int size=count){
    struct Cache {
        unsigned seed=0;
        int kind=-1,ready=0;
        Habitat paths[territoryLimit]{};
    };
    static Cache cache[ground::planets]{};
    auto& entry=cache[map.serial()];
    if(entry.seed!=map.seed || entry.kind!=map.kind){
        entry.seed=map.seed;
        entry.kind=map.kind;
        entry.ready=0;
    }
    while(entry.ready<size){
        const int i=entry.ready++;
        entry.paths[i]=habitat(map,i,entry.paths);
    }
    return entry.paths;
}

struct Packs {
    Band local[ground::planets][territoryLimit]{};
    bool expanded=false;
    ground::Map area{};
    Habitat homes[territoryLimit]{};
    int contact=-1,tracking=-1;
    unsigned stamp=0;
    static constexpr int words=3+ground::planets*count*Band::words;
    template<class V> void fields(V v){
        v(contact);v(tracking);v(stamp);
        for(auto& bands:local)for(int i=0;i<count;++i)bands[i].fields(v);
    }
    static constexpr int extraWords=ground::planets*(territoryLimit-count)*Band::words;
    template<class V> void outposts(V v){
        for(auto& bands:local)for(int i=count;i<territoryLimit;++i)bands[i].fields(v);
    }
    int population() const {return expanded ? territoryLimit : count;}
    int groups() const {return area.planet>=0 ? population() : 0;}
    bool index(int id) const {return id>=0 && id<groups();}
    int pending() const {return contact;}
    const Band& band(int id) const {return local[area.serial()][id];}
    unsigned mask() const {return index(contact) ? band(contact).mask : 0;}
    int site() const {return index(contact) ? SURFACE : -1;}
    int location() const {return index(contact) ? area.planet : -1;}
    unsigned seed() const {
        return index(contact) ? intercept::mix(area.seed^intercept::mix(stamp)^intercept::mix(contact+1)) : 0;
    }
    int species(int slot) const {
        return unsigned(slot)<field::slots-field::crew && (mask()&(1u<<slot)) ? band(contact).member(homes[contact],slot).kind : NO_SPECIES;
    }
    void deploy(field::Board& b,turns::Schedule& queue) const {
        if(!index(contact))return;
        for(int i=field::crew;i<b.extent;++i){
            const auto animal=band(contact).member(homes[contact],i-field::crew);
            if(!animal.kind)continue;
            const auto stats=animal.profile();
            auto& p=queue.people[i];
            b.profiles[i]=stats.stats;
            b.profiles[i].moraleValue=stats.xp;
            p.maxHP=p.startingHP=stats.stats.health;
            p.initial={stats.speed,0,stats.stamina};
            p.vitals={p.maxHP,stats.body,stats.head};
            p.startingBody=stats.body;p.startingHead=stats.head;
            p.gear.wildlife(animal.kind,animal.form);
            p.startingDurability=0;
            p.initialCharges=p.gear.totalCharges();
        }
        queue.round=0;
        queue.beginRound();
        queue.activate();
    }
    void bind(const ground::Map& map){
        area=map;
        if(area.planet<0)return;
        const auto* paths=territories(map,population());
        for(int i=0;i<population();++i)homes[i]=paths[i];
    }
    void enter(const ground::Map& map){
        bind(map);
        auto& bands=local[map.serial()];
        if(bands[0].empty())for(int i=0;i<population();++i)bands[i].start(homes[i]);
    }
    void cancel(){tracking=-1;}
    void leave(){
        cancel();
        if(area.planet>=0)for(auto& b:local[area.serial()])if(b.state==HUNTING)b.state=PATROLLING;
        area={};
    }
    bool pursue(int id,ground::Flight& ship){
        if(!index(id) || contact>=0 || tracking==id || !band(id).mask)return false;
        if(band(id).state==GOING_HOME)local[area.serial()][id].state=PATROLLING;
        tracking=id;
        ship.course(band(id).pos.point());
        return true;
    }
    bool safeZone(Vec p) const {
        for(int i=0;i<area.size;++i)
            if(homes[0].near(p,area.towns[i].pos,area.towns[i].radius+1.6))return true;
        return false;
    }
    bool tick(ground::Flight& ship,unsigned ticks){
        if(contact>=0)return true;
        const Vec player=ship.pos;
        const bool safe=safeZone(player);
        double nearest=bump;
        bool warning=false;
        for(int i=0;i<groups();++i){
            auto& b=local[area.serial()][i];
            const bool hunting=b.state==HUNTING;
            if(b.tick(homes[i],player,safe)){
                const double range=distance(b.pos.point(),player,area.radius);
                if(range<=nearest){nearest=range;contact=i;}
            }
            if(!hunting && b.state==HUNTING && tracking<0)warning=true;
        }
        if(contact>=0){
            // Only a pursuit order ends at contact. A normal trip can
            // resume along the same route after AVOID or RETURN_CREW.
            if(tracking>=0)ship.course(player);
            cancel();
            stamp=ticks;
            return true;
        }
        if(tracking>=0)ship.course(band(tracking).pos.point());
        return warning && !pace::historical;
    }
    void disengage(){
        for(auto& b:local[area.serial()])if(b.state==HUNTING)b.state=GOING_HOME;
        stamp=0;
        contact=-1;
    }
    bool avoid(){
        if(!index(contact))return false;
        disengage();
        return true;
    }
    bool finish(int result,unsigned alive){
        if(!index(contact) || result<VICTORY || result>RETREATED || (alive&~mask()))return false;
        auto& b=local[area.serial()][contact];
        b.result=result;
        b.mask=result==VICTORY ? 0 : alive;
        if(!b.mask)b.state=DISBANDED;
        disengage();
        return true;
    }
    double read(int id,int key) const {
        if(id==-1){
            if(key==FLEET_PENDING)return contact;
            if(key==FLEET_TRACK)return tracking;
            if(contact<0)return -1;
            switch(key){
                case FLEET_SEED:return seed();
                case FLEET_SITE:return site();
                case FLEET_LOCATION:return location();
                case FLEET_TICK:return stamp;
            }
        }
        if(!index(id))return -1;
        const auto& b=band(id);
        const auto& h=homes[id];
        switch(key){
            case UID:return (area.system<<16)|(FLEET<<8)|(id<count ? 32+area.planet*count+id :
                            96+area.planet*(territoryLimit-count)+id-count);
            case FLEET_VISIBLE:case FLEET_BASE:return b.mask!=0;
            case FLEET_RESULT:return b.result;
            case FLEET_CONTRACT:return -1;
        }
        if(!b.mask)return -1;
        if((key>=FLEET_KIND0 && key<=FLEET_KIND5) || (key>=FLEET_KIND6 && key<=FLEET_KIND11)){
            const int bit=key<=FLEET_KIND5 ? key-FLEET_KIND0 : 6+key-FLEET_KIND6;
            return b.member(h,bit).kind;
        }
        if(key>=FLEET_FORM0 && key<=FLEET_FORM11){
            const int bit=key-FLEET_FORM0;
            return b.mask&(1u<<bit) ? b.member(h,bit).form : -1;
        }
        switch(key){
            case FLEET_BASE_X:return h.path[0].x;
            case FLEET_BASE_Y:return h.path[0].y;
            case FLEET_BASE_Z:return h.path[0].z;
            case FLEET_X:return b.pos.point().x;
            case FLEET_Y:return b.pos.point().y;
            case FLEET_Z:return b.pos.point().z;
            case FLEET_DX:case FLEET_FOOT_DX:return b.heading(h,key==FLEET_FOOT_DX).x;
            case FLEET_DY:case FLEET_FOOT_DY:return b.heading(h,key==FLEET_FOOT_DY).y;
            case FLEET_DZ:case FLEET_FOOT_DZ:return b.heading(h,key==FLEET_FOOT_DZ).z;
            case FLEET_FOOT_X:return b.foot.point().x;
            case FLEET_FOOT_Y:return b.foot.point().y;
            case FLEET_FOOT_Z:return b.foot.point().z;
            case FLEET_STATE:return b.state;
            case FLEET_SIZE:return __builtin_popcount(b.mask);
            case FLEET_REWARD:{
                int total=0;
                for(int bit=0;bit<field::slots-field::crew;++bit)
                    if(b.mask&(1u<<bit))total+=b.member(h,bit).profile().xp;
                return total;
            }
            case FLEET_MASK:return b.mask;
            case FLEET_SPECIES:return b.leader(h);
            case FLEET_ALERT:return traits(b.leader(h)).alert;
        }
        return -1;
    }
    template<class Cluster>
    bool valid(const ground::Map& map,const ground::Flight& ship,unsigned ticks,bool paused,
               const Cluster& cluster,const unsigned* visits=nullptr) {
        bind(map);
        if((tracking!=-1 && !index(tracking)) || (contact!=-1 && !index(contact)))return false;
        for(int n=0;n<ground::planets;++n){
            const auto& bands=local[n];
            const bool active=groups() && n==area.serial();
            const int system=n/ground::perSystem;
            if(visits && bool(visits[n])==bands[0].empty())return false;
            if(bands[0].empty()){
                if(active)return false;
                for(const auto& b:bands)if(!b.empty())return false;
                continue;
            }
            if(!(cluster.visited&(1u<<system)))return false;
            const auto& planet=ground::generate(cluster.atlas[system].map,ground::bodies[n%ground::perSystem]);
            const auto* paths=territories(planet,population());
            for(int i=0;i<population();++i)
                if((i>=count && !bands[i].regional) || !bands[i].valid(paths[i],active))return false;
        }
        if(tracking>=0){
            const auto& b=band(tracking);
            if(!b.mask || b.state==GOING_HOME || ship.target!=-1 ||
               ship.goal!=b.pos.point())return false;
        }
        if(contact<0)return stamp==0;
        const Vec player=ship.pos;
        return ticks && stamp==ticks && paused && tracking<0 &&
               !safeZone(player) && band(contact).state==HUNTING &&
               homes[contact].near(player,band(contact).pos.point(),bump);
    }
};
} // namespace fauna

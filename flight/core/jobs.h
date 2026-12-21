#pragma once
#include "jobs_api.h"
#include "stories.h"
#include "roster.h"
#include "ground.h"
#include "reputation31.h"

namespace world { struct Clock; }
namespace orbit { struct Flight; }

namespace jobs {
int routeRisk(const world::Clock&,int uid);
int padRisk(const world::Clock&);
// K3 and K4. Wasm is freestanding, so fractional exponents use binary
// expansion with correctly rounded square roots on both targets.
inline double power(double value,int hundredths){
    if(value<=0)return 0;
    double product=1;
    while(hundredths>=100){product*=value;hundredths-=100;}
    for(int i=0;i<54 && hundredths;i++){
        value=__builtin_sqrt(value);
        hundredths*=2;
        if(hundredths>=100){product*=value;hundredths-=100;}
    }
    return product;
}
constexpr double clamp(double x,double low,double high){
    return x<low ? low : x>high ? high : x;
}
inline double scale(int strength){return clamp(.94*power(strength*.01,89),.75,5);}
inline double famePay(int renown){return clamp(power(renown*.003,39),1.35,2.7);}
inline int strength(const roster::Company& crew){
    if(crew.count<3)return 10*crew.count;
    int strongest[field::crew]{},total=0;
    for(int i=0;i<crew.count;i++){
        int score=10+2*(crew.members[i].level-1);
        for(int& rank:strongest)if(rank<score){
            int displaced=rank; rank=score; score=displaced;
        }
    }
    for(int rank:strongest)total+=rank;
    return total;
}
constexpr double battleDifficulty[]={.85,1,1.15};
constexpr double economicDifficulty[]={1,1,.9};
constexpr double budget(int base,double danger,double factor,int difficulty){
    return base*danger*factor*battleDifficulty[difficulty];
}
constexpr int towns=ground::ports;
constexpr int kinds=3, history=12, allTowns=towns+ground::extraTowns;
constexpr int indexOf(int system,int port){return system*chart::portCount+port;}
constexpr int systemOf(int uid){return uid>>16;}
constexpr int localOf(int uid){return uid&255;}
constexpr int portAt(int uid){return ground::index(uid);}
// Keep the three original daily slots and both planetary strides stable.
constexpr int downloadOffset=1500000000,shuttleOffset=1700000000;
constexpr int shiftOffset=1850000000,salvageOffset=2000000000,urbanOffset=2070000000;
// Ordinary orbital commissions use <129M IDs over a full 32-bit clock.
// Reserve one additional daily slot per orbital port, below localOffset.
constexpr int raidOffset=200000000;
constexpr bool baseOrder(int id){return id>raidOffset && id<=250000000;}
constexpr bool sortie(int kind){return kind>=JOB_DOWNLOAD && kind<=JOB_RAID;}
constexpr int sortieOffset(int kind){
    if(kind==JOB_RAID)return raidOffset;
    return kind==JOB_URBAN ? urbanOffset : kind==JOB_SALVAGE ? salvageOffset : kind==JOB_SHIFT ? shiftOffset :
           kind==JOB_SHUTTLE ? shuttleOffset : downloadOffset;
}
constexpr int category(int id){
    if(baseOrder(id))return JOB_RAID;
    return id>urbanOffset ? JOB_URBAN : id>salvageOffset ? JOB_SALVAGE : id>shiftOffset ? JOB_SHIFT :
           id>shuttleOffset ? JOB_SHUTTLE : id>downloadOffset ? JOB_DOWNLOAD : (id-1)%kinds;
}
inline int hideout(const chart::Chart& map,int group){
    const auto base=map.routes[group].base;
    const int region=chart::regionAt(base.x,base.z,map);
    if(region>=0 && map.regions[region].medium==ASTEROIDS)return map.uid(SIGNAL,region);
    // The local port variant decides whether this base uses a warehouse
    // or a mobile hold. The offer is stable before the patrol sets out.
    for(int i:ground::bodies)
        if((!i && !group ? geography::capitalWarehouse(map) : !(map.variant[i]&1)) && intercept::distance(base,geography::position(map.ports[i]))<=chart::dockingRadius(map,i)+1.)
            return map.uid(TILE,i);
    return -1;
}
// Keep the old 126-settlement stride readable indefinitely. New contracts
// live in a disjoint range, so old signed amounts always use the v27 map.
constexpr int localOffset=300000000,sphereOffset=600000000;
static_assert(localOffset%kinds==0 && sphereOffset%kinds==0);
constexpr bool legacy(int id){return id>localOffset && id<=sphereOffset;}
constexpr int date(int id){
    if(baseOrder(id) || id>downloadOffset)return (id-1-sortieOffset(category(id)))/towns;
    if(id>sphereOffset)return (id-1-sphereOffset)/(ground::extraTowns*kinds);
    return legacy(id) ? (id-1-localOffset)/(ground::legacyTowns*kinds) : (id-1)/(towns*kinds);
}
constexpr int source(int id){
    if(baseOrder(id) || id>downloadOffset)return (id-1-sortieOffset(category(id)))%towns;
    if(id>sphereOffset)return towns+(id-1-sphereOffset)/kinds%ground::extraTowns;
    return legacy(id) ? towns+(id-1-localOffset)/kinds%ground::legacyTowns : (id-1)/kinds%towns;
}
constexpr int number(int day,int slot){
    return slot<towns*kinds ? day*towns*kinds+slot+1 :
        sphereOffset+day*ground::extraTowns*kinds+slot-towns*kinds+1;
}

// Each slot is unique within a world even if visited again after midnight.
// Negotiation history is a short base-3 sequence, replayed for the same
// terms without sampling the combat generator or touching the treasury.
struct Order {
    int id=-1,target=-1,score=0,fame=0,talks=0,returning=0;
    // Signed danger lives above the return flag in the same word. Zero
    // preserves earlier contracts, including their original price roll.
    // An unsigned offer (-1) is never written to a snapshot.
    int risk=0;
    // Store the size of the signed commission and the observed patrol,
    // independent of subsequent injuries, resignations, or the battle.
    // Urban v28 orders use the old district number here. For a terminal
    // or cargo job with an assigned venue, zero means outside the city,
    // 1..8 the district plus one. The assignment flag distinguishes orders
    // already signed for a non-urban map in earlier versions.
    // New wreck jobs record the two rival salvagers. Zero retains the
    // old machine positions and fixed sale prices on signed orders.
    int grade=0,raiders=0;
    // Keep signed pre-ceasefire prices, patrols and locations exactly as
    // recorded. Bit 9 follows the four-bit berth count (0..12).
    // Bit 11 requires a real approach. The site UID binds the same
    // district to the target, so clearing one bit cannot downgrade it.
    bool assessed=false,assigned=false,viaPad=false;
    static int pad(int client,int area){
        return (systemOf(client)<<16)|(URBAN_PAD<<8)|(area<<4)|localOf(client);
    }
    int district() const {return assigned ? raiders-1 : kind()==JOB_URBAN ? raiders : -1;}
    bool farDistrict() const {return outlying(district());}
    static bool outlying(int area){
        return area==1 || area==2 || area==3 || area==4 || area==6;
    }
    int urbanCount() const {return risk+(score>=60 ? 2 : score>=30 ? 1 : 0);}
    int specialist() const {
        const int area=district();
        if(area<0 || (kind()==JOB_SHUTTLE && risk<2) ||
           (kind()==JOB_URBAN && urbanCount()<2))return RAIDER_NONE;
        if(!assessed)return RAIDER_STEVEDORE;
        if(area==1 || area==5)return RAIDER_MINER;
        if(area==2 || area==6)return RAIDER_ELECTRICIAN;
        return RAIDER_STEVEDORE;
    }
    static constexpr int words=6;
    template<class V> void fields(V v){
        unsigned flags=unsigned(returning)|(unsigned(risk)<<1)|(unsigned(grade)<<3)|(unsigned(raiders)<<5)|(unsigned(assessed)<<9)|(unsigned(assigned)<<10)|(unsigned(viaPad)<<11);
        v(id);v(target);v(score);v(fame);v(talks);v(flags);
        returning=flags&1;risk=int(flags>>1)&3;grade=int(flags>>3)&3;raiders=int((flags&~3584u)>>5);
        assessed=bool(flags&512u);assigned=bool(flags&1024u);viaPad=bool(flags&2048u);
    }
    int kind() const {return category(id);}
    int client() const {
        return ground::identity(source(id));
    }
    int goal() const {return returning || viaPad ? client() : target;}
    int action(int dock,bool onGround=false) const {
        if(viaPad && (!returning || onGround))return JOB_NONE;
        if(id<0 || goal()!=dock)return JOB_NONE;
        if(sortie(kind()) && !returning)return JOB_LAND;
        return returning || kind()==JOB_DELIVERY ? JOB_CLAIM : JOB_COLLECT;
    }
};
constexpr unsigned salvageRounds=12;
struct SalvageTerms {
    int priority=-1;
    unsigned race=0;
    SalvageTerms(const world::Clock&,const Order&);
};
struct ShuttleTerms {
    int count,site,rounds;
    ShuttleTerms(const Order& o):count(o.risk),site(chart::station(localOf(o.client())) ? DECK : SURFACE),
        rounds(o.district()<0 ? 12 : o.farDistrict() ? 32 : 24){}
};
struct DownloadTerms {
    int site,risk,rounds,waves,interval,perWave,count,specialist=RAIDER_NONE,posted=0;
    DownloadTerms(int area,int level):site(area),risk(level),
        rounds(2+risk),waves(risk==3 ? 3 : 2),
        interval(site==DECK ? 1 : risk==2 ? 3 : 2),
        perWave(risk==1 ? 1 : 2),count(waves*perWave){}
    DownloadTerms(const Order& o):DownloadTerms(o.kind()==JOB_RAID || chart::station(localOf(o.client())) ? DECK : SURFACE,o.risk){
        specialist=o.specialist();
        if(o.kind()==JOB_RAID){posted=perWave;rounds=1+risk;}
    }
    int after(int berth) const {return berth<=posted ? 0 : interval*((berth-posted)/perWave);}
};
struct Entry {
    int event=0,id=0,day=0,money=0,fame=0,change=0;
    static constexpr int words=6;
    template<class V> void fields(V v){
        v(event);v(id);v(day);v(money);v(fame);v(change);
    }
};
struct Hunt { double path=-1; int ticks=-1; };
struct Board {
    reputation31::Ledger reputation{}; // nested v70, separate from port goodwill
    Stories stories{}; // optional trailer, outside the legacy layout
    int renown=0;
    int goodwill[allTowns]{}; // signed quarter points relative to neutral 50
    int offers[allTowns*kinds]{}; // -2 supplied, -1 closed today, else negotiation sequence
    int raids[towns]{},shuttles[towns]{},shifts[towns]{},salvages[towns]{},streets[towns]{},assaults[towns]{};
    int salvageTrust=0,salvageCargo=0,salvageManifest=0,salvageSpent=0;
    int rescued=0,master=-1; // unique completed order, permanent employee number or workshop
    int producer() const {return rescued && master<0 ? source(rescued) : -1;}
    bool workshop(int index) const {return index>=0 && producer()==index;}
    int posted(int kind,int index) const {
        if(kind==JOB_RAID)return assaults[index];
        return kind==JOB_URBAN ? streets[index] : kind==JOB_SALVAGE ? salvages[index] : kind==JOB_SHIFT ? shifts[index] :
               kind==JOB_SHUTTLE ? shuttles[index] : kind==JOB_DOWNLOAD ? raids[index] :
               offers[index*kinds+kind];
    }
    int& posting(int id){
        const int kind=category(id),index=source(id);
        if(kind==JOB_RAID)return assaults[index];
        if(kind==JOB_URBAN)return streets[index];
        if(kind==JOB_SALVAGE)return salvages[index];
        if(kind==JOB_SHIFT)return shifts[index];
        if(kind==JOB_SHUTTLE)return shuttles[index];
        return kind==JOB_DOWNLOAD ? raids[index] : offers[index*kinds+kind];
    }
    int lastDrop[towns]{}; // last orbital buyer + 1, zero for an open circuit
    Order active{};
    int count=0;
    Entry log[history]{};
    static constexpr int words=2+towns+towns*kinds+Order::words+history*Entry::words;
    template<class V> void fields(V v){
        v(renown);
        for(int i=0;i<towns;i++)v(goodwill[i]);
        for(int i=0;i<towns*kinds;i++){
            // Preserve the original daily slots in the low nibble. Extra
            // negotiations stay independent and write zero until used.
            if(i%kinds==JOB_HUNT || i%kinds==JOB_ARCHIVE){
                int& raid=(i%kinds==JOB_HUNT ? raids : shuttles)[i/kinds];
                int& special=(i%kinds==JOB_HUNT ? salvages : shifts)[i/kinds];
                // The fourth nibble holds a city dispatch or a base raid.
                int& street=(i%kinds==JOB_HUNT ? streets : assaults)[i/kinds];
                int word=4096*(street<0 ? 9 : street)+offers[i]+16*(raid<0 ? 9 : raid)+256*(special<0 ? 9 : special);
                v(word);
                int extra=int((unsigned(word)+1)/16);
                street=extra/256==9 ? -1 : extra/256;
                extra%=256;
                special=extra/16==9 ? -1 : extra/16;
                raid=extra%16==9 ? -1 : extra%16;
                offers[i]=int((unsigned(word)+1)%16)-1;
                continue;
            }
            // The signed daily state (-1..8) occupies one nibble. A zero
            // destination preserves every original orbital posting byte.
            int word=offers[i]+16*lastDrop[i/kinds];
            v(word);
            lastDrop[i/kinds]=int((unsigned(word)+1)/16);
            offers[i]=int((unsigned(word)+1)%16)-1;
        }
        active.fields(v);
        v(count);
        for(auto& row:log)row.fields(v);
    }
    static constexpr int groundWords=(1+kinds)*ground::extraTowns;
    template<class V> void groundFields(V v,int n=ground::extraTowns){
        for(int i=towns;i<towns+n;i++)v(goodwill[i]);
        for(int i=towns*kinds;i<(towns+n)*kinds;i++)v(offers[i]);
    }
    double standing(int index) const {
        return index<0 || index>=allTowns ? -1 : 50+goodwill[index]*.25;
    }
    double relation(int system,int port) const {
        if(unsigned(system)>=geography::stars || unsigned(port)>=chart::portCount)return -1;
        return standing(indexOf(system,port));
    }
    void init(world::Clock&,const roster::Company&){*this={};}
    bool valid(const world::Clock&,const orbit::Flight&) const;
    void advance(world::Clock&,const roster::Company&);
    void resolve(world::Clock&,const roster::Company&,int group,int outcome,bool localBattle=false);
    int command(world::Clock&,roster::Company&,int cmd,int a,int b,int c);
    int readReputation(const world::Clock&,const roster::Company&,const debrief::Cargo&,int id,int key) const;
    double read(const world::Clock&,const roster::Company&,int id,int key) const;
private:
    struct Forecast {
        int order=-1;
        unsigned revision,ticks;
        double signature;
        int pursuit,passage;
        Hunt trip;
    };
    mutable Forecast hunts[chart::routeLimit]{};
    Hunt interception(const world::Clock&,const Order&) const;
    Order offer(const world::Clock&,const roster::Company&,int kind) const;
    void record(const world::Clock&,int event,int id,int credits=0,int fame=0,int quarters=0);
    void release(world::Clock&);
};
}

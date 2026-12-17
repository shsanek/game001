#pragma once
#include "world.h"

// A plan is cut from a specific hull, then fitted out. Its local X runs
// from the boarding sleeve to the bow. Y measures frames off the keel.
// No rolls here advance the voyage clock, the crew or the combat stream.
namespace vessels27 {
using namespace field;
using estate19::cell;

inline DeckModel design(const world::Clock* clock,int location,int job){
    if(job==JOB_SALVAGE)return DECK_WRECK;
    if(job==JOB_SHUTTLE || job==JOB_DOWNLOAD)return DECK_STATION;
    if(!clock)return DeckModel(1+location%6);
    if(clock->hull.defending){
        constexpr DeckModel own[]={DECK_VESPER,DECK_SWIFT,DECK_ARGOS};
        return own[clock->hull.kind];
    }
    if(clock->irtContact())return intercept::irt::hull(clock->pending())==IRT_MANTLE ? DECK_MANTLE : DECK_NEEDLE;
    // The light patrols around ports fly couriers, industrial camps use
    // converted haulers and the veterans have gun decks. Losses, travel
    // time and later recruitment cannot change the model.
    const int group=clock->pending();
    return group<3 ? DECK_SWIFT : group==4 || group==5 || group==6 || group==10 ? DECK_ARGOS : DECK_VESPER;
}

struct Plan {
    Board& b;
    battlelands::Stream s;
    int keel,hand;
    int post=-1;
    // Mark only deliberately low internal screens. Never infer their
    // height from a camera cut or from holes in the outer hull.
    int screens[9],screenCount=0; // up to seven across the hold and two on the return
    void screen(int p){
        auto& t=b.tiles[p];
        t.part=LOT_WALL;
        t.zone=BAY_NONE;
        t.cover=HIGH_COVER;
        if(b.lowScreens)screens[screenCount++]=p;
    }
    void loadingScreen(int end,int y,int tail){
        for(int x=6;x<=end;++x)screen(id(x,y));
        for(int i=1;i<=absInt(tail);++i)screen(id(end,y+(tail>0?i:-i)));
    }
    struct Rack { int start,row,length,zone; DistrictPart part; };
    Rack racks[80];
    int count=0;
    int id(int x,int y)const{return cell(x,keel+hand*y);}
    int next(int n){return s.next(n);}
    void place(int x,int y,int z,DistrictPart part=LOT_HALL,int level=0){
        auto& t=b.tiles[id(x,y)];
        t.part=part;
        t.zone=z;
        t.level=level;
        t.cover=part<LOT_BENCH ? HIGH_COVER : part==LOT_BENCH ? LOW_COVER : OPEN;
    }
    void bay(int x,int y,int end,int last,int z,DistrictPart part=LOT_HALL,int level=0){
        for(int j=y;j<=last;++j)for(int i=x;i<=end;++i)place(i,j,z,part,level);
    }
    void jamb(int x,int y,int end,int last){bay(x,y,end,last,BAY_NONE,LOT_WALL);}
    void threshold(int x,int y,int z){place(x,y,z,LOT_GATE);}
    void bank(int x,int y,int n,DistrictPart part){
        // Queue the footprint while drafting the compartment. The room
        // boundaries and all doors have priority over its contents.
        racks[count++]={x,y,n,b.tiles[id(x,y)].zone,part};
    }
    void furnish(){
        for(int r=0;r<count;++r){
            const auto& item=racks[r];
            for(int j=0;j<item.length;++j){
                const int x=item.start+j,y=item.row;
                const auto& t=b.tiles[id(x,y)];
                if(t.part!=LOT_HALL || t.zone!=item.zone)continue;
                place(x,y,item.zone,item.part,t.level);
            }
        }
    }
    void lock(){
        bay(0,-1,2,1,BAY_LOCK,LOT_DOCK);
        bay(2,-4,5,4,BAY_LOCK,LOT_DOCK);
    }
    void berth(unsigned modules){
        // The extra bunks and infirmary occupy reserved wing sockets.
        // Each opens towards both the lock and the adjacent service room.
        for(int i=0;i<2;++i){
            if(!(modules&(1u<<i)))continue;
            const int z=i?BAY_MEDICAL:BAY_BUNKS,d=i?1:-1;
            for(int j=6;j<=9;++j)bay(2,d*j,8,d*j,z);
            threshold(4,5*d,z);
            threshold(8,5*d,z);
            bank(2,d*7,1,LOT_BENCH);
            bank(2,d*9,1,LOT_BENCH);
            bank(6,d*9,1,LOT_BENCH);
            bank(6,d*7,1,LOT_BENCH);
        }
    }
    void bridge(int start,int mid,int radius){
        // Two entrances, a tapered wheelhouse and the bow escape tube.
        for(int i=-radius;i<=radius;++i)
            bay(start,mid+i,35-absInt(i),mid+i,BAY_BRIDGE,LOT_HALL,1);
        threshold(start-1,mid-1,BAY_BRIDGE);
        threshold(start-1,mid+1,BAY_BRIDGE);
        bay(35,mid-1,38,mid,BAY_HATCH,LOT_LANE,1);
        bank(32,mid,2,LOT_BENCH);
        for(int d=-1;d<=1;d+=2)bank(start+1,mid+2*d,2,LOT_BENCH);
    }
    void cabins(int start,int end,int mid,int height){
        bay(start,mid-height,end,mid+height,BAY_CABINS);
        for(int i=start+1;i<end;i+=3)
            for(int d=-1;d<=1;d+=2)bank(i,mid+d*height,1,LOT_BENCH);
    }
    void courier(){
        // The mail boat tapers into two unequal service aisles around a
        // long exposed shaft. One side admits the sorting crew to a raised
        // bypass. Another boat in this series may have a second crossover.
        const int stern=11+next(3),end=21+next(3),wing=next(3),cab=28+next(2);
        bay(6,-4,stern,4,BAY_HANGAR);
        bay(6,-4,stern,-2,BAY_FREIGHT);
        bay(stern+1,-3,end,3,BAY_DRIVE);
        bay(stern+1,-3,end,-2,BAY_KEEL,LOT_LANE,1);
        for(int x=stern+1;x<end-1;++x){
            int outer=wing+5-(x-stern)/4;
            if(outer>4)bay(x,-outer,x,-5,BAY_FREIGHT,LOT_HALL,1);
        }
        threshold(stern+1,-4,BAY_FREIGHT);
        if(wing)threshold(stern+3,-4,BAY_FREIGHT);
        if(wing>1)threshold(end-2,-4,BAY_FREIGHT);
        bay(end,1,cab,3,BAY_KEEL,LOT_LANE);
        cabins(end+1,cab,-1,2);
        if(wing!=1){
            bay(stern,5,end-1,6,BAY_KEEL,LOT_LANE);
            threshold(stern+1,4,BAY_DRIVE);
            threshold(end-2,4,BAY_DRIVE);
        }
        // The sorting room is sealed off from launch exhaust by a
        // T bulkhead tied directly into the turbine enclosure.
        jamb(6,0,stern,0);
        jamb(stern,-2,stern,1);
        if(wing==1)threshold(stern,-1,BAY_DRIVE);
        bridge(cab+2,0,3);
        bank(6,-3,2,LOT_CRATE);
        bank(stern-2,-3,2,LOT_CRATE);
        bank(6,3,3,LOT_MACHINE);
        // Long-wheelbase couriers have a dispatch counter facing
        // the additional sorting aisle beside the pressure door.
        if(wing){
            bay(10,-6,stern,-5,BAY_FREIGHT);
            bank(10,-6,1,LOT_BENCH);
        }
        if(wing==2)threshold(stern-2,0,BAY_FREIGHT);
        bank(stern+2,0,end-stern-3,LOT_MACHINE);
        bank(stern+4,2,2,LOT_CRATE);
        bank(end-2,1,1,LOT_BENCH);
    }
    void corvette(){
        // The armoured keel is screened by the drive block. Long gun
        // galleries converge on the command post. Vary their approaches
        // independently, including whether each has a midships crossover.
        const int aft=11+next(3),vault=20+next(3),nose=27+next(3);
        bay(6,-4,aft,4,BAY_BATTERY);
        bay(6,2,aft,4,BAY_FREIGHT);
        bay(6,-1,aft,1,BAY_KEEL,LOT_LANE);
        bay(aft+1,-2,vault,2,BAY_DRIVE);
        bay(vault+1,-3,nose,3,BAY_KEEL);
        // Diagonal splinter shield covers the two gun crews. Its tail
        // points towards the entry. Only the raised traverse crosses it.
        int p=id(7,1);
        for(int i=0;i<4;++i){
            screen(p);
            p=b.adjacent(p,hand>0 ? 5:1);
        }
        // Tie the shield into the outer gun mount, and take its
        // starboard end back to the ammunition racks.
        jamb(9,-4,9,-3);
        jamb(7,2,7,2);
        for(int d=-1;d<=1;d+=2){
            const int tip=next(3)+7,tail=9+next(2),fore=nose-next(3);
            for(int y=4;y<=tip;++y)
                bay(tail+(y-4)/2,y*d,fore-(y-4),y*d,BAY_BATTERY,LOT_HALL,1);
            // Real cross-passages with a full-width opening aft.
            bay(aft-2,3*d,aft,3*d,BAY_BATTERY);
            threshold(vault+2,3*d,BAY_BATTERY);
            if(next(3))threshold(aft+5+next(2),3*d,BAY_BATTERY);
            for(int x=tail+4;x<fore-4;x+=4)bank(x,d*(tip-1),2,LOT_MACHINE);
            bank(aft+2,d*4,2,LOT_CRATE);
            bank(vault-1,d*4,2,LOT_BENCH);
        }
        cabins(vault+1,nose,-1,2);
        bridge(nose+2,0,3);
        bank(6,3,2,LOT_CRATE);
        bank(6,-3,2,LOT_MACHINE);
        if(next(2)){
            bay(9,-6,aft,-5,BAY_BATTERY,LOT_HALL,1);
            bank(9,-6,2,LOT_MACHINE);
        }
        bay(aft+1,-2,aft+3,-1,BAY_HANGAR);
        bank(aft+1,-2,3,LOT_MACHINE);
        bank(aft+2,0,vault-aft-3,LOT_MACHINE);
        bank(aft+3,1,2,LOT_MACHINE);
        bank(vault,0,1,LOT_BENCH);
    }
    void freighter(bool wreck,bool station,int job){
        // Opposed cargo spurs flank a wide rolling road. The after hold
        // opens sideways off the ramp. The deckhouse sits above one end
        // of the load line, alongside the cabins. A wreck has lost part
        // of the road, leaving the two off-axis service routes in use.
        const int split=17+next(3),end=24+next(3),side=next(3);
        bay(6,-4,14,4,BAY_FREIGHT);
        bay(10,-6,split,6,BAY_FREIGHT);
        bay(split+1,-2,end+3,2,BAY_KEEL,LOT_LANE);
        for(int d=-1;d<=1;d+=2){
            const int width=8+next(3),first=10+next(3);
            for(int y=4;y<=width;++y)
                bay(y>6?first:10,d*y,end-(y==width),d*y,BAY_FREIGHT);
            for(int x=first+2;x<end-3;x+=4)bank(x,width*d-d,3,LOT_CRATE);
            // Either a single firebreak or two smaller roll-through bays.
            jamb(split,4*d,split,4*d);
            for(int i=5;i<=width;++i)jamb(split,i*d,split,i*d);
            threshold(split,d*(width-2),BAY_FREIGHT);
            if(side!=(d<0))threshold(split,4*d,BAY_FREIGHT);
            threshold(end-1,d*3,BAY_FREIGHT);
            if(side!=1)threshold(split+3,d*3,BAY_FREIGHT);
            bank(end-3,5*d,2,LOT_CRATE);
        }
        bay(end+1,0,29,6,BAY_DRIVE);
        bay(27,-4,29,-1,BAY_KEEL);
        cabins(end+1,29,-6,2);
        bridge(31,-3,3);
        if(wreck || station){
            loadingScreen(10,0,3);
        }
        else{
            loadingScreen(10+side,-1,-2);
            bay(6,-4,9,-2,BAY_HANGAR);
            // The broad cargo lane splits either side of a crane plinth.
            // Short-haul variants retain the extra loading spur.
            bay(8,0,14,1,BAY_FREIGHT,LOT_LANE);
            bank(9,2,2,LOT_CRATE);
            if(side){
                bay(9,5,11,side+5,BAY_FREIGHT);
                bank(9,5,2,LOT_CRATE);
            }
            if(side==2)jamb(13,-6,13,-2);
        }
        bank(6,3,2,LOT_CRATE);
        bank(10,-3,3,LOT_CRATE);
        bank(end+2,3,2,LOT_MACHINE);
        bank(end+1,5,2,LOT_CRATE);
        if(wreck){
            bay(6,-4,9,-1,BAY_SICKBAY);
            bank(7,-4,1,LOT_BENCH);
            bank(9,-4,1,LOT_BENCH);
            bay(11,1,13,4,BAY_DRIVE);
            bank(11,3,2,LOT_MACHINE);
            if(job==JOB_SALVAGE)post=id(11,2);
            bay(14,4,16,6,BAY_HATCH);
            bay(13,-3,16,0,BAY_CORE);
            bank(15,-3,2,LOT_MACHINE);
            bay(split+1,-1,end-2,1,BAY_NONE,LOT_VOID);
            // The wreck's starboard loading collar leads to the rival
            // shuttle, separated from the player's stern sleeve.
            bay(14,5,16,8,BAY_HATCH);
        }else{
            if(station)bay(6,-4,9,-1,BAY_HANGAR);
            bank(6,-3,3,LOT_MACHINE);
            if(station && job==JOB_DOWNLOAD){
                bay(11,1,13,4,BAY_BRIDGE);
                bank(11,4,2,LOT_BENCH);
                post=id(11,2);
            }else bank(11,3,2,LOT_CRATE);
            for(int i=0;i<2+side;++i)bank(13+3*i,i%2?1:-1,2,LOT_CRATE);
        }
    }
    void pod(int x,int y,int radius,int zone,int level=0){
        const int centre=id(x,y);
        for(int j=y-radius;j<=y+radius;++j)for(int i=x-radius;i<=x+radius;++i)
            if(b.distance(centre,id(i,j))<=radius)place(i,j,zone,LOT_HALL,level);
    }
    void choir(bool mantle){
        // No square cabins or isolated hatches. A bifurcated tuning fork
        // has a gap down the middle. The nursery instead winds around
        // a hollow core. Resonators grow in the centres of their lobes.
        const int throat=12+next(3);
        if(mantle){
            for(int d=-1;d<=1;d+=2){
                pod(8,4*d,4,BAY_NURSERY);
                bank(6,4*d,3,LOT_MACHINE);
                bank(10,6*d,1,LOT_BENCH);
            }
            bay(5,-2,11,2,BAY_RESONATOR);
            bank(7,0,2,LOT_BENCH);
        }else{
            pod(7,0,4,BAY_RESONATOR);
            bank(7,3,2,LOT_MACHINE);
            bank(7,-3,2,LOT_MACHINE);
        }
        pod(throat,0,4,BAY_RESONATOR);
        bank(throat,0,1,LOT_BENCH);
        if(mantle){
            const int neck=18+next(2),fore=29+next(2);
            pod(fore,0,5,BAY_RESONATOR,1);
            for(int d=-1;d<=1;d+=2){
                int spread=6+next(2);
                pod(neck,d*4,4,BAY_NURSERY);
                pod(24,d*spread,4,BAY_NURSERY,1);
                pod(fore,d*5,4,BAY_NURSERY,1);
                bank(neck,4*d,2,LOT_MACHINE);
                bank(23,d*spread,3,LOT_MACHINE);
                bank(fore,d*6,2,LOT_MACHINE);
                if(next(2))bank(23,d*(spread+2),2,LOT_BENCH);
            }
            bank(fore-1,0,2,LOT_MACHINE);
            if(next(2))bay(18,-1,fore,1,BAY_RESONATOR,LOT_LANE);
            bay(fore+3,-1,38,0,BAY_RESONATOR,LOT_LANE,1);
        }else{
            for(int d=-1;d<=1;d+=2){
                const int reach=28+next(5),gap=4+next(3);
                pod(throat+3,d*3,3,BAY_RESONATOR);
                bay(throat+4,d*gap-1,reach,d*gap+1,BAY_FORK,LOT_LANE);
                pod(20,d*gap,3,BAY_FORK);
                pod(reach,d*gap,4,BAY_FORK,1);
                bank(20,d*gap,1,LOT_MACHINE);
                bank(reach-1,d*gap,3,LOT_MACHINE);
                bank(reach,d*(gap-2),1,LOT_BENCH);
                if(d>0)bay(reach+3,gap-1,38,gap,BAY_FORK,LOT_LANE,1);
            }
            if(next(2))bay(22,-4,23,4,BAY_RESONATOR,LOT_LANE);
        }
    }
    void seal(){
        for(int i=0;i<b.cells;++i){
            auto& t=b.tiles[i];
            if(t.part!=LOT_VOID)continue;
            for(int d=0;d<6;++d){
                const int p=b.adjacent(i,d);
                if(p>=0 && b.tiles[p].part>=LOT_MACHINE){
                    t.part=LOT_WALL;
                    break;
                }
            }
        }
    }
    bool build(unsigned pattern,int model,unsigned modules,int job,bool irt,unsigned mask,bool reflect){
        // Reserve two clear ranks, a spare ring and the sleeve even on
        // a courier. Formation is in world rows, independent of handedness.
        const bool alien=model==DECK_NEEDLE || model==DECK_MANTLE;
        keel=12+next(5);
        hand=s.sign();
        if(alien)choir(model==DECK_MANTLE);
        else{
            if(model==DECK_SWIFT)courier();
            else if(model==DECK_VESPER)corvette();
            else freighter(model==DECK_WRECK,model==DECK_STATION,job);
            berth(modules);
        }
        lock();
        furnish();
        seal();
        for(int i=0;i<crew;++i){
            int f=roster::Formation::original(i,reflect);
            const int p=cell(4-f/6,keel-3+f%6);
            b.entry[i]=p;
            b.tiles[p].occupant=i;
        }
        // Reuse the district reachability and patrol checks, never its
        // room graph. Every berth must leave the empty deck connected.
        estate19::Plan watch{b,{pattern},true,false,false};
        if(!watch.flood())return false;
        if(irt){
            // The Voice covers the upper approach while the Weaver
            // and the Sentinel work opposite sides of the lock.
            const int posts[]={id(10,-1),id(9,2),id(8,-1),id(10,1),id(11,-1),id(11,1)};
            for(int i=crew;i<units;++i){
                const int anchor=posts[i-crew];
                bool placed=false;
                for(int r=0;r<=4 && !placed;++r)for(int p=0;p<b.cells;++p){
                    if(!b.vacant(p) || b.distance(anchor,p)!=r || watch.rangeFromParty(p)<4 ||
                       b.tiles[p].part!=LOT_HALL || !watch.degree(p))continue;
                    b.entry[i]=p;
                    b.tiles[p].occupant=i;
                    placed=watch.flood();
                    for(int j=crew;j<i && placed;++j)placed=watch.degree(b.entry[j])>0;
                    if(placed)break;
                    b.tiles[p].occupant=-1;
                }
                if(!placed)return false;
            }
            b.patrol[0][3]=b.entry[crew+2];
        }else{
            if(post>=0){
                // Reserve the worker at the pump, or the control deck
                // terminal, before the other berths are assigned.
                b.tiles[post].occupant=crew;
                if(!watch.flood())return false;
            }
            if(!watch.sentries(mask))return false;
            if(post>=0)b.patrol[0][3]=b.entry[crew]=post;
        }
        for(int i=0;i<slots;++i)b.positions[i]=i<b.extent?b.entry[i]:-1;
        if(!b.rebuild() || !watch.flood())return false;
        if(!alien)fixtures27::install(b,screens,screenCount);
        return true;
    }
};

inline bool generate(Board& b,const world::Clock* clock,unsigned key,unsigned seed,int extent,
                     bool quiet,unsigned mask,int job,bool screens=true){
    if((key&3)!=DECK || key!=mapKey(DECK,key>>2))return false;
    const auto model=design(clock,key>>2,job);
    const bool own=clock && clock->hull.defending;
    const bool irt=clock && clock->irtContact();
    // An owner's ship travels intact between systems. Other ships have a
    // permanent local registration. Contact time can still change tactics.
    const unsigned registry=own ? clock->cluster.atlas[0].map.key^layout::mix(model) :
        clock && clock->pending()>=0 ? clock->cluster.atlas[clock->cluster.here].map.key^layout::mix(key) :
        estate19::pattern(key,seed);
    b={};
    static_cast<Grid&>(b)=estateGrid;
    b.map=key;
    b.extent=extent;
    b.infiltration=quiet;
    b.planned=true;
    b.deckModel=model;
    b.lowScreens=screens && (model==DECK_ARGOS || model==DECK_VESPER || model==DECK_WRECK || model==DECK_STATION);
    for(auto& t:b.tiles){t.cover=HIGH_COVER;t.occupant=-1;}
    return Plan{b,{registry}}.build(estate19::pattern(key,seed),model,own ? clock->hull.installed : 0,
                                    job,irt,mask,!irt && estate19::reflected(key,seed));
}
}

// Isolated Wasm fixtures only. The packaged build has neither export.
// Launch all market and combat commands through the normal API.
#include "game.cpp"

extern "C" int testPremiumStock(){return travel.bank.reward(6800);}

#define EXPECT(test) do { if(!(test))return __LINE__; } while(false)

extern "C" int testSweep(){
    using Bag=debrief::Cargo;
    constexpr int first=field::crew;
    for(int tier=0;tier<3;++tier){
        const int n=tier==0 ? 3 : tier==1 ? 5 : 9;
        const int kind=MOD_FAN+tier;
        gear::Patrol patrol{0,n,true,true};
        const unsigned mask=(1u<<n)-1;
        patrol.assign(DECK,mask);
        const auto old=patrol;
        patrol.assignSweep(mask);
        const int id=patrol.sweep;
        EXPECT(id==first+1 && id!=patrol.berth && patrol.reward(mask)==old.reward(mask));
        auto kit=patrol.grant(id);
        EXPECT(kit.items[MODULE].kind==kind && kit.charges()>0 && kit.items[BACKUP].kind==MOD_COMB);
        EXPECT(kit.valid(id,false,id,false,&kit));
        auto copy=patrol;
        copy.matchSweep(old.grant(id));
        EXPECT(copy.sweep<0);
        auto swapped=kit;
        swapped.exchange(BACKUP);
        patrol.matchSweep(swapped);
        EXPECT(patrol.sweep==id);
        for(int i=0;i<2;++i){
            const int last=Bag::issueLimit(kind)-1;
            const int serial=Bag::make(last,kind,i);
            EXPECT(serial!=-1 && Bag::number(serial)==last && Bag::kind(serial)==kind &&
                   Bag::loot(serial)==bool(i) && !Bag::crate(serial) && !Bag::guard(serial));
            EXPECT(Bag::make(last+1,kind,i)==-1);
        }
        // Capture a real patrol module, with a deterministic qualifying drop roll.
        turns::Schedule raid{};
        raid.reset();
        raid.people[id].gear=kit;
        raid.people[id].startingHP=1;
        gear::Drop drops[field::slots][SLOT_COUNT]{};
        const int max=gear::spec(kind).maximum;
        drops[id][MODULE]=gear::classify(false,true,true,VICTORY,MODULE,max-2,max,[](int){return 1;});
        Bag cargo{};
        int next=11;
        cargo.collect(raid,drops,first,&next);
        EXPECT(next==12 && cargo.count==1 && cargo.read(0,DISPOSITION)==TROPHY &&
               cargo.read(0,KIND)==kind && cargo.read(0,CONDITION)==max-2);
        roster::Company crew{};
        EXPECT(cargo.validTraded(crew,next));
        // Reusing the same counter as a different product is forbidden.
        cargo.items[cargo.count++]={Bag::make(11,MOD_GUARD,false),20};
        EXPECT(!cargo.validTraded(crew,next));
    }
    field::Board b{};
    turns::Schedule s{};
    s.reset();
    for(auto& pos:b.positions)pos=-1;
    s.cursor=0;
    s.line[0]=first;
    auto& p=s.people[first];
    auto equip=[&](int kind){
        p.gear=gear::fixture(first);
        p.gear.items[MODULE]={first*SLOT_COUNT,kind,gear::spec(kind).maximum};
        p.gear.roundLoad=p.gear.load();
        p.ap=7;
    };
    equip(MOD_BEAM);
    b.positions[0]=54;
    b.positions[first]=52;
    EXPECT(b.rebuild());
    auto aim=hit::preview(b,first,54,7,90,&p.gear,&s,BEAM_ARC);
    EXPECT(aim.reason==READY);
    hit::Attempt ray{};
    EXPECT(hit::sectorRay(b,s,aim.attempt,54,ray) && !ray.obstacles);
    b.tiles[53].cover=LOW_COVER;
    EXPECT(hit::sectorRay(b,s,aim.attempt,54,ray) && ray.obstacles);
    b.tiles[53].cover=HIGH_COVER;
    EXPECT(!hit::sectorRay(b,s,aim.attempt,54,ray));
    EXPECT(hit::preview(b,first,54,7,90,&p.gear,&s,BEAM_LANE).reason==OBSCURED);
    b.tiles[53].cover=OPEN;
    // Two targets on adjacent axes prefer the wider mode. A friendly on
    // the boundary causes a switch to the narrower mode. The D-1 must wait.
    int flank=-1;
    for(int cell=0;cell<b.cells;++cell){
        if(b.distance(52,cell)!=1 || cell==53 || !hit::inSector(b,aim.attempt,cell))continue;
        flank=cell;
        break;
    }
    EXPECT(flank>=0);
    b.positions[1]=flank;
    EXPECT(b.rebuild());
    auto d=pirates::choose(b,s);
    EXPECT(d.cmd==ATTACK && d.skill==BEAM_ARC);
    b.positions[1]=-1;
    b.positions[first+1]=flank;
    EXPECT(b.rebuild());
    d=pirates::choose(b,s);
    EXPECT(d.cmd==ATTACK && d.skill==BEAM_LANE && d.destination==54);
    equip(MOD_FAN);
    p.ap=4;
    EXPECT(pirates::choose(b,s).cmd!=ATTACK);
    p.gear.items[BATTERY].condition=0;
    EXPECT(hit::preview(b,first,54,7,90,&p.gear,&s,FAN_SWEEP).reason==EMPTY_CELL);
    p.gear.items[MODULE].condition=0;
    EXPECT(hit::preview(b,first,54,7,90,&p.gear,&s,FAN_SWEEP).reason==BROKEN_MODULE);
    return 0;
}

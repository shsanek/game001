#include "fauna.h"
#include "economy.h"
#include "jobs.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
double game(int k){return readGame(GAME,0,k);}
double ship(int k){return readGame(SHIP,0,k);}
double pack(int i,int k){return readGame(FLEET,i,k);}
double unit(int i,int k){return readGame(UNIT,i,k);}
int pending(){return int(pack(-1,FLEET_PENDING));}
FILE* trace;
int restores=0;
Bytes snapshot(){
    const auto src=savePtr();
    return {src,src+saveSize()};
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
// Native execution supplies both the actual commands and a full reference
// snapshot for each. The JS driver replays on a separate Wasm instance.
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=snapshot();
    int accepted=1;
    if(command==-2)start(unsigned(a),GALAXY);
    else accepted=command<0 ? voyageAuto() : act(command,a,b,c);
    if(accepted!=expected)std::fprintf(stderr,"fauna step %d command %d %d %d %d\n",restores,command,a,b,c);
    assert(accepted==expected);
    const auto data=snapshot();
    if(!accepted)assert(data==before);
    std::fprintf(trace,"%d %d %d %d %d %zu\n",command,a,b,c,accepted,data.size());
    assert(std::fwrite(data.data(),1,data.size(),trace)==data.size());
    start(17,DRILL);
    assert(load(data) && snapshot()==data);
    ++restores;
}
void reject(int cmd,int a=0){step(cmd,a,0,0,0);}
void damage(int offset){
    const auto original=snapshot();
    auto data=original;
    // The ecology block precedes local trade, local jobs and the cluster,
    // independently of the inventory and tactical payloads.
    constexpr int cluster=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    constexpr int towns=economy::Account::groundWords+jobs::Board::groundWords;
    const size_t start=data.size()-4*(1+cluster+towns+fauna::Packs::words);
    assert(!data[start] && data[start+4]==255 && data[start+8]==int(game(WORLD_TICKS))%256);
    for(int i=0;i<4;i++)data[start+4*offset+i]=255;
    unsigned checksum=2166136261u;
    for(size_t i=0;i<data.size()-4;++i)checksum=(checksum^data[i])*16777619u;
    for(int i=0;i<4;++i)data[data.size()-4+i]=static_cast<unsigned char>(checksum>>(8*i));
    assert(!load(data) && snapshot()==original);
}
// Follow a pack heading through the discontinuities of a lon/lat chart.
// A projected chart can flip the heading or lose contact here.
void polarPursuit(globe::Vec centre,globe::Vec dir){
    ground::Map map{};
    map.system=map.planet=map.kind=0;map.radius=80;map.size=1;
    auto& port=map.towns[0];
    port.pos=offset(centre,dir,map.radius,-17);
    port.radius=2.4;
    ground::Flight ship{};
    ship.enter(map);ship.heading=dir=globe::tangent(port.pos,centre);
    fauna::Packs packs{};
    packs.area=map;
    auto& home=packs.homes[0];
    home.radius=map.radius;
    home.path[0]=centre;
    home.path[1]=offset(centre,globe::tangent(centre,port.pos),map.radius,-3.6);
    home.path[2]=offset(centre,globe::tangent(centre,port.pos),map.radius,-1.7,-2.2);
    home.kind[0]=SPARKPAW;home.members=1;
    packs.local[0][0].start(home);
    assert(packs.pursue(0,ship));
    for(unsigned tick=1;tick<300 && packs.pending()<0;++tick){
        const auto before=ship.pos;
        ship.tick();
        assert(globe::distance(before,ship.pos,map.radius)<=ground::Flight::cruise/60+1e-8);
        assert(globe::canonical(ship.pos) && std::fabs(dot(ship.heading,ship.pos))<1e-9);
        packs.tick(ship,tick);
        auto& b=packs.band(0);
        assert(b.valid(home,true) && std::fabs(dot(b.heading(home,false),b.pos.point()))<1e-8);
    }
    assert(packs.pending()==0 && packs.tracking<0 && !ship.moving());
    assert(packs.avoid());
}
void atlas(){
    int pursuits=0,interrupted=0;
    for(int seed=0;seed<64;++seed){
        geography::Star stars[geography::stars]{};
        geography::generate(stars,seed);
        fauna::Packs record{};
        unsigned climates=0;
        for(auto& star:stars)for(int body:ground::bodies){
            const auto map=ground::generate(star.map,body);
            climates|=1u<<map.kind;
            record.enter(map);
            unsigned kinds=0;
            for(int id=0;id<record.groups();++id){
                const auto& h=record.homes[id];
                const auto& band=record.band(id);
                assert(band.valid(h,true));
                assert(int(record.read(id,UID))==((map.system<<16)|(FLEET<<8)|(32+body*fauna::count+id)));
                const int leader=band.leader(h);
                assert(leader>0 && leader<=NEEDLEBLOOM);
                if(id<3)kinds|=1u<<leader;
                if(id>=3)assert(h.kind[0]!=h.kind[1]);
                for(const auto& p:h.path){
                    assert(globe::canonical(p));
                    assert(!record.safeZone(p));
                }
                if(seed>=8)continue;
                auto test=record;
                ground::Flight ship{};
                ship.enter(map);
                assert(test.pursue(id,ship));
                for(unsigned now=1;now<=2250 && test.pending()<0;++now){
                    ship.tick();test.tick(ship,now);
                }
                assert(test.pending()>=0);
                if(test.pending()!=id)++interrupted;
                ++pursuits;
                assert(test.mask() && test.site()==SURFACE && test.location()==body);
                assert(test.finish(RETREATED,test.mask()));
                assert(!test.avoid() && !test.finish(VICTORY,0));
                for(unsigned now=1001;now<=1200;++now)assert(!test.tick(ship,now));
            }
            assert(kinds==14);
            record.leave();
        }
        assert(climates==63);
    }
    std::printf("Fauna: 2688 planets, %d pursuits (%d other packs arrived first)\n",pursuits,interrupted);
}
void land(int seed=42){
    step(-2,seed);
    step(SELECT,0);step(ADVANCE,250);step(DESCEND);
    assert(game(GROUND_PLANET)==0 && game(GROUPS)==8 && ship(PAUSED));
    assert(pack(-1,FLEET_SEED)<0 && pack(0,FLEET_SPECIES)==SPARKPAW);
}
void chase(int target){
    step(PURSUE,target);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(pending()==target && pack(-1,FLEET_TRACK)<0 && ship(PAUSED));
    assert(pack(-1,FLEET_TICK)==game(WORLD_TICKS));
    assert(pack(-1,FLEET_SITE)==SURFACE && pack(-1,FLEET_LOCATION)==0);
}
void contact(int id){
    const auto mask=int(pack(id,FLEET_MASK));
    step(INTERCEPT);
    assert(game(SCENARIO)==TACTICAL && game(LOCATION)==0 && game(SITE)==SURFACE);
    assert(game(SEED)==pack(-1,FLEET_SEED) && game(TILES)==609);
    assert(unit(0,SPECIES)==NO_SPECIES);
    for(int k=0;k<6;++k){
        const int actor=12+k;
        assert(unit(actor,SPECIES)==pack(id,FLEET_KIND0+k));
        if(!(mask&(1<<k)))continue;
        int kind=int(unit(actor,SPECIES));
        auto stats=fauna::traits(kind);
        assert(unit(actor,MAX_HP)==stats.stats.health && unit(actor,MAX_BODY_ARMOR)==stats.body &&
               unit(actor,MAX_HEAD_ARMOR)==stats.head && unit(actor,LOAD)==0);
        const int actions=(1<<CONTACT)|(kind==NEEDLEBLOOM ? 1<<PULSE : 0);
        assert(unit(actor,AVAILABLE_ACTIONS)==actions);
        for(int slot=0;slot<SLOT_COUNT;++slot){
            assert(itemInfo(actor,slot,KIND)==EMPTY_GEAR && itemInfo(actor,slot,SERIAL)==-1);
            assert(itemInfo(actor,slot,CONDITION)==0 && itemInfo(actor,slot,DISPOSITION)!=TROPHY);
        }
    }
}
void avoid(){
    land();
    reject(AVOID);reject(PURSUE,-1);reject(PURSUE,8);
    const double x=pack(0,FLEET_X),z=pack(0,FLEET_Z),foot=pack(0,FLEET_FOOT_X);
    step(COURSE,int(std::round(x*1e6)),int(std::round(pack(0,FLEET_Y)*1e6)),int(std::round(z*1e6)));
    step(PAUSE_FLIGHT);step(ADVANCE,60);
    assert(pack(0,FLEET_X)!=x && pack(0,FLEET_FOOT_X)!=foot);
    assert(std::fabs(std::hypot(pack(0,FLEET_FOOT_DX),pack(0,FLEET_FOOT_DY),pack(0,FLEET_FOOT_DZ))-1)<1e-8);
    step(ADVANCE,3600);
    assert(pending()==0 && ship(UNDERWAY));
    const auto gx=ship(GOAL_X),gz=ship(GOAL_Z);
    damage(0);damage(2);damage(3);damage(8);damage(9);
    reject(ASCEND);reject(ADVANCE,1);reject(PURSUE,1);reject(AVOID,1);
    step(AVOID);
    assert(pack(0,FLEET_STATE)==GOING_HOME && pack(0,FLEET_RESULT)==ONGOING);
    assert(gx==ship(GOAL_X) && gz==ship(GOAL_Z) && ship(PAUSED));
    reject(AVOID);reject(INTERCEPT);
    step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(!ship(UNDERWAY) && ship(SHIP_X)==gx && ship(SHIP_Z)==gz && pending()<0);
    chase(0);contact(0);
    for(int n=0;n<100 && game(AUTOMATIC);++n)step(AUTO_STEP,int(game(ACTIVE)));
    assert(!game(AUTOMATIC));
    step(RETREAT,int(game(ACTIVE)));step(-1);
    assert(game(OUTCOME)==RETREATED && !game(SAMPLE_YIELD) && !game(TROPHIES));
    step(RETURN_CREW);
    assert(pack(0,FLEET_RESULT)==RETREATED && pack(0,FLEET_SIZE)==1);
    const auto px=pack(0,FLEET_X),pz=pack(0,FLEET_Z);
    step(ASCEND);step(DESCEND);
    assert(pack(0,FLEET_X)==px && pack(0,FLEET_Z)==pz);
}
void manual(){
    land();chase(0);contact(0);
    const auto tick=game(WORLD_TICKS);
    int attacks=0;
    for(int n=0;n<140 && !game(OUTCOME);++n){
        const int id=int(game(ACTIVE));
        if(game(AUTOMATIC))step(AUTO_STEP,id);
        else {
            const int where=int(unit(12,CELL));
            if(where>=0 && previewAttack(id,where)){
                step(ATTACK_SKILL,id,where,int(actionInfo(ACTION_TYPE)));
                ++attacks;
            }else step(END_TURN,id);
        }
    }
    assert(attacks && game(OUTCOME)==VICTORY && game(SAMPLE_YIELD)==1);
    assert(game(WORLD_TICKS)==tick);
    step(RETURN_CREW);
    assert(game(GROUND_PLANET)==0 && !pack(0,FLEET_VISIBLE) && game(MEDICINE)==21);
    reject(RETURN_CREW);reject(PURSUE,0);
    step(ASCEND);step(DESCEND);
    assert(!pack(0,FLEET_VISIBLE) && pack(0,FLEET_RESULT)==VICTORY);
}
void survivors(){
    land();chase(3);contact(3);
    assert(unit(12,SPECIES)==NEEDLEBLOOM && unit(13,SPECIES)==SPARKPAW);
    for(int n=0;n<200 && !game(OUTCOME);++n){
        const int id=int(game(ACTIVE)),where=int(unit(12,CELL));
        if(game(AUTOMATIC))step(AUTO_STEP,id);
        else if(!unit(12,HP)){
            step(RETREAT,id);
            break;
        }else if(where>=0 && previewAttack(id,where))step(ATTACK_SKILL,id,where,int(actionInfo(ACTION_TYPE)));
        else step(END_TURN,id);
    }
    step(-1);
    assert(game(OUTCOME)==RETREATED && !game(SAMPLE_YIELD));
    step(RETURN_CREW);
    assert(pack(3,FLEET_MASK)==6 && pack(3,FLEET_SPECIES)==SPARKPAW);
    chase(3);contact(3);
    assert(unit(12,SPECIES)==NO_SPECIES && !unit(12,HP) && unit(13,SPECIES)==SPARKPAW);
    step(-1);
    assert(game(OUTCOME)==VICTORY && game(SAMPLE_YIELD)==2);
    step(RETURN_CREW);
    assert(!pack(3,FLEET_VISIBLE) && game(MEDICINE)==22);
}
void autoBattle(int id){
    land(id==6 ? 0 : 42);chase(id);contact(id);
    const auto tick=game(WORLD_TICKS),position=ship(SHIP_X);
    reject(AVOID);reject(ASCEND);
    step(-1);
    assert(game(OUTCOME)!=ONGOING && !game(TROPHIES));
    bool needles=false,shell=false;
    for(int i=0;i<game(ATTEMPTS);++i){
        const int actor=int(readGame(ACTION,i,ACTOR));
        if(actor<12)continue;
        const int kind=int(unit(actor,SPECIES)),type=int(readGame(ACTION,i,ACTION_TYPE));
        assert(type==CONTACT || (kind==NEEDLEBLOOM && type==PULSE));
        if(type==PULSE)needles=true;
        if(kind==SHELLBACK)shell=true;
        assert(!readGame(ACTION,i,WEAR_COST));
    }
    if(id==1)assert(needles);
    if(id==2)assert(shell);
    const auto result=game(OUTCOME),reward=game(SAMPLE_YIELD),recovered=game(RETURNED);
    if(id==6)assert(result==DEFEAT && !reward);
    if(id==0)assert(result==VICTORY && reward==1 && game(USED_CHARGES)>0);
    step(RETURN_CREW);
    assert(game(WORLD_TICKS)==tick && ship(SHIP_X)==position && game(GROUND_PLANET)==0);
    assert(game(CARGO_COUNT)==recovered && game(MEDICINE)==20+reward && pack(id,FLEET_RESULT)==result);
    if(id==0)assert(readGame(PERSON,0,XP)==12 && readGame(PERSON,1,XP)==12 &&
                    readGame(PERSON,2,XP)==21);
    if(result==VICTORY)assert(!pack(id,FLEET_VISIBLE));
}
}
int main(){
    atlas();
    polarPursuit({0,0,-1},{1,0,0});
    polarPursuit({0,1,0},{0,0,1});
    polarPursuit({0,-1,0},{0,0,1});
    turns::Schedule queue{};
    queue.people[12].gear.wildlife(SPARKPAW);
    queue.people[13].gear.wildlife(NEEDLEBLOOM);
    assert(fauna::samples(queue,VICTORY,99)==1 && !fauna::samples(queue,VICTORY,100));
    assert(!fauna::samples(queue,RETREATED,0) && !fauna::samples(queue,DEFEAT,0));
    trace=std::fopen("build/fauna.trace","wb");assert(trace);
    avoid();manual();survivors();
    for(int id:{0,1,2,3,6,7})autoBattle(id);
    std::fclose(trace);
    std::printf("Fauna: %d C++ restores, avoidance, retreat, manual and automatic battles, rewards OK\n",restores);
}

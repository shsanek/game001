#include "intercept.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
int read(int key){return int(readGame(GAME,0,key));}
int fleet(int key,int i=-1){return int(readGame(FLEET,i,key));}
int vessel(int key){return int(readGame(SHIP,0,key));}
void actOk(int cmd,int i=0,int j=0){assert(act(cmd,i,j,0));}
using Bytes=std::vector<unsigned char>;
Bytes save(){
    const auto* p=savePtr();
    return {p,p+saveSize()};
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
FILE* out;
void check(){
    const auto prior=save();
    assert(load(prior)&&save()==prior);
    assert(std::fwrite(prior.data(),1,prior.size(),out)==prior.size());
}
void malformed(){
    // The world tail keeps the actual party, even while looking at a board.
    // Recompute the checksum to exercise the structural guards themselves.
    const auto original=save();
    for(int k:{2,4,5,14,16,17}){
        auto bad=original;
        bad[bad.size()-4-4*(intercept::Fleet::words-k)]^=128;
        unsigned hash=2166136261u;
        for(std::size_t n=0;n<bad.size()-4;n++)hash=(hash^bad[n])*16777619u;
        for(int j=0;j<4;j++)bad[bad.size()-4+j]=(hash>>(j*8))&255;
        assert(!load(bad)&&save()==original);
    }
}
void untilPause(){
    for(int i=0;i<3600&&!vessel(PAUSED);i++)actOk(ADVANCE,1);
    assert(vessel(PAUSED));
}

void checkPatrol(){
    struct Ship { unsigned seed=42,paused=0; double x=0,z=0,gx=0,gz=0; int target=-1; } s;
    intercept::Fleet f{};
    f.reset(s.seed);
    assert(f.assign(0,81)&&!f.assign(0,95)&&!f.assign(1,81));
    assert(!f.unassign(0,95)&&f.unassign(0,81)&&f.assign(0,81));
    for(int i=0;i<f.groups();i++){
        const auto p=intercept::routeFor(i).base;
        assert(!intercept::distance(p,f.band[i].pos));
        assert(f.read(i,FLEET_X)==-1 && f.read(i,FLEET_MASK)==-1);
        assert(f.read(i,FLEET_BASE_X)==-1&&!f.pursue(i,s));
    }
    for(unsigned t=1;t<=6300;t++){
        const auto old=f;
        assert(!f.tick(s,t,-1)&&!s.paused&&f.valid(s,t,-1));
        for(int i=0;i<f.groups();i++){
            const double step=intercept::distance(old.band[i].pos,f.band[i].pos);
            assert(step>0&&step<=3.45/60);
        }
    }
    const auto p=f.band[0].pos;
    s.x=p.x;s.z=p.z;
    assert(f.tick(s,6301,-1)&&f.pending()==0);
    assert(f.read(0,FLEET_CONTRACT)==81);
    assert(!f.finish(ONGOING,1)&&!f.finish(RETREATED,2));
    assert(f.finish(RETREATED,1)&&!f.finish(RETREATED,1));
    assert(f.read(0,FLEET_RESULT)==RETREATED&&!f.pursue(0,s));
    for(unsigned t=6302;t<=6601;t++)assert(!f.tick(s,t,-1));
    assert(f.band[0].state==DISBANDED&&f.read(0,FLEET_VISIBLE)==0);
    assert(!intercept::distance(f.band[0].pos,intercept::routeFor(0).base));
}
void avoid(){
    start(42,CAMPAIGN);
    assert(read(GROUPS)==intercept::count&&read(CREW_COUNT)==3);
    check();
    actOk(SELECT,0);
    untilPause();
    assert(read(WORLD_TICKS)==107&&fleet(FLEET_VISIBLE,0)==1&&fleet(FLEET_PENDING)==-1);
    assert(fleet(FLEET_BASE,0)==1);
    const auto stopped=save();
    for(int cmd:{INTERCEPT,ADVANCE,PURSUE})assert(!act(cmd,1,0,0)&&save()==stopped);
    check();
    actOk(PURSUE,0);
    assert(fleet(FLEET_TRACK)==0);
    actOk(COURSE,0,0);
    assert(fleet(FLEET_TRACK)==-1);
    actOk(PAUSE_FLIGHT);
    actOk(ADVANCE,550);
    assert(!vessel(UNDERWAY)&&!vessel(PAUSED)&&fleet(FLEET_X,0)==-1&&fleet(FLEET_BASE,0)==1);
    check();
}
void trial(int cmd,int a,int b,bool pursue,int cause,int site,int location,int expected){
    start(42,CAMPAIGN);
    actOk(cmd,a,b);
    for(int n=0;n<4&&fleet(FLEET_PENDING)<0;n++){
        untilPause();
        if(fleet(FLEET_PENDING)>=0)break;
        if(pursue){
            actOk(PURSUE,cause);
            assert(fleet(FLEET_TRACK)==cause);
        }
        check();
        actOk(PAUSE_FLIGHT);
    }
    assert(fleet(FLEET_PENDING)==cause&&fleet(FLEET_SITE)==site&&fleet(FLEET_LOCATION)==location);
    const int tick=read(WORLD_TICKS),mask=fleet(FLEET_MASK,cause),size=fleet(FLEET_SIZE,cause);
    assert(mask>0&&__builtin_popcount(mask)==size);
    assert(fleet(FLEET_TICK)==tick&&fleet(FLEET_TRACK)==-1);
    check();
    malformed();
    for(int cmdId:{ADVANCE,PAUSE_FLIGHT,SELECT,COURSE,PURSUE})assert(!act(cmdId,0,0,0));
    actOk(INTERCEPT);
    assert(read(SCENARIO)==TACTICAL&&read(SITE)==site&&read(LOCATION)==location);
    assert(read(QUEUE_SIZE)==3+size);
    assert(readGame(GAME,0,SEED)==readGame(FLEET,-1,FLEET_SEED));
    for(int i=read(BATTLE_LIMIT);i<read(UNITS);i++){
        const bool present=mask&(1<<(i-read(BATTLE_LIMIT)));
        assert((readGame(UNIT,i,SIDE)==PIRATES)==present);
        assert((readGame(UNIT,i,CELL)>=0)==present);
        assert((itemInfo(i,MODULE,SERIAL)>=0)==present);
    }
    check();
    malformed();
    assert(!act(INTERCEPT,0,0,0)&&!act(ADVANCE,1,0,0)&&!act(RETURN_CREW,0,0,0));
    if(expected==RETREATED){
        while(read(AUTOMATIC))actOk(AUTO_STEP,read(ACTIVE));
        actOk(RETREAT,read(ACTIVE));
        check();
    }
    assert(voyageAuto()&&read(OUTCOME)==expected&&read(WORLD_TICKS)==tick);
    check();
    const auto report=save();
    int cargo=read(TROPHIES)+read(RETURNED);
    assert(!read(CARGO_COUNT));
    actOk(RETURN_CREW);
    assert(read(CARGO_COUNT)==cargo&&fleet(FLEET_RESULT,cause)==expected);
    assert(fleet(FLEET_PENDING)==-1&&vessel(PAUSED));
    assert(fleet(FLEET_VISIBLE,cause)==(expected!=VICTORY));
    check();
    const auto settled=save();
    assert(load(report));
    actOk(RETURN_CREW);
    assert(save()==settled&&!act(RETURN_CREW,0,0,0)&&!act(INTERCEPT,0,0,0)&&!act(PURSUE,cause,0,0));
    if(read(CREW_COUNT)){
        actOk(PAUSE_FLIGHT);
        actOk(ADVANCE,300);
        assert(fleet(FLEET_PENDING)!=cause&&fleet(FLEET_RESULT,cause)==expected);
    }
    check();
}
} // namespace
int main(){
    out=std::fopen("build/intercept.snapshots","wb");
    assert(out);
    checkPatrol();
    avoid();
    trial(SELECT,0,0,false,0,SURFACE,0,VICTORY);
    trial(SELECT,0,0,true,0,DECK,101,VICTORY);
    trial(SELECT,1,0,false,1,DECK,102,RETREATED);
    trial(SELECT,2,0,false,2,DECK,103,VICTORY);
    trial(COURSE,-15000,-13000,false,3,DECK,104,DEFEAT);
    trial(COURSE,2000,26000,false,4,ASTEROID,4,DEFEAT);
    trial(COURSE,30000,-20000,false,5,ASTEROID,5,DEFEAT);
    trial(COURSE,-40000,0,false,6,ASTEROID,6,DEFEAT);
    trial(COURSE,11000,-50000,false,7,ASTEROID,7,DEFEAT);
    std::fclose(out);
    std::puts("Interception C++: base departures, free course, contracting, hidden orders, three outcomes and four belts OK");
}

// Standalone test of combat, patrols and saves. The isolated geometry
// checks below deliberately put a unit immediately behind each cover type.
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>
#include "../../core/game.cpp"

namespace {
using Bytes=std::vector<unsigned char>;
int states=0;
int read(int key){return int(readGame(GAME,0,key));}
int unit(int id,int key){return int(readGame(UNIT,id,key));}
int job(int key,int i=-1){return int(readGame(JOB,i,key));}
Bytes bytes(){const auto* p=savePtr();return {p,p+saveSize()};}
void checkRestore(const Bytes& data,bool persistent){
    const bool open=persistent && read(PORT_OPEN)==1;
    start(17,DRILL);
    std::memcpy(savePtr(),data.data(),data.size());
    if(persistent)assert(restoreCampaign(int(data.size()),GALAXY)==data[4]);
    else assert(restore(int(data.size())));
    assert(bytes()==data);
    if(open)assert(act(PORT,1,0,0));
}
void step(int cmd,int a=0,int b=0,int c=0){
    const bool done=cmd==-2 ? startCampaign(a,b) : cmd==-1 ? voyageAuto() : act(cmd,a,b,c);
    if(!done)std::fprintf(stderr,"failed at step %d, command %d %d %d %d\n",states,cmd,a,b,c);
    assert(done);
    auto data=bytes();
    ++states;
    checkRestore(data,true);
}
void corrupt(int word,unsigned bad){
    const auto original=bytes();
    assert(original[4]==42);
    savePtr();
    int pos=saveSize()-4*word;
    put(pos,bad);
    pos=saveSize()-4;
    put(pos,checksum(saveSize()));
    assert(!restore(saveSize()) && bytes()==original);
}
void fly(){
    if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
    step(ADVANCE,3600);
}
void hunt(int seed=42,int roster=START_FOUNDERS,bool accept=true,bool training=false){
    if(seed>=0)step(-2,seed,roster);
    if(training)step(TRAIN_FLIGHT,0);
    step(SELECT,0);
    for(int i=0;i<50 && readGame(SHIP,0,UNDERWAY);++i)fly();
    step(PORT,1);
    if(seed<0)step(JOB_ORDER,JOB_CLAIM,job(JOB_ID));
    const int id=job(JOB_ID,JOB_HUNT);
    const int target=job(JOB_TARGET,JOB_HUNT)&255;
    const int x=std::lround(1000*readGame(JOB,JOB_HUNT,JOB_X));
    const int z=std::lround(1000*readGame(JOB,JOB_HUNT,JOB_Z));
    if(accept)step(JOB_ORDER,JOB_ACCEPT,id);
    step(PORT);
    step(COURSE,x,z);
    for(int i=0;i<50 && travel.pending()<0;++i){
        if(readGame(FLEET,target,FLEET_VISIBLE)==1 && readGame(FLEET,-1,FLEET_TRACK)!=target)step(PURSUE,target);
        fly();
    }
    assert(travel.pending()==target && read(INFILTRATION)==accept);
    const auto x0=readGame(SHIP,0,SHIP_X),z0=readGame(SHIP,0,SHIP_Z);
    const int where=int(readGame(FLEET,-1,FLEET_SITE)),clock=read(WORLD_TICKS);
    step(INTERCEPT);
    assert(read(INFILTRATION)==accept && read(SITE)==where && read(TILES)==609);
    assert(x0==readGame(SHIP,0,SHIP_X) && z0==readGame(SHIP,0,SHIP_Z) && clock==read(WORLD_TICKS));
    assert(!restartApproach(45,DECK,0));
    if(!accept){assert(bytes()[4]!=42);return;}
    assert(bytes()[4]==42 && !approach::spotted(board));
    if(seed>=0)assert(read(CREW_COUNT)==(roster==START_FOUNDERS?3:roster==START_SETTLERS?12:2));
    if(seed==42)assert(where==DECK);
    if(seed==13)assert(where==SURFACE);
}
void end(){
    step(END_TURN,read(ACTIVE));
    while(read(AUTOMATIC))step(AUTO_STEP,read(ACTIVE));
}
void scout(){
    hunt();
    assert(read(ACTIVE)==2 && unit(12,CELL)==-1 && unit(12,ENTRY_CELL)==-1);
    corrupt(3,100);corrupt(2,4);corrupt(4,17);
    for(int i=0;i<board.cells;++i)assert(!readGame(TILE,i,EXPOSURE));
    step(PLAN_ORDER,2,MOVE);
    step(SELECT,268);
    const auto saved=bytes();
    prepareZone(2,MOVE,0);
    assert(readGame(TILE,268,ACTION_ZONE) && previewPath(2,268) && routeInfo(0,PATH_EXPOSURE)==0);
    assert(!act(ATTACK_SKILL,2,268,GLINT_PULSE) && bytes()==saved);
    step(MOVE,2,268);
    assert(unit(2,AP)==5 && unit(12,CELL)==304 && read(INFILTRATION)==1 && !read(ATTEMPTS));
    end();end();end();
    assert(read(ACTIVE)==2 && read(ROUND)==2 && unit(12,CELL)==302 && !read(ATTEMPTS));
    assert(read(INFILTRATION)==1 && unit(2,AP)==9);
}
void contactByMovement(){
    scout();
    step(PLAN_ORDER,2,MOVE);step(SELECT,270);
    const auto snapshot=bytes();
    prepareZone(2,MOVE,0);
    assert(!readGame(TILE,270,ACTION_ZONE) && readGame(TILE,269,ACTION_ZONE));
    assert(previewPath(2,270) && routeInfo(0,PATH_EXPOSURE)==1 && routeInfo(1,PATH_CELL)==269);
    assert(readGame(TILE,269,EXPOSURE) && routeInfo(1,PATH_EXPOSURE));
    assert(bytes()==snapshot);
    const auto rng=game.rng;
    const int cursor=schedule.cursor,remaining=read(QUEUE_SIZE);
    step(MOVE,2,270);
    assert(read(INFILTRATION)==2 && game.rng==rng && read(ACTIVE)==2 && read(ROUND)==2);
    assert(unit(2,CELL)==269 && unit(2,AP)==7 && unit(2,FATIGUE)==4 && unit(12,CELL)==302);
    assert(schedule.cursor==cursor && remaining==read(QUEUE_SIZE) && !read(ATTEMPTS));
    for(int i=0;i<board.cells;++i)assert(!readGame(TILE,i,EXPOSURE));
    corrupt(3,0);
    step(ATTACK_SKILL,2,302,GLINT_PULSE);
    assert(read(ATTEMPTS)>0 && read(INFILTRATION)==2);
    step(-1);
    assert(read(OUTCOME)==VICTORY);
    const int id=job(JOB_ID),total=job(JOB_TOTAL);
    step(RETURN_CREW);
    assert(job(JOB_RETURNING) && !read(INFILTRATION) && bytes()[4]!=42);
    step(SELECT,0);
    for(int i=0;i<50 && readGame(SHIP,0,UNDERWAY);++i)fly();
    step(PORT,1);
    step(JOB_ORDER,JOB_CLAIM,id);
    assert(job(JOB_ID)<0 && read(REWARDS)==total && !act(JOB_ORDER,JOB_CLAIM,id,0));
}
void contactByAttack(){
    scout();
    step(PLAN_ORDER,2,ATTACK_SKILL,GLINT_PULSE);
    step(SELECT,302);
    assert(previewSkill(2,302,GLINT_PULSE) && read(INFILTRATION)==1);
    const int charges=unit(2,CHARGES);
    step(ATTACK_SKILL,2,302,GLINT_PULSE);
    assert(read(INFILTRATION)==2 && read(ACTIVE)==2 && unit(2,CELL)==268 && unit(2,AP)==5);
    assert(unit(2,CHARGES)==charges-1 && read(ATTEMPTS)>0);
    corrupt(3,0);
    step(-1);step(RETURN_CREW);
}
void branches(){
    scout();
    step(MOVE,2,212);
    assert(read(INFILTRATION)==1 && unit(2,CELL)==212);
    end();end();end();
    assert(read(INFILTRATION)==1 && !read(ATTEMPTS));
    step(RETREAT,read(ACTIVE));step(-1);
    assert(read(OUTCOME)==RETREATED);
    step(RETURN_CREW);
    assert(job(JOB_EVENT,0)==JOB_FAILED && job(JOB_ID)<0);
    hunt();
    step(MOVE,2,269);
    assert(read(INFILTRATION)==1);
    step(END_TURN,2);
    assert(read(ACTIVE)==12 && read(INFILTRATION)==1);
    step(AUTO_STEP,12);
    assert(read(INFILTRATION)==2 && read(ACTIVE)==12 && unit(12,AP)>0 && !read(ATTEMPTS));
    hunt(13);
    step(-1);step(RETURN_CREW);
    hunt(42,START_COURIERS);
    step(-1);step(RETURN_CREW);
    hunt(42,START_SETTLERS,true,true);
    step(PLAN_ORDER,read(ACTIVE),MOVE);
    step(-1);step(RETURN_CREW);
    // Two actual commissions out of the starting port, on different sites.
    hunt(58,START_SETTLERS);
    assert(read(SITE)==SURFACE);
    step(-1);step(RETURN_CREW);
    hunt(-1);
    assert(read(SITE)==ASTEROID);
    step(-1);step(RETURN_CREW);
    hunt(42,START_FOUNDERS,false);
}
void drills(){
    for(int site:{SURFACE,DECK,ASTEROID}){
        const int id=site==ASTEROID ? 4 : 0;
        assert(startFormation(42,site,id));
        const int first=unit(0,COMBAT_ROLE);
        assert(restartApproach(42,site,id) && read(INFILTRATION)==1 && read(CREW_COUNT)==12);
        assert(unit(0,COMBAT_ROLE)==first && !restoreCampaign(saveSize(),GALAXY));
        const auto initial=bytes();
        assert(!restartApproach(42,REEF,0) && bytes()==initial);
        checkRestore(initial,false);
        assert(exercise() && read(INFILTRATION)==1 && read(SEED)==43);
        checkRestore(bytes(),false);
        assert(restartBattle(42,site,id) && !read(INFILTRATION) && bytes()[4]!=42);
    }
}
void sightCases(){
    field::Board b{};
    static_cast<field::Grid&>(b)=field::arena;
    for(int& pos:b.positions)pos=-1;
    const int at=b.index(0,0);
    b.positions[0]=at-6;b.positions[12]=at;
    assert(b.rebuild());
    assert(approach::warning(b,at-4) && !approach::warning(b,at-5));
    b.tiles[at-1].cover=LOW_COVER;
    assert(approach::warning(b,at-2) && !approach::warning(b,at-3));
    b.tiles[at-1].cover=HIGH_COVER;
    assert(!approach::warning(b,at-2));
    b.tiles[at-1].cover=OPEN;
    b.positions[0]=at-8;
    assert(b.rebuild() && b.hidden(12) && b.tiles[at-4].visible && !approach::warning(b,at-4));
}
}
int main(){
    sightCases();drills();contactByMovement();contactByAttack();branches();
    std::printf("Approach 18 C++: %d reloaded orders, sight, three layouts and campaign settlement\n",states);
}

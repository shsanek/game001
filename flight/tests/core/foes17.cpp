#include "api.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

// The same state transitions are replayed in Wasm in foes17.mjs.
namespace {
FILE *trace;
int states=0;
using Bytes=std::vector<unsigned char>;
int game(int key){return int(readGame(GAME,0,key));}
int ship(int key){return int(readGame(SHIP,0,key));}
int unit(int id,int key){return int(readGame(UNIT,id,key));}
double fleet(int id,int key){return readGame(FLEET,id,key);}
int pending(){return int(fleet(-1,FLEET_PENDING));}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
void step(int command,int a=0,int b=0){
    const int ok=command==-2 ? startCampaign(a,b) : command==-1 ? voyageAuto() : act(command,a,b,0);
    if(!ok)std::fprintf(stderr,"step %d failed (%d %d %d)\n",states,command,a,b);
    assert(ok==1);
    const auto data=save();
    unsigned hash;
    std::memcpy(&hash,&data[data.size()-4],4);
    std::fprintf(trace,"%d %d %d %u\n",command,a,b,hash);
    const bool port=game(PORT_OPEN);
    start(17,DRILL);
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restoreCampaign(int(data.size()),GALAXY)==data[4] && data==save());
    if(port)assert(act(PORT,1,0,0));
    ++states;
}
void fly(){
    if(ship(PAUSED))step(PAUSE_FLIGHT);
    step(ADVANCE,3600);
}
void firstPort(){
    step(SELECT);
    for(int i=0;i<5 && ship(UNDERWAY);++i)fly();
    assert(game(DOCKED)==0);
}
void beacon(int id,int count){
    assert(fleet(id,FLEET_STRENGTH)==count);
    assert(fleet(id,FLEET_REWARD)>1000);
    assert(fleet(id,FLEET_VISIBLE)==0 && fleet(id,FLEET_SIZE)==-1 && fleet(id,FLEET_X)==-1);
    const int reward=int(fleet(id,FLEET_REWARD));
    step(COURSE,std::lround(1000*fleet(id,FLEET_BEACON_X)),std::lround(1000*fleet(id,FLEET_BEACON_Z)));
    bool warned=false;
    for(int i=0;i<40 && pending()<0;++i){
        if(fleet(id,FLEET_VISIBLE)==1 && fleet(-1,FLEET_TRACK)!=id){
            warned=true;
            step(PURSUE,id);
        }
        fly();
    }
    assert(warned && pending()==id && fleet(id,FLEET_SIZE)==count && fleet(id,FLEET_REWARD)==reward);
}
void observe(int version){
    for(int n=0;n<170&&(game(AUTOMATIC)||game(ROUND)<4);++n){
        const auto data=save();
        if(game(AUTOMATIC)){
            const int cell=game(AUTO_DESTINATION);
            assert(game(AUTO_DESTINATION)==cell && save()==data);
            step(AUTO_STEP,game(ACTIVE));
        }else step(END_TURN,game(ACTIVE));
    }
    assert(game(ROUND)==4 && !game(AUTOMATIC));
    const int actor=game(ACTIVE);
    step(PLAN_ORDER,actor,MOVE);
    assert(save()[4]==version && game(PLANNED_COMMAND)==MOVE);
    step(PLAN_ORDER,actor,-1);
}
void watch(){
    // Both sides use the new kits here. Keep the 8-vs-12, no-loss check.
    step(-2,17,START_COURIERS);
    const auto coords=fleet(7,FLEET_BEACON_X);
    const auto xp=fleet(7,FLEET_REWARD);
    step(-2,17,START_SETTLERS);
    assert(fleet(7,FLEET_BEACON_X)==coords && fleet(7,FLEET_REWARD)==xp);
    beacon(7,8);
    step(INTERCEPT);
    assert(game(UNITS)==24 && game(CREW_COUNT)==12);
    step(-1);
    assert(game(OUTCOME)==VICTORY);
    int earned=0;
    for(int i=0;i<12;++i)earned+=int(readGame(PERSON,i,BATTLE_XP));
    assert(earned>900 && earned<=xp);
    step(RETURN_CREW);
    assert(game(ROSTER_COUNT)==12 && fleet(7,FLEET_RESULT)==VICTORY);
}
void flagship(){
    step(-2,4,START_SETTLERS);
    beacon(9,12);
    step(INTERCEPT);
    assert(game(UNITS)==24 && game(QUEUE_SIZE)==24);
    assert(unit(23,FOE_ROLE)<0 && unit(23,FOE_XP)<0);
    observe(39);
    unsigned roles=0;
    for(int id=12;id<24;++id){
        const int role=unit(id,FOE_ROLE);
        if(role<0)continue;
        assert(role>=RAIDER_GUARD && role<=RAIDER_CAPTAIN && unit(id,FOE_XP)>=150);
        assert(itemInfo(id,MODULE,KIND)>=0 && itemInfo(id,BACKUP,KIND)>=0);
        roles|=1u<<role;
    }
    assert(__builtin_popcount(roles)>=5 && unit(23,FOE_ROLE)>0);
    step(RETREAT,game(ACTIVE));
    step(-1);
    assert(game(OUTCOME)!=ONGOING);
    step(RETURN_CREW);
}
void nest(){
    step(-2,4,START_SETTLERS);
    step(TRAIN_FLIGHT,0);
    firstPort();
    step(DESCEND);
    assert(fleet(7,FLEET_SIZE)==12 && fleet(7,FLEET_KIND8)==SUNCROWN);
    step(PURSUE,7);
    for(int n=0;n<40 && pending()<0;++n)fly();
    assert(pending()==7 && fleet(7,FLEET_REWARD)>1000);
    step(INTERCEPT);
    assert(game(UNITS)==24);
    observe(41);
    assert(unit(20,SPECIES)==SUNCROWN && unit(20,FOE_XP)==175);
    assert(unit(20,AVAILABLE_ACTIONS)&(1<<FOCUSED));
    step(-1);
    assert(game(OUTCOME)!=ONGOING && !game(TROPHIES));
    step(RETURN_CREW);
}
void delivery(){
    step(-2,5,START_SETTLERS);
    firstPort();step(PORT,1);
    const int target=int(readGame(JOB,JOB_DELIVERY,JOB_TARGET))&255;
    step(JOB_ORDER,JOB_ACCEPT,int(readGame(JOB,JOB_DELIVERY,JOB_ID)));
    step(PORT);step(SELECT,target);
    for(int n=0;n<40 && pending()<0;++n)fly();
    assert(pending()==5 && fleet(5,FLEET_SIZE)==2);
    step(INTERCEPT);
    assert(game(UNITS)==18 && unit(18,CELL)==-1);
    while(game(AUTOMATIC))step(AUTO_STEP,game(ACTIVE));
    step(PLAN_ORDER,game(ACTIVE),MOVE);
    assert(save()[4]==40);
    step(PLAN_ORDER,game(ACTIVE),-1);
    step(-1);
    assert(game(OUTCOME)==VICTORY);
    step(RETURN_CREW);
}
}
int main(){
    trace=std::fopen("build/foes17.trace","w");
    assert(trace);
    watch();flagship();nest();delivery();
    std::fclose(trace);
    std::printf("Foes 17: %d reloads, small patrol, 8 and 12 raiders, 12 creatures\n",states);
}

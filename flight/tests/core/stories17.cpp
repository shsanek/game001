#include "economy.h"
#include "jobs.h"
#include "studies.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

// Use real campaign commands. The trace is replayed with the Wasm engine.
// Every checkpoint is restored over an unrelated scenario, including while
// a signed group is held and while a battle has an uncommitted order.
namespace {
using Bytes=std::vector<unsigned char>;
FILE* logFile;
int states=0;
int game(int key){return int(readGame(GAME,0,key));}
int ship(int key){return int(readGame(SHIP,0,key));}
int story(int key,int i=-1){return int(readGame(STORY,i,key));}
int job(int key,int i=-1){return int(readGame(JOB,i,key));}
int fleet(int key,int i=-1){return int(readGame(FLEET,i,key));}
Bytes save(){auto bytes=savePtr();return {bytes,bytes+saveSize()};}
unsigned checksum(const Bytes& data,int trim=0){
    unsigned hash=2166136261u;
    for(int i=0;i<int(data.size())-trim;++i)hash=(hash^data[i])*16777619u;
    return hash;
}
void corrupt(int offset,unsigned value){
    auto good=save(),bad=good;
    const int first=int(good.size())-4*(jobs::Stories::words+studies::School::trainingWords+1);
    std::memcpy(&bad[first+4*offset],&value,4);
    value=checksum(bad,4);
    std::memcpy(bad.data()+bad.size()-4,&value,4);
    std::memcpy(savePtr(),bad.data(),bad.size());
    assert(!restoreCampaign(int(bad.size()),GALAXY) && good==save());
}
void step(int cmd,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=cmd==-2 ? startCampaign(a,b) : cmd==-1 ? voyageAuto() : act(cmd,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"step %d: %d %d %d %d, tick %d, phase %d\n",states,cmd,a,b,c,game(WORLD_TICKS),story(STORY_PHASE));
    assert(ok==expected);
    const auto after=save();
    if(!ok)assert(before==after);
    std::fprintf(logFile,"%d %d %d %d %d %u\n",cmd,a,b,c,ok,checksum(after));
    const bool port=game(PORT_OPEN);
    start(17,DRILL);
    std::memcpy(savePtr(),after.data(),after.size());
    const int version=restoreCampaign(int(after.size()),GALAXY);
    if(version!=after[4] || save()!=after)std::fprintf(stderr,"restore %d at step %d: %d %d %d %d, v%d\n",version,states,cmd,a,b,c,int(after[4]));
    assert(version==after[4] && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++states;
}
void reply(int action,int ok=1){
    const int id=story(STORY_ACTIVE),p=story(STORY_PHASE);
    step(STORY_ORDER,id,p,action,ok);
    if(ok)step(STORY_ORDER,id,p,action,0); // stale submission
}
void battle(bool retreat=false){
    step(INTERCEPT);
    while(game(AUTOMATIC))step(AUTO_STEP,game(ACTIVE));
    if(!game(OUTCOME)){
        step(PLAN_ORDER,game(ACTIVE),MOVE);
        assert(game(PLANNED_COMMAND)==MOVE);
        step(PLAN_ORDER,game(ACTIVE),-1);
        if(retreat)step(RETREAT,game(ACTIVE));
        if(!game(OUTCOME))step(-1);
    }
    assert(game(OUTCOME)==(retreat ? RETREATED : VICTORY));
    step(RETURN_CREW);
}
void fly(){
    for(int i=0;i<100;++i){
        if(fleet(FLEET_PENDING)>=0){
            if(game(GROUND_PLANET)>=0)step(AVOID);
            else battle();
        }
        if(!ship(UNDERWAY)&&game(DESTINATION)<0)return;
        if(ship(PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,3600);
    }
    assert(false);
}
void sail(int id){
    step(SELECT,id);fly();
    assert(game(DOCKED)==id);
}
void arrive(bool retreat=false){
    if(game(PORT_OPEN))step(PORT);
    const int goal=job(JOB_GOAL),type=(goal>>8)&255,id=goal&255;
    assert(goal>=0 && story(STORY_GOAL)==goal);
    if(type==FLEET){
        assert(fleet(FLEET_CONTRACT,id)==0);
        for(int i=0;i<80&&story(STORY_PHASE)==STORY_RIGHT;++i){
            if(fleet(FLEET_PENDING)>=0){battle(retreat && fleet(FLEET_PENDING)==id);continue;}
            if(fleet(FLEET_VISIBLE,id)){
                if(fleet(FLEET_TRACK)!=id)step(PURSUE,id);
            }else if(!ship(UNDERWAY)){
                step(COURSE,int(std::round(readGame(JOB,-1,JOB_X)*1000)),int(std::round(readGame(JOB,-1,JOB_Z)*1000)));
            }
            if(ship(PAUSED))step(PAUSE_FLIGHT);
            step(ADVANCE,2200);
        }
        if(retreat)assert(story(STORY_PHASE,STORY_CONVOY)==STORY_LOST && fleet(FLEET_CONTRACT,id)==-1);
        else assert(story(STORY_PHASE)==STORY_HOME_B && fleet(FLEET_RESULT,id)==VICTORY);
        return;
    }
    if(type==SIGNAL){
        step(COURSE,int(std::round(readGame(JOB,-1,JOB_X)*1000)),int(std::round(readGame(JOB,-1,JOB_Z)*1000)));
        fly();
        assert(story(STORY_PHASE)==STORY_FORK && readGame(SIGNAL,id,INVESTIGATED)==1);
        return;
    }
    if(game(DESTINATION)<0 && game(SYSTEM_ID)!=goal>>16){
        step(TRANSFER,goal>>16);fly();
    }
    const int planet=ground::parent(goal);
    if(game(GROUND_PLANET)<0 && game(DOCKED)!=planet)sail(planet);
    if(ground::satellite(goal)&&game(GROUND_PLANET)<0)step(DESCEND);
    if(game(GROUND_PLANET)>=0 && game(DOCKED)!=ground::town(goal))sail(ground::town(goal));
    step(PORT,1);
    assert(story(STORY_HERE) && job(JOB_ACTION)>0);
}
void buy(int kind){
    const int offer=commerce::firstOffer+kind;
    step(BUY_CARGO,offer,int(readGame(MARKET,offer,BUY_PRICE)),int(readGame(MARKET,offer,STOCK)));
}
void play(int id,int branch,int seed=42){
    step(-2,seed,id==STORY_SALT?START_FOUNDERS:START_SETTLERS);
    if(id==STORY_CONVOY && branch)step(TRAIN_FLIGHT,0,FLIGHT_SERIES);
    sail(0);
    step(STORY_ORDER,id,STORY_NEW,STORY_START,0);
    step(PORT,1);
    const int regular=job(JOB_ID,JOB_DELIVERY);
    step(STORY_ORDER,id,STORY_NEW,STORY_START);
    assert(story(STORY_ACTIVE)==id && save()[4]==41);
    corrupt(-1,41);corrupt(id*jobs::Story::words,99);corrupt(id*jobs::Story::words+1,0xffffffff);
    corrupt(id*jobs::Story::words+2,10000000);corrupt(jobs::Stories::words-1,2);
    step(JOB_ORDER,JOB_ACCEPT,regular,0,0);
    step(STORY_ORDER,(id+1)%STORY_COUNT,STORY_NEW,STORY_START,0);
    reply(STORY_CONTINUE,0);
    reply(STORY_CHOOSE_A,0);
    if(id==STORY_CONVOY&&branch==1)buy(PHYTOGEL);
    if(id==STORY_ECHO)arrive();
    arrive();
    assert(story(STORY_PHASE)==STORY_FORK);
    if(id==STORY_SALT){
        reply(STORY_CHOOSE_B,0);
        buy(CRYOSALT);
    }
    const int uid=story(branch==1 ? STORY_BRANCH_B : STORY_BRANCH_A);
    reply(branch==1 ? STORY_CHOOSE_B : STORY_CHOOSE_A);
    assert(job(JOB_GOAL)==uid);
    if(id==STORY_SALT && branch==1){
        // Selling to the destination market instead of using Orders
        // does not complete the story. Fund a replacement with that sale.
        arrive();
        const int lot=story(STORY_SALT_LOT);
        step(SELL_CARGO,lot,int(readGame(CARGO,lot,SERIAL)));
        assert(job(JOB_GOAL)==story(STORY_FORK_SITE));
        reply(STORY_CONTINUE,0);arrive();
        const int offer=commerce::firstOffer+CRYOSALT;
        const int price=int(readGame(MARKET,offer,BUY_PRICE));
        assert(price>game(CREDITS));
        step(BUY_CARGO,offer,price,int(readGame(MARKET,offer,STOCK)),0);
        // This detour cost four extra paydays. Sell Nia's spare module
        // and buy the replacement. No free inventory or ledger edits.
        const int serial=personItem(2,BACKUP,SERIAL),index=game(CARGO_COUNT);
        step(STOW_ITEM,2,BACKUP,serial);step(SELL_CARGO,index,serial);
        buy(CRYOSALT);
    }
    reply(STORY_CONTINUE,0);
    arrive();
    if(id==STORY_CONVOY){
        if(!branch){
            reply(STORY_CONTINUE);
            assert(story(STORY_PHASE)==STORY_HOME_A);
        }
        arrive();
    }
    const int reward=game(REWARDS),sales=game(SALES),pay=story(STORY_PAY),old=story(STORY_ACTIVE);
    const int relation=job(JOB_RELATIONS);
    assert(pay>0 && old==id);
    if(id==STORY_SHAFT&&branch!=1){
        reply(STORY_CONTINUE,0);
        reply(STORY_AUDIO_1+(story(STORY_AUDIO)+(branch==2))%3);
    }else reply(STORY_CONTINUE);
    assert(story(STORY_ACTIVE)==-1 && job(JOB_GOAL)<0);
    assert(story(STORY_PHASE,id)==(branch==0 ? STORY_END_A : branch==1 ? STORY_END_B : STORY_WRONG));
    assert(game(REWARDS)==reward+(branch==2?0:pay));
    assert(job(JOB_RELATIONS)-relation==story(STORY_CHANGE,id));
    if(id==STORY_SALT){
        assert(game(SALES)>sales && game(SALES)==sales+story(STORY_RESALE,id));
        assert(story(STORY_SALT_LOT,id)==-1);
    }
    if(id==STORY_CONVOY&&branch)assert(fleet(FLEET_CONTRACT,uid&255)==-1);
    step(STORY_ORDER,id,STORY_NEW,STORY_START,0);
    const int earned=game(REWARDS)-reward;
    const int ordinary=job(JOB_ID,JOB_DELIVERY);
    step(JOB_ORDER,JOB_ACCEPT,ordinary);
    step(STORY_ORDER,(id+1)%STORY_COUNT,STORY_NEW,STORY_START,0);
    step(JOB_ORDER,JOB_CANCEL,ordinary);
    assert(story(STORY_FINISHED,id)>0);
    std::printf("story %d branch %d, day %d, +%d cr., sale %d\n",id,branch,game(WORLD_DAY),earned,game(SALES)-sales);
}
}
int main(){
    logFile=std::fopen("build/stories17.trace","w");assert(logFile);
    for(int i=0;i<jobs::Stories::classicCount;i++)for(int j=0;j<(i==STORY_SHAFT?3:2);j++)play(i,j);
    step(-2,42,START_SETTLERS);sail(0);step(PORT,1);
    step(STORY_ORDER,STORY_CONVOY,STORY_NEW,STORY_START);
    arrive();reply(STORY_CHOOSE_B);arrive(true);
    assert(!game(REWARDS) && story(STORY_ACTIVE)==-1);
    step(-2,42,START_FOUNDERS);sail(0);step(PORT,1);
    step(STORY_ORDER,STORY_CONVOY,STORY_NEW,STORY_START);
    arrive();reply(STORY_CHOOSE_B);
    const int group=job(JOB_GOAL)&255;
    reply(STORY_GIVE_UP);
    assert(fleet(FLEET_CONTRACT,group)==-1 && !game(REWARDS));
    for(int id=1;id<STORY_COUNT;id++){
        step(STORY_ORDER,id,STORY_NEW,STORY_START);
        reply(STORY_GIVE_UP);
    }
    for(int id=0;id<STORY_COUNT;id++)assert(story(STORY_PHASE,id)==STORY_CANCELLED);
    std::fclose(logFile);
    std::printf("Story17 native: %d states\n",states);
}

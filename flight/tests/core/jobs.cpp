#include "jobs.h"
#include "workshop.h"
#include "studies.h"
#include "hull.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* out;
int checkpoints=0;
double info(int key){return readGame(GAME,0,key);}
double job(int key,int i=-1){return readGame(JOB,i,key);}
void send(int command,int a=0,int b=0){assert(act(command,a,b,0)==1);}
void order(int action,int id){send(JOB_ORDER,action,id);}
Bytes save(){
    auto data=savePtr();
    return {data,data+saveSize()};
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void checkpoint(){
    auto data=save();
    assert(std::fwrite(data.data(),1,data.size(),out)==data.size());
    start(16,DRILL);
    assert(load(data) && save()==data && !info(PORT_OPEN));
    ++checkpoints;
}
void reject(int action,int id){
    auto before=save();
    assert(!act(JOB_ORDER,action,id,0) && save()==before);
}
void formulas(){
    roster::Company crew{};
    for(int rank:{1,3,6,11,33}){
        crew.count=20;
        for(int i=0;i<20;i++)crew.members[i].level=i<12 ? rank : 1;
        int s=jobs::strength(crew);
        assert(s==12*(10+2*(rank-1)));
        assert(std::abs(jobs::scale(s)-jobs::clamp(.94*std::pow(s*.01,.89),.75,5))<1.e-12);
    }
    crew.members[0].level=1;
    crew.members[19].level=33;
    assert(jobs::strength(crew)==888 && jobs::scale(888)==5);
    crew.count=2;assert(jobs::strength(crew)==20 && jobs::scale(20)==.75);
    for(double d:{.70,.85,1.,1.05,1.15,1.35})
        assert(std::abs(jobs::power(d,130)-std::pow(d,1.3))<1.e-12);
    for(int r:{-8000,-1,0,500,720,1050,3900,6000})
        assert(std::abs(jobs::famePay(r)-jobs::clamp(std::pow(.003*(r<0 ? 0 : r),.39),1.35,2.7))<1.e-12);
    assert(jobs::budget(100,1,1,0)==85 && jobs::budget(100,1,1,1)==100 &&
           std::abs(jobs::budget(100,1,1,2)-115)<1.e-12);
}
void corrupt(){
    const auto original=save();
    auto data=original;
    // Forge a second open copy in the issuer's current-day slot and repair
    // the outer checksum. The nested ledger must independently reject it.
    constexpr int cluster=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    constexpr int activities=workshop::Queue::words+studies::School::words+hull::wireWords;
    auto offset=data.size()-4*(1+cluster+activities+jobs::Board::words)+4*(1+jobs::towns);
    assert(data[offset]==255);
    for(int i=0;i<4;i++)data[offset+i]=0;
    unsigned checksum=2166136261u;
    for(unsigned i=0;i<data.size()-4;i++)checksum=(checksum^data[i])*16777619u;
    for(int i=0;i<4;i++)data[data.size()-4+i]=static_cast<unsigned char>(checksum>>(8*i));
    assert(!load(data) && save()==original);
}
void dock(){
    start(42,GALAXY);
    send(SELECT,0);send(ADVANCE,250);send(PORT,1);
}
void hunt(){
    dock();
    int id=int(job(JOB_ID,JOB_HUNT));
    assert(id==1 && job(JOB_TOTAL,0)==441 && job(JOB_ADVANCE,0)==110 && job(JOB_SIZE,0)==1);
    assert(job(JOB_TARGET,0)==readGame(FLEET,0,UID) && job(JOB_CLIENT,0)==readGame(TILE,0,UID));
    const auto initial=info(CREDITS),rate=job(JOB_BUDGET,0);
    order(JOB_ACCEPT,id);
    reject(JOB_MORE,id);reject(JOB_ACCEPT,id);reject(JOB_CLAIM,id);reject(JOB_ACCEPT,id+1);
    assert(info(CREDITS)==initial+110 && job(JOB_ID,1)==2);
    for(int i=0;i<3;i++)send(HIRE,i);
    assert(job(JOB_STRENGTH)==60 && job(JOB_SIGNED_STRENGTH)==30 && job(JOB_BUDGET)==rate);
    assert(info(HIRING)==355 && info(CREDITS)==2155);
    checkpoint();
    corrupt();
    reject(JOB_CANCEL,id);
    assert(job(JOB_X)!=readGame(FLEET,0,FLEET_X) && !readGame(FLEET,0,FLEET_VISIBLE));
    send(COURSE,int(std::round(1000*job(JOB_X))),int(std::round(1000*job(JOB_Z))));
    send(ADVANCE,3600);
    assert(info(WORLD_TICKS)==502 && job(JOB_X)==readGame(FLEET,0,FLEET_X));
    checkpoint();
    send(PURSUE,0);send(PAUSE_FLIGHT);send(ADVANCE,3600);
    assert(info(WORLD_TICKS)==528 && readGame(FLEET,-1,FLEET_PENDING)==0);
    checkpoint();
    send(INTERCEPT);
    assert(info(TILES)==609 && info(SITE)==DECK);
    checkpoint();
    auto battle=save();
    assert(voyageAuto() && info(OUTCOME)==VICTORY);
    checkpoint();
    send(RETURN_CREW);
    assert(job(JOB_RETURNING) && job(JOB_RENOWN)==5 && info(REWARDS)==110);
    checkpoint();
    send(SELECT,0);send(PAUSE_FLIGHT);send(ADVANCE,600);send(PORT,1);
    assert(job(JOB_ACTION)==JOB_CLAIM);
    checkpoint();send(PORT,1);
    order(JOB_CLAIM,id);reject(JOB_CLAIM,id);reject(JOB_ACCEPT,id);
    assert(job(JOB_ID)<0 && info(REWARDS)==441 && info(CREDITS)==2486);
    assert(job(JOB_RENOWN)==30 && job(JOB_RELATIONS)==60);
    assert(readGame(FLEET,0,FLEET_CONTRACT)<0);
    std::printf("11A: cash %.0f + 110 - %.0f + 331 = %.0f, food %.0f, kits %.2f, meds %.0f, ammo %.0f, cargo %.0f, payroll %.0f\n",
                initial,info(HIRING),info(CREDITS),info(PROVISIONS),info(REPAIR_KITS),info(MEDICINE),info(AMMUNITION),info(CARGO_COUNT),info(PAYROLL));
    checkpoint();send(PORT,1);reject(JOB_CLAIM,id);
    assert(load(battle));
    send(RETREAT,int(info(ACTIVE)));assert(voyageAuto());
    assert(info(OUTCOME)==RETREATED);
    send(RETURN_CREW);
    assert(job(JOB_ID)<0 && job(JOB_RENOWN)==-90 && info(REWARDS)==110);
    assert(job(JOB_EVENT,0)==JOB_FAILED);
    checkpoint();
}
void delivery(){
    dock();order(JOB_ACCEPT,2);reject(JOB_CLAIM,2);
    checkpoint();
    send(SELECT,2);send(ADVANCE,300);send(PORT,1);
    assert(job(JOB_ACTION)==JOB_CLAIM);
    order(JOB_CLAIM,2);reject(JOB_CLAIM,2);
    assert(job(JOB_RENOWN)==25 && info(REWARDS)==128 && job(JOB_RELATIONS)==50);
    checkpoint();
}
void negotiations(){
    dock();order(JOB_DECLINE,1);reject(JOB_ACCEPT,1);
    assert(job(JOB_RENOWN)==0 && job(JOB_RELATIONS)==50);
    order(JOB_MORE,2);order(JOB_EARLY,2);
    assert(info(REWARDS)==0);
    checkpoint();send(PORT,1);
    if(job(JOB_ID,1)>0)order(JOB_MORE,2);
    assert(job(JOB_ID,1)<0);
    order(JOB_ACCEPT,3);const auto paid=info(REWARDS);
    order(JOB_CANCEL,3);reject(JOB_CANCEL,3);reject(JOB_ACCEPT,3);
    assert(job(JOB_RENOWN)==-100 && job(JOB_RELATIONS)<40 && paid>0 && info(REWARDS)==paid);
    checkpoint();
    send(CAMP);send(ADVANCE,3600);send(ADVANCE,2700);send(PORT,1);
    assert(job(JOB_ID,0)>3 && job(JOB_FAME_PAY,0)==1.35);
    reject(JOB_ACCEPT,1);
    checkpoint();
}
}
int main(){
    formulas();
    out=std::fopen("build/jobs.snapshots","wb");
    assert(out);
    hunt();delivery();negotiations();
    std::fclose(out);
    std::printf("11A: %d native checkpoints, reserve, signed terms, payout, defeat, daily refresh OK\n",checkpoints);
}

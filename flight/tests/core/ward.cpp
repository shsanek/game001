#include "economy.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* logbook;
int steps=0;
bool held=false;
int read(int key){return int(readGame(GAME,0,key));}
int person(int slot,int key=PERSON_ID){return int(readGame(PERSON,slot,key));}
int info(int id,int key){return int(readGame(WARD,id,key));}
int job(int key){return int(std::round(1000*readGame(JOB,-1,key)));}
Bytes save(){auto bytes=savePtr();return {bytes,bytes+saveSize()};}
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=command==-1 ? voyageAuto() : act(command,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"step %d failed (%d %d %d %d)\n",steps,command,a,b,c);
    assert(ok==expected);
    if(ok && command==DIALOGUE)held=a;
    const auto after=save();
    if(!ok)assert(after==before);
    unsigned hash=2166136261u;
    for(auto byte:after)hash=(hash^byte)*16777619u;
    std::fprintf(logbook,"%d %d %d %d %d %u\n",command,a,b,c,ok,hash);
    const bool port=read(PORT_OPEN);
    start(7,DRILL);
    std::memcpy(savePtr(),after.data(),after.size());
    assert(restore(int(after.size())) && save()==after);
    if(port)assert(act(PORT,1,0,0));
    if(held)assert(act(DIALOGUE,1,0,0));
    ++steps;
}
void refuse(int cmd,int a=0,int b=0,int c=0){step(cmd,a,b,c,0);}

// Test a shortage at the real hourly pass. Neither reserve order nor
// having a bed may change which injuries consume the last supply.
void treatment(){
    using namespace economy;
    for(int level:{0,1})for(int stock=0;stock<=4;++stock){
        Company crew{};
        auto die=[](int){return 1;};
        crew.reset(FOUNDERS,die,false);
        auto& first=crew.members[0];
        auto& second=crew.members[1];
        auto& third=crew.members[2];
        first.hp=second.hp=third.hp=10;
        first.injuries.mask=3;
        first.injuries.days[0]=first.injuries.days[1]=2;
        second.injuries.mask=injury::bit(ARM_BREAK)|injury::bit(LIMP);
        second.injuries.days[ARM_BREAK]=1;
        ward::Ward room{};
        assert(room.command(1,0,0,crew,level) && room.command(2,1,0,crew,level));
        assert(crew.swap(0,1) && room.valid(crew,level));
        assert(room.read(0,WARD_NEED,crew,level,stock)==2);
        assert(room.read(0,WARD_COVERED,crew,level,stock)==minimum(stock,2));
        assert(room.read(1,WARD_COVERED,crew,level,stock)==(stock>=3));
        Account bank{};
        Stores stores{};
        stores.medicine=stock;
        bank.hour(crew,stores,Activity::Travel,true,room,level);
        assert(first.hp==11 && second.hp==11+level && third.hp==11+level);
        assert(first.injuries.days[0]==2-(stock>=1) && first.injuries.days[1]==2-(stock>=2));
        assert(second.injuries.days[0]==(stock<3) && second.injuries.has(LIMP));
        assert(bank.medicineUsed==minimum(stock,3) && stores.medicine==stock-bank.medicineUsed);
        bank.hour(crew,stores,Activity::Camp,false,room,level);
        assert(first.hp==13 && second.hp==13+2*level && bank.medicineUsed==minimum(stock,3));
        second.hp=second.value(HEALTH);
        room.prune(crew);
        assert((room.find(1)==-1)==(stock>=3));
        assert(room.valid(crew,level));
        if(stock>=3)assert(!room.command(1,0,0,crew,level)); // permanent only
    }
}
void transfer(){
    for(int mode:{CAMPAIGN,TACTICAL,DRILL,ORBIT}){
        start(42,mode);
        assert(!act(BERTH,0,0,0) && info(-1,WARD_BEDS)==-1);
    }
    roster::Company crew{};
    auto die=[](int){return 1;};
    crew.reset(VOYAGE,die,true);
    ward::Ward room{};
    assert(room.command(11,1,0,crew,1));
    auto nextRoom=room;
    auto nextCrew=crew;
    assert(nextCrew.swap(11,19) && nextRoom.valid(nextCrew,1));
    assert(nextRoom.bonus(11,1)==1 && !nextRoom.bonus(19,1) && !nextRoom.bonus(11,0));
    assert(nextCrew.release(19) && !nextRoom.valid(nextCrew,1));
    nextRoom.prune(nextCrew);
    assert(nextCrew.enlist(INTERN,0,die) && nextCrew.at(19).id==20);
    assert(nextRoom.find(11)==-1 && !nextRoom.bonus(20,1) && nextRoom.valid(nextCrew,1));
    assert(room.find(11)==1 && room.valid(crew,1));
}
void mission(){
    start(42,GALAXY);
    assert(info(-1,WARD_BEDS)==2 && info(-1,WARD_BONUS)==1);
    assert(info(-1,WARD_TRAVEL)==1 && info(-1,WARD_CAMP)==2);
    assert(info(-1,WARD_FIT_TRAVEL)==2 && info(-1,WARD_FIT_CAMP)==3);
    assert(info(-1,WARD_ELIGIBLE)==-1 && info(3,WARD_NEED)==-1 && info(1,999)==-1);
    refuse(BERTH);refuse(BERTH,-1);refuse(INSTALL,INFIRMARY);
    step(SELECT);step(ADVANCE,250);step(PORT,1);
    step(JOB_ORDER,JOB_ACCEPT,1);
    for(int i=0;i<6;++i)step(HIRE,i);
    step(PORT);step(COURSE,job(JOB_X),job(JOB_Z));
    step(ADVANCE,3600);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(INTERCEPT);step(-1);step(RETURN_CREW);refuse(RETURN_CREW);
    assert(person(4,HP)==28 && person(4,MAX_HP)==53 && injuryInfo(4,0,DAYS_LEFT)==3);
    assert(info(4,WARD_NEED)==1 && info(4,WARD_COVERED)==1 && info(4,WARD_ELIGIBLE)==1);
    refuse(BERTH,4,-1);refuse(BERTH,4,-2);refuse(BERTH,4,2);refuse(BERTH,4,0,1);
    step(DIALOGUE,1);step(BERTH,4,0);refuse(BERTH,4,0);
    assert(info(0,WARD_PATIENT)==4 && info(4,WARD_BED)==0 && !info(4,WARD_EXTRA));
    step(BERTH,4,1);assert(info(0,WARD_PATIENT)==-1 && info(1,WARD_PATIENT)==4);
    step(BERTH,4,-1);step(BERTH,4,1);refuse(ADVANCE,1);step(DIALOGUE);
    step(SELECT);step(PAUSE_FLIGHT);step(ADVANCE,600);step(PORT,1);
    assert(person(4,HP)==30 && injuryInfo(4,0,DAYS_LEFT)==3 && read(MEDICINE)==20);
    step(JOB_ORDER,JOB_CLAIM,1);
    assert(read(REWARDS)==441 && read(CREDITS)==2136);
    step(DIALOGUE,1);step(INSTALL,INFIRMARY);refuse(INSTALL,INFIRMARY);
    assert(read(CREDITS)==1836 && read(OUTLAY)==300 && info(4,WARD_EXTRA)==1);
    assert(person(4,HP)==30 && injuryInfo(4,0,DAYS_LEFT)==3 && read(CARE_DUE)==1);
    step(BERTH,4,0);step(BERTH,4,1);step(DIALOGUE);step(PORT);
    step(CAMP);step(ADVANCE,184);assert(person(4,HP)==30);
    step(ADVANCE,1);assert(person(4,HP)==33);
    step(ADVANCE,3600);step(ADVANCE,2515);
    assert(person(4,HP)==53 && injuryInfo(4,0,DAYS_LEFT)==2 && read(MEDICINE)==19);
    assert(info(4,WARD_BED)==1 && info(4,WARD_ELIGIBLE));
    step(PORT,1);for(int i=0;i<4;++i)step(HIRE,i);
    step(PORT);step(REORDER,4,12);step(BERTH,4,-1);step(BERTH,4,1);
    assert(person(12)==4 && person(4)==12 && info(4,WARD_BED)==1 && !info(12,WARD_EXTRA));
    step(TRANSFER,1);step(PAUSE_FLIGHT);step(ADVANCE,100);
    step(ADVANCE,3600);step(SELECT,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(PAUSE_FLIGHT);step(ADVANCE,3600);
    auto stopped=[](){
        assert(read(WORLD_TICKS)==8149 && info(4,WARD_BED)==1 && read(MEDICINE)==19);
        refuse(BERTH,4,-1);refuse(ADVANCE,1);
    };
    stopped();step(INTERCEPT);stopped();step(-1);stopped();step(RETURN_CREW);
    assert(person(4)==12 && person(4,HP)==36 && info(4,WARD_BED)==1);
    refuse(BERTH,12,1);step(BERTH,12,0);refuse(BERTH,4,0);
    step(REORDER,4,12);step(TRANSFER,0);step(PAUSE_FLIGHT);
    step(ADVANCE,250);step(PAUSE_FLIGHT,1);refuse(ADVANCE,1);
    assert(person(12,HP)==36 && info(0,WARD_PATIENT)==12 && info(1,WARD_PATIENT)==4);
    step(PAUSE_FLIGHT);step(ADVANCE,1);assert(person(12,HP)==38);
    step(ADVANCE,3600);step(SELECT);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(person(12,HP)==52 && info(12,WARD_BED)==-1 && info(4,WARD_BED)==1);
    for(int i=0;i<2;++i){
        step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);
        assert(read(MEDICINE)==18-i && read(CARE_DUE)==1-i);
    }
    assert(read(MEDICINE_USED)==3 && info(4,WARD_BED)==-1 && !info(4,WARD_ELIGIBLE));
}
}
int main(){
    treatment();transfer();
    logbook=std::fopen("build/ward.txt","w");assert(logbook);
    mission();
    std::fclose(logbook);
    std::printf("13B: %d C++ restores, contract, beds, health, shortages, reserve, transfer and two encounters OK\n",steps);
}

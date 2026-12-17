#include "hull.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <set>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* logbook;
int steps=0,bad=0;
bool held=false;
int get(int key){return int(readGame(GAME,0,key));}
int ship(int key,int id=-1){return int(readGame(HULL,id,key));}
int person(int slot,int key=PERSON_ID){return int(readGame(PERSON,slot,key));}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
unsigned digest(const Bytes& bytes,int skip=0){
    unsigned hash=2166136261u;
    for(int i=0;i<int(bytes.size())-skip;++i)hash=(hash^bytes[i])*16777619u;
    return hash;
}
void corrupt(int offset,int value){
    auto before=save(),forged=before;
    std::memcpy(forged.data()+offset,&value,4);
    unsigned hash=digest(forged,4);
    std::memcpy(forged.data()+forged.size()-4,&hash,4);
    assert(!load(forged) && save()==before);
    ++bad;
}
int vessel(){
    constexpr int chartWords=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    return saveSize()-4*(1+chartWords+hull::wireWords);
}
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=command==-1 ? voyageAuto() : act(command,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"step %d failed (%d %d %d %d)\n",steps,command,a,b,c);
    assert(ok==expected);
    if(ok && command==DIALOGUE)held=a;
    const auto after=save();
    if(!ok)assert(after==before);
    std::fprintf(logbook,"%d %d %d %d %d %u\n",command,a,b,c,ok,digest(after));
    const bool port=get(PORT_OPEN);
    start(7,DRILL);
    assert(load(after) && save()==after);
    if(port)assert(act(PORT,1,0,0));
    if(held)assert(act(DIALOGUE,1,0,0));
    ++steps;
    assert(get(ROSTER_COUNT)+ship(HULL_FREE)==get(ROSTER_LIMIT));
    assert(get(CREDITS)==get(INITIAL_FUNDS)+get(REWARDS)+get(SALES)-get(HIRING)-get(OUTLAY)-get(PAYROLL));
    assert(get(CREW_COUNT)<=get(BATTLE_LIMIT) && get(BATTLE_LIMIT)==12);
    int payroll=0;
    std::set<int> ids;
    for(int i=0;i<get(ROSTER_COUNT);++i){
        assert(ids.insert(person(i)).second);
        payroll+=person(i,WAGE);
    }
    assert(payroll==get(DAILY_PAY));
}
void reject(int cmd,int a=0,int b=0,int c=0){step(cmd,a,b,c,0);}
void boundary(){
    for(int mode:{CAMPAIGN,TACTICAL,DRILL,ORBIT}){
        start(42,mode);
        assert(!act(INSTALL,QUARTERS,0,0) && ship(HULL_ID)==-1);
    }
    roster::Company crew{};
    economy::Account bank{};
    hull::Vessel original{},ship{};
    crew.reset(FOUNDERS,[](int){return 1;},false);
    crew.origin=VOYAGE;
    bank.pay(economy::initialFunds-119);
    assert(!ship.install(QUARTERS,crew,bank,true,false) && bank.credits==119 && !ship.spent);
    assert(bank.reward(1) && ship.install(QUARTERS,crew,bank,true,false));
    assert(!bank.credits && ship.spent==120 && bank.outlay==120 && ship.valid(crew,bank));
    assert(!ship.install(QUARTERS,crew,bank,true,false));
    while(crew.count<24){
        assert(original.fits(crew)==(crew.count<=20));
        assert(crew.enlist(INTERN,0,[](int){return 1;}));
    }
    assert(!crew.enlist(INTERN,0,[](int){return 1;}));
    assert(!original.fits(crew) && ship.fits(crew) && crew.deployed()==12);
    for(int i=0;i<4;i++)assert(crew.release(0));
    assert(original.fits(crew) && crew.at(19).id==23);
    assert(bank.reward(300) && ship.install(INFIRMARY,crew,bank,true,false));
    assert(ship.has(INFIRMARY) && ship.valid(crew,bank) && bank.outlay==420 && !bank.credits);
}
void campaign(){
    start(42,GALAXY);
    assert(ship(HULL_ID)==VESPER && ship(HULL_BASE)==20 && ship(HULL_FREE)==17);
    assert(ship(MODULE_CAPACITY,QUARTERS)==24 && ship(MODULE_PRICE,QUARTERS)==120);
    assert(ship(MODULE_BLOCK,QUARTERS)==MODULE_PORT && ship(MODULE_BLOCK,HULL_MODULES)==-1);
    assert(ship(MODULE_PRICE,INFIRMARY)==300 && ship(MODULE_CAPACITY,INFIRMARY)==20);
    reject(INSTALL);step(SELECT,0);step(ADVANCE,250);reject(INSTALL);step(PORT,1);
    reject(INSTALL,-1);reject(INSTALL,HULL_MODULES);reject(INSTALL,QUARTERS,1);reject(INSTALL,QUARTERS,0,1);
    step(JOB_ORDER,JOB_ACCEPT,1);
    for(int day=0;day<3;++day){
        if(day)step(PORT,1);
        for(int i=0;i<(day==2?3:7);++i)step(HIRE,i);
        if(day==2)break;
        step(PORT);
        if(!day){
            // Collect the ordinary contract before payroll. This run can
            // afford four more applicants, with 22 credits left over.
            const auto goal=[](int key){return int(std::round(readGame(JOB,-1,key)*1000));};
            step(COURSE,goal(JOB_X),goal(JOB_Z));step(ADVANCE,3600);step(PAUSE_FLIGHT);step(ADVANCE,3600);
            step(INTERCEPT);step(-1);step(RETURN_CREW);
            step(SELECT,0);step(PAUSE_FLIGHT);step(ADVANCE,600);step(PORT,1);
            step(JOB_ORDER,JOB_CLAIM,1);step(PORT);
        }
        step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);
    }
    assert(get(ROSTER_COUNT)==20 && get(CREW_COUNT)==12 && get(CREDITS)==587);
    assert(!readGame(APPLICANT,3,CAN_BUY));reject(HIRE,3);
    step(DIALOGUE,1);step(STUDY,0);step(CRAFT,CRAFT_CELL,-1);
    const int preview=ship(MODULE_BALANCE,QUARTERS);
    assert(ship(MODULE_BLOCK,QUARTERS)==MODULE_READY && preview==467);
    step(INSTALL,QUARTERS);
    assert(get(ROSTER_LIMIT)==24 && ship(HULL_FREE)==4 && ship(MODULE_INSTALLED,QUARTERS)==1);
    assert(get(CREDITS)==preview && get(OUTLAY)==120 && ship(HULL_SPENT)==120);
    assert(ship(MODULE_BLOCK,QUARTERS)==MODULE_FITTED && readGame(APPLICANT,3,CAN_BUY));
    reject(INSTALL);reject(HIRE,3);step(DIALOGUE);
    for(int i=3;i<7;++i)step(HIRE,i);
    assert(get(ROSTER_COUNT)==24 && get(CREW_COUNT)==12 && get(FOOD_RATE)==48 && !ship(HULL_FREE));
    assert(get(CREDITS)==22 && get(DAILY_PAY)==210 && ship(MODULE_BLOCK,INFIRMARY)==MODULE_FUNDS);
    reject(INSTALL,INFIRMARY);reject(HIRE,0);
    step(PORT);reject(REORDER,0,24);
    for(int i=1;i<24;++i)step(STUDY,i);
    const auto lastGear=personItem(23,MODULE,SERIAL);
    step(REORDER,0,23);
    assert(person(23)==0 && person(0)==23 && personItem(0,MODULE,SERIAL)==lastGear);
    assert(save()[4]==35);
    const int h=vessel(),ext=h+4*(hull::Vessel::words+ward::Ward::words);
    corrupt(20,20);corrupt(20,25);corrupt(h,HULL_COUNT);corrupt(h+4,0);corrupt(h+4,8);corrupt(h+8,119);
    corrupt(ext,1);corrupt(ext+4,23);
    step(TRANSFER,1);reject(INSTALL);step(PAUSE_FLIGHT);step(ADVANCE,180);
    assert(readGame(WORKSHOP,CRAFT_CELL,CRAFT_COMPLETED)==1);
    for(int i=0;i<24;++i)assert(readGame(STUDIES,i,STUDY_KNOWN)==1);
    step(ADVANCE,3600);step(SELECT,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(PAUSE_FLIGHT);step(ADVANCE,3600);reject(INSTALL,INFIRMARY);
    int reserve[12];
    for(int i=12;i<24;i++)reserve[i-12]=person(i,XP);
    step(INTERCEPT);assert(save()[4]==36 && get(CREW_COUNT)==12 && get(ROSTER_COUNT)==24);
    reject(INSTALL,INFIRMARY);corrupt(vessel()+4,0);step(-1);
    for(int i=12;i<24;i++)assert(person(i,XP)==reserve[i-12]);
    step(RETURN_CREW);reject(RETURN_CREW);
    assert(get(ROSTER_LIMIT)==24 && ship(HULL_SPENT)==120 && person(get(ROSTER_COUNT)-1)==0);
}
}
int main(){
    boundary();
    logbook=std::fopen("build/hull.txt","w");assert(logbook);
    campaign();std::fclose(logbook);
    std::printf("13A: %d C++ restores, 12+12, boarding, training, budget, %d corrupt snapshots rejected\n",steps,bad);
}

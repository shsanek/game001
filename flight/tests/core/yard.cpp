#include "hull.h"
#include "studies.h"
#include "jobs.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* tape;
int steps=0,deals=0,invalid=0;
bool held=false;
int get(int key){return int(readGame(GAME,0,key));}
int person(int slot,int key=PERSON_ID){return int(readGame(PERSON,slot,key));}
int current(){return int(readGame(HULL,-1,HULL_ID));}
int yard(int id,int key){return int(readGame(YARD,id,key));}
int job(int key,int id=-1){return int(readGame(JOB,id,key));}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
unsigned digest(const Bytes& data,int skip=0){
    unsigned hash=2166136261u;
    for(int i=0;i<int(data.size())-skip;++i)hash=(hash^data[i])*16777619u;
    return hash;
}
bool load(Bytes data){
    const auto hash=digest(data,4);
    std::memcpy(data.data()+data.size()-4,&hash,4);
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
int vessel(){
    constexpr int chartWords=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    return saveSize()-4*(1+chartWords+hull::wireWords);
}
void corrupt(int offset,int value){
    auto before=save(),forged=before;
    std::memcpy(forged.data()+offset,&value,4);
    assert(!load(forged) && save()==before);
    ++invalid;
}
// Down-convert an untraded campaign to the 24-seat v23/v24 payload.
// Reloading must recover the same crew, installations and assignments.
void migration(){
    const auto current=save();
    auto before=current,old=before;
    assert(!yard(-1,YARD_SERIAL) && !held && !get(PORT_OPEN));
    constexpr int oldSeats=24;
    const int h=vessel(),end=h+4*hull::wireWords;
    old.erase(old.begin()+end-4*(roster::Company::extraWords-roster::Roster<oldSeats>::extraWords),old.begin()+end);
    old.erase(old.begin()+h+4*hull::Vessel::legacyWords,old.begin()+h+4*hull::Vessel::words);
    old.erase(old.begin()+h-4*(studies::School::seats-oldSeats)*(2+STUDY_COUNT),old.begin()+h);
    // These applicants joined in board order. The v25/26 identity is
    // therefore identical when the v35/36 recruitment extension is removed.
    for(int i=0;i<get(ROSTER_COUNT);++i)assert(person(i,PROFILE_ID)==person(i));
    const int ledger=h-4*(studies::School::words+workshop::Queue::words+jobs::Board::words+economy::Account::words);
    const int begin=ledger-4*(2+roster::storageCapacity);
    before.erase(before.begin()+begin,before.begin()+ledger);
    old.erase(old.begin()+begin,old.begin()+ledger);
    before[4]-=10;
    const auto hash=digest(before,4);
    std::memcpy(before.data()+before.size()-4,&hash,4);
    old[4]-=12;
    start(10,DRILL);
    assert(load(old) && save()==before);
    assert(load(current) && save()==current);
}
void step(int cmd,int a=0,int b=0,int c=0,int expect=1){
    const auto before=save();
    if(cmd==-2){start(a,GALAXY);held=false;}
    const int ok=cmd==-2 ? 1 : cmd==-1 ? voyageAuto() : act(cmd,a,b,c);
    if(ok!=expect)std::fprintf(stderr,"step %d failed (%d %d %d %d) tick %d\n",steps,cmd,a,b,c,get(WORLD_TICKS));
    assert(ok==expect);
    if(ok && cmd==DIALOGUE)held=a;
    const auto after=save();
    if(!ok)assert(after==before);
    std::fprintf(tape,"%d %d %d %d %d %u\n",cmd,a,b,c,ok,digest(after));
    const bool port=get(PORT_OPEN);
    start(7,DRILL);
    assert(load(after) && save()==after && !get(PORT_OPEN));
    if(port)assert(act(PORT,1,0,0));
    if(held)assert(act(DIALOGUE,1,0,0));
    assert(get(ROSTER_COUNT)+yard(current(),YARD_FREE)==get(ROSTER_LIMIT));
    assert(get(CREDITS)==get(INITIAL_FUNDS)+get(REWARDS)+get(SALES)-get(HIRING)-get(OUTLAY)-get(PAYROLL));
    assert(get(CREW_COUNT)<=12 && get(BATTLE_LIMIT)==12);
    ++steps;
}
void refuse(int cmd,int a=0,int b=0,int c=0){step(cmd,a,b,c,0);}
void buy(int id){
    const auto before=save();
    const int from=current(),serial=yard(id,YARD_SERIAL),room=yard(id,YARD_CAPACITY);
    const int cost=yard(id,YARD_COST),credit=yard(id,YARD_CREDIT),cash=yard(id,YARD_BALANCE);
    const int price=yard(id,YARD_PRICE),capacity=get(ROSTER_LIMIT);
    const int paid=yard(-1,YARD_SPENT),earned=yard(-1,YARD_EARNED);
    assert(credit==yard(from,YARD_VALUE) && !yard(id,YARD_DEBT));
    assert(cost==price-credit && cash==get(CREDITS)-cost && yard(id,YARD_BLOCK)==YARD_READY);
    step(BUY_HULL,id,serial);
    assert(current()==id && yard(-1,YARD_SERIAL)==serial+1 && yard(id,YARD_BLOCK)==YARD_OWNED);
    assert(get(ROSTER_LIMIT)==room && get(CREDITS)==cash);
    assert(yard(-1,YARD_SPENT)==paid+price && yard(-1,YARD_EARNED)==earned+credit);
    // Compare every persisted word except checksum. Only capacity, cash,
    // sales, purchases, hull kind and one trade counter should change.
    const auto after=save();
    assert(before.size()==after.size());
    std::vector<int> changes;
    for(int i=0;i<int(after.size())-4;i+=4){
        int x,y;
        std::memcpy(&x,before.data()+i,4);
        std::memcpy(&y,after.data()+i,4);
        if(x!=y)changes.push_back(y-x);
    }
    const std::vector<int> expected{room-capacity,-cost,credit,price,id-from,1};
    assert(changes==expected);
    refuse(BUY_HULL,id,serial);
    refuse(BUY_HULL,id,serial+1);
    ++deals;
}
void limits(){
    for(int mode:{CAMPAIGN,TACTICAL,DRILL,ORBIT}){
        start(42,mode);
        assert(!act(BUY_HULL,ARGOS,0,0) && yard(ARGOS,YARD_PRICE)==-1);
    }
    auto die=[](int){return 1;};
    roster::Company crew{};
    crew.reset(FOUNDERS,die,false);
    crew.origin=VOYAGE;
    auto& veteran=crew.at(1);
    assert(veteran.earn(200)==200 && veteran.raise(7) && veteran.learn(PERK_FRAME,0));
    economy::Account bank{};
    hull::Vessel ship{};
    bank.pay(401);
    assert(!ship.buy(ARGOS,0,crew,bank,true,false) && bank.credits==1999 && !bank.sales);
    assert(bank.reward(1) && ship.buy(ARGOS,0,crew,bank,true,false) && !bank.credits);
    assert(veteran.xp==200 && veteran.history.mask(0)==7 && veteran.perks.has(PERK_FRAME));
    while(crew.count<13)assert(crew.enlist(INTERN,0,die));
    assert(!ship.buy(SWIFT,1,crew,bank,true,false) && !bank.credits && ship.kind==ARGOS);
    assert(crew.release(12) && ship.buy(SWIFT,1,crew,bank,true,false));
    assert(crew.capacity==12 && !crew.enlist(INTERN,0,die) && bank.credits==700);
    // A trade-in uses the same wage settlement as other income. A rejected
    // transaction cannot settle a partial debt by selling the old ship.
    for(int debt:{100,200,201,1001}){
        crew.capacity=20;
        bank={};ship={};
        bank.pay(economy::initialFunds+debt);
        const auto q=ship.quote(SWIFT,crew,bank,true,false);
        assert(q.debt==economy::minimum(debt,1000) && q.balance==200-q.debt);
        assert(ship.buy(SWIFT,0,crew,bank,true,false)==(debt<=200));
        assert(bank.unpaid==(debt<=200 ? 0 : debt) && bank.credits==(debt<=200 ? 200-debt : 0));
        assert(ship.valid(crew,bank));
    }
    bank={};
    assert(bank.reward(economy::maxCash-economy::initialFunds));
    assert(!ship.buy(SWIFT,0,crew,bank,true,false) && bank.credits==economy::maxCash && !bank.sales);
}
void order(){
    step(-2,42);
    assert(yard(-1,YARD_PRICE)==-1 && yard(HULL_COUNT,YARD_SERIAL)==-1 && yard(SWIFT,-1)==-1);
    assert(yard(ARGOS,YARD_BLOCK)==YARD_PORT);
    refuse(BUY_HULL,SWIFT);step(SELECT);step(ADVANCE,250);refuse(BUY_HULL,ARGOS);
    step(PORT,1);refuse(BUY_HULL,-1);refuse(BUY_HULL,HULL_COUNT);
    refuse(BUY_HULL,SWIFT,-1);refuse(BUY_HULL,ARGOS,0,1);refuse(BUY_HULL,VESPER);
    step(JOB_ORDER,JOB_ACCEPT,1);
    for(int i=0;i<6;++i)step(HIRE,i);
    step(PORT);step(STUDY,4);
    auto goal=[](int key){return int(std::round(1000*readGame(JOB,-1,key)));};
    step(COURSE,goal(JOB_X),goal(JOB_Z));step(ADVANCE,3600);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(yard(SWIFT,YARD_BLOCK)==YARD_LOCKED);
    refuse(BUY_HULL,SWIFT);step(INTERCEPT);migration();refuse(BUY_HULL,SWIFT);
    step(-1);step(RETURN_CREW);refuse(RETURN_CREW);
    step(BERTH,4,1);step(STUDY,4,STUDY_ASSEMBLY);
    const int spare=personItem(0,SPARE,SERIAL);
    step(STOW_ITEM,0,SPARE,spare);
    step(CRAFT,CRAFT_CELL,-1);step(CRAFT,CRAFT_KIT,spare);step(CRAFT,CRAFT_MEDICINE,-1);
    step(REORDER,4,0);step(SELECT);step(PAUSE_FLIGHT);step(ADVANCE,600);
    step(CRAFT,CRAFT_MEDICINE,-1);
    step(PORT,1);step(DIALOGUE,1);step(INSTALL,QUARTERS);step(INSTALL,INFIRMARY);
    step(DIALOGUE);step(PORT);migration();step(PORT,1);step(DIALOGUE,1);
    assert(get(CREDITS)==1385 && yard(ARGOS,YARD_BLOCK)==YARD_FUNDS && yard(ARGOS,YARD_BALANCE)==-615);
    refuse(BUY_HULL,ARGOS);
    assert(yard(SWIFT,YARD_BALANCE)==1585 && yard(SWIFT,YARD_CAPACITY)==16);
    buy(SWIFT);
    assert(readGame(HULL,-1,HULL_SPENT)==420 && readGame(WARD,1,WARD_PATIENT)==4);
    assert(person(0)==4 && person(0,HP)==30 && readGame(WARD,4,WARD_EXTRA)==1);
    assert(readGame(STUDIES,4,STUDY_WORK_1)==276.1 && readGame(STUDIES,4,STUDY_KNOWN)==1);
    assert(readGame(WORKSHOP,0,CRAFT_PROGRESS)==71 && readGame(WORKSHOP,-1,CRAFT_COUNT)==3);
    assert(readGame(CARGO,3,IN_WORKSHOP)==1 && readGame(CARGO,3,SERIAL)==spare);
    assert(job(JOB_ACTION)==JOB_CLAIM && job(JOB_DUE)==331 && get(CARGO_COUNT)==5);
    int h=vessel();
    corrupt(h,ARGOS);corrupt(h+12,1);corrupt(h+16,0);corrupt(h+16,-1);corrupt(h+20,economy::maxCash);
    step(DIALOGUE);refuse(SELL_CARGO,3,spare);
    step(JOB_ORDER,JOB_CLAIM,1);refuse(JOB_ORDER,JOB_CLAIM,1);
    buy(VESPER);
    assert(get(CREDITS)==316 && yard(SWIFT,YARD_BLOCK)==YARD_READY);
    refuse(BUY_HULL,SWIFT,0); // stale even after returning to the starting model
    step(PORT);step(TRANSFER,1);refuse(BUY_HULL,SWIFT,2);step(ADVANCE,3600);
    assert(readGame(WORKSHOP,-1,CRAFT_COUNT)==0 && readGame(WORKSHOP,CRAFT_CELL,CRAFT_COMPLETED)==1);
    assert(readGame(WORKSHOP,CRAFT_KIT,CRAFT_COMPLETED)==1 && readGame(WORKSHOP,CRAFT_MEDICINE,CRAFT_COMPLETED)==2);
    assert(get(MEDICINE)==22 && get(CARGO_COUNT)==4 && readGame(STUDIES,4,STUDY_KNOWN)==3);
}
void fly(){
    if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
    step(ADVANCE,3600);
}
void arrive(int system,int port){
    step(PORT);
    if(get(SYSTEM_ID)!=system){step(TRANSFER,system);fly();}
    step(SELECT,port);
    for(int i=0;i<32 && get(DOCKED)!=port;++i){
        if(readGame(FLEET,-1,FLEET_PENDING)>=0){step(INTERCEPT);step(-1);step(RETURN_CREW);}
        else fly();
    }
    step(PORT,1);
}
void full(){
    step(-2,42);step(SELECT);fly();step(PORT,1);
    buy(ARGOS);step(INSTALL,QUARTERS);
    // Fund the entire crew from actual archive runs, including payroll.
    for(int i=0;i<5;++i){
        const int id=job(JOB_ID,JOB_ARCHIVE);
        step(JOB_ORDER,JOB_ACCEPT,id);
        const int uid=job(JOB_TARGET);
        arrive(uid>>16,uid&255);
        step(JOB_ORDER,JOB_COLLECT,id);arrive(0,0);
        step(JOB_ORDER,JOB_CLAIM,id);
        for(int j=0;j<7;++j)if(readGame(APPLICANT,j,CAN_BUY))step(HIRE,j);
    }
    // Wages follow applicants even when only part of each board is hired.
    assert(get(CREDITS)==59 && get(ROSTER_COUNT)==28 && get(ROSTER_LIMIT)==28);
    assert(yard(SWIFT,YARD_BLOCK)==YARD_SPACE && yard(SWIFT,YARD_FREE)==-12 && yard(SWIFT,YARD_BALANCE)==759);
    refuse(BUY_HULL,SWIFT,1);refuse(BUY_HULL,VESPER,1);refuse(HIRE);
    step(PORT);
    for(int i=0;i<28;++i)step(STUDY,person(i));
    const int last=person(27),serial=personItem(27,MODULE,SERIAL);
    step(REORDER,0,27);step(TRANSFER,1);fly();
    assert(person(0)==last && personItem(0,MODULE,SERIAL)==serial && readGame(STUDIES,last,STUDY_KNOWN)==1);
    step(SELECT,1);fly();fly();step(INTERCEPT);
    assert(get(CREW_COUNT)==12 && get(ROSTER_COUNT)==28 && save()[4]==36);
    const int reserve=person(27,XP);
    step(-1);step(RETURN_CREW);
    assert(person(27,XP)==reserve && get(ROSTER_COUNT)==28 && current()==ARGOS);
}
}
int main(){
    limits();
    tape=std::fopen("build/yard.txt","w");assert(tape);
    order();full();
    std::fclose(tape);
    std::printf("14A: %d C++ restores, %d exchanges, 5 archive contracts, 12+16, %d invalid saves rejected\n",steps,deals,invalid);
}

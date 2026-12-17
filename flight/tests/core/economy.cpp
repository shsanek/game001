#include "economy.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <set>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* logbook;
int count=0;
double info(int key){return readGame(GAME,0,key);}
int cargo(int id,int key){return int(readGame(CARGO,id,key));}
int person(int slot,int key){return int(readGame(PERSON,slot,key));}
int market(int id,int key=BUY_PRICE){return int(readGame(MARKET,id,key));}
Bytes save(){auto bytes=savePtr();return {bytes,bytes+saveSize()};}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void inspect(){
    assert(info(CREDITS)==info(INITIAL_FUNDS)+info(REWARDS)+info(SALES)-info(HIRING)-info(OUTLAY)-info(PAYROLL));
    std::set<int> ids;
    int payroll=0;
    for(int s=0;s<info(ROSTER_COUNT);++s){
        payroll+=person(s,WAGE);
        for(int i=0;i<SLOT_COUNT;++i){
            int serial=personItem(s,i,SERIAL);
            if(serial<0){
                assert(personItem(s,i,KIND)==EMPTY_GEAR && !personItem(s,i,CONDITION) &&
                       !personItem(s,i,MAX_CONDITION) && !personItem(s,i,BURDEN));
            }else assert(ids.insert(serial).second);
        }
    }
    assert(payroll==info(DAILY_PAY));
    for(int i=0;i<info(CARGO_COUNT);++i)assert(ids.insert(cargo(i,SERIAL)).second);
}
// A command tape lets Wasm execute the same sequence, including invalid
// actions, verifying each complete snapshot against a native checksum.
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=command==-1 ? voyageAuto() : act(command,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"step %d failed (%d %d %d %d)\n",count,command,a,b,c);
    assert(ok==expected);
    const auto after=save();
    if(!ok)assert(after==before);
    inspect();
    unsigned hash=2166136261u;
    for(auto byte:after)hash=(hash^byte)*16777619u;
    std::fprintf(logbook,"%d %d %d %d %d %u\n",command,a,b,c,ok,hash);
    const bool port=info(PORT_OPEN);
    start(7,DRILL);
    assert(load(after) && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++count;
}
void refuse(int cmd,int a=0,int b=0,int c=0){step(cmd,a,b,c,0);}
void formulas(){
    using namespace economy;
    for(int origin=DOCKER;origin<=REFUGEE;++origin)for(int u:{90,100,110}){
        auto rate=[&](int level){return wageBeforeRounding(origin,level,u);};
        assert(rate(1)==wages[origin]*u/100.);
        for(int level=2;level<=growth::maximum;++level)
            assert(std::abs(rate(level)/rate(level-1)-(level<=11 ? 1.10 : 1.03))<1e-12);
    }
    Port town{0,42,0,50};
    const int price=town.quote(10000,true);
    assert(town.quote(10000,false)==price*15/100);
    town.relation=0;assert(town.quote(10000,true)==price+3000);
    town.relation=100;assert(town.quote(10000,true)==price-1500);
    Account x{};
    Stores stores{};
    Company crew{};
    auto die=[](int){return 1;};
    crew.reset(FOUNDERS,die,false);
    auto& m=crew.at(0);
    const int hp=m.hp;
    m.hp-=10;m.body-=30;m.head-=30;
    m.injuries.days[0]=m.injuries.days[1]=2;
    m.injuries.mask=3;
    stores.medicine=1;
    x.hour(crew,stores,Activity::Travel,false);
    assert(x.repaired==6 && m.hp==hp-9 && stores.medicine==1);
    x.hour(crew,stores,Activity::Camp,true);
    assert(x.repaired==18 && m.hp==hp-7 && !stores.medicine);
    assert(m.injuries.days[0]==1 && m.injuries.days[1]==2);
    x.kits=1;
    x.hour(crew,stores,Activity::Escort,true);
    assert(!x.kits && x.repaired==19 && m.hp==hp-5 && m.injuries.days[0]==1);
    x.pay(initialFunds+10);
    assert(!x.credits && x.unpaid==10);
    assert(x.reward(14) && x.credits==4 && !x.unpaid && x.payroll==initialFunds+10);
    x.food=40;
    for(int n=0;n<dayTicks;++n)x.consume(40);
    assert(!x.food && x.foodUsed==40 && !x.portion && !x.hunger);
    for(int n=0;n<dayTicks;++n)x.consume(80);
    assert(x.hunger==80);
}
void economicRun(){
    start(42,GALAXY);
    const auto full=save();
    assert(readGame(ABILITY,FOCUSED,MAX_RANGE)==7 && readGame(ABILITY,PULSE,CHARGE_COST)==1);
    int pieces[SLOT_COUNT];
    for(int s=0;s<SLOT_COUNT;s++){
        pieces[s]=personItem(0,s,SERIAL);
        const int future=fitInfo(PERSON,-1,0,s,CAPACITY_AFTER);
        refuse(STOW_ITEM,0,s,pieces[s]+1);
        step(STOW_ITEM,0,s,pieces[s]);
        assert(person(0,MAX_FATIGUE)==future);
        refuse(STOW_ITEM,0,s,-1);
    }
    assert(!person(0,AVAILABLE_ACTIONS) && !person(0,LOAD));
    assert(personItem(0,BACKUP,SWAP_REASON)==SLOT_EMPTY && personItem(0,SPARE,SWAP_REASON)==SLOT_EMPTY);
    refuse(PREPARE,0,BACKUP);
    step(FIT_CARGO,0,BACKUP,pieces[MODULE]);
    const int predicted=fitInfo(PERSON,BACKUP,0,MODULE,AVAILABLE_ACTIONS);
    step(PREPARE,0,BACKUP);
    assert(person(0,AVAILABLE_ACTIONS)==predicted && predicted==1);
    step(FIT_CARGO,0,SPARE,pieces[BATTERY]);
    step(PREPARE,0,SPARE);
    assert(person(0,AVAILABLE_ACTIONS)==3);
    for(int s:{SUIT,BACKUP,SPARE,HELMET})step(FIT_CARGO,0,s,pieces[s]);
    const auto restored=save();
    // PREPARE advances the revision. The payload after the header must be identical.
    assert(!info(CARGO_COUNT) && !std::memcmp(full.data()+16,restored.data()+16,full.size()-20));
    assert(info(ROSTER_COUNT)==3 && info(CREDITS)==2400 && info(PROVISIONS)==50 && info(FOOD_RATE)==6);
    refuse(HIRE);refuse(BUY_CARGO);
    step(SELECT,0);step(ADVANCE,250);step(PORT,1);
    refuse(ADVANCE,1);refuse(CAMP);refuse(HIRE,-1);refuse(BUY_CARGO,1000000000);
    step(JOB_ORDER,JOB_ACCEPT,1);
    for(int i=0;i<3;++i){
        auto rate=readGame(APPLICANT,i,WAGE);
        step(HIRE,i);refuse(HIRE,i);
        assert(person(3+i,WAGE)==rate);
    }
    assert(info(CREDITS)==2155 && info(FOOD_RATE)==12);
    const int module=SUPPLY_COUNT+ARC;
    const int cost=market(module);
    const auto original=personItem(0,MODULE,SERIAL);
    assert(fitInfo(MARKET,module,0,MODULE,AVAILABLE_ACTIONS)==1);
    step(BUY_CARGO,module);
    int serial=cargo(0,SERIAL);
    assert(info(CREDITS)==2155-cost && cargo(0,KIND)==ARC);
    refuse(FIT_CARGO,0,HELMET,serial);
    assert(fitInfo(CARGO,0,0,HELMET,LOAD_AFTER)==-1);
    int load=fitInfo(CARGO,0,0,MODULE,LOAD_AFTER);
    step(FIT_CARGO,0,MODULE,serial);
    assert(personItem(0,MODULE,SERIAL)==serial && cargo(0,SERIAL)==original && person(0,LOAD)==load);
    refuse(FIT_CARGO,0,MODULE,serial);
    step(PORT);refuse(SELL_CARGO,0,original);
    step(COURSE,int(std::round(readGame(JOB,-1,JOB_X)*1000)),int(std::round(readGame(JOB,-1,JOB_Z)*1000)));
    step(ADVANCE,3600);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(INTERCEPT);
    refuse(FIT_CARGO,0,MODULE,original);
    assert(info(WORLD_TICKS)==528 && info(CREW_COUNT)==6);
    step(-1);
    assert(info(OUTCOME)==VICTORY && info(WORLD_TICKS)==528);
    step(RETURN_CREW);refuse(RETURN_CREW);
    assert(info(CARGO_COUNT)>=2 && info(REPAIR_DUE)>0 && info(CARE_DUE)>0);
    assert(info(AMMO_USED)+info(AMMUNITION)==40);
    step(SELECT,0);step(PAUSE_FLIGHT);step(ADVANCE,600);step(PORT,1);
    const auto price=market(FOOD_PACK);
    step(JOB_ORDER,JOB_CLAIM,1);
    assert(info(REWARDS)==441 && market(FOOD_PACK)<price);
    int trophy=1;
    while(trophy<info(CARGO_COUNT) && cargo(trophy,DISPOSITION)!=TROPHY)++trophy;
    assert(trophy<info(CARGO_COUNT));
    const auto loot=cargo(trophy,SERIAL),earned=cargo(trophy,SELL_PRICE);
    step(SELL_CARGO,0,original);
    assert(loot==cargo(trophy-1,SERIAL));
    const auto cash=info(CREDITS);
    step(SELL_CARGO,trophy-1,loot);
    refuse(SELL_CARGO,trophy-1,loot);
    assert(info(CREDITS)==cash+earned);
    for(int i=0;i<SUPPLY_COUNT;++i)step(BUY_CARGO,i);
    assert(info(MEDICINE)==40 && info(AMMUNITION)==90-info(AMMO_USED));
    const int charge=info(DAILY_PAY),food=info(PROVISIONS),care=info(CARE_DUE);
    const auto remaining=info(REPAIR_DUE);
    step(PORT);step(CAMP);step(ADVANCE,2021);
    assert(!info(PAYROLL));step(ADVANCE,1);
    assert(info(PAYROLL)==charge);
    step(ADVANCE,3600);step(ADVANCE,678);
    assert(!info(CAMP_TICKS) && info(PROVISIONS)==food-12 && info(MEDICINE)==40-care &&
           info(REPAIR_DUE)<remaining && std::abs(info(REPAIR_KITS)*15+info(REPAIRED)-600)<1e-8);
    for(int pass=0;pass<2;++pass){
        step(PORT,1);
        for(int i=0;i<7;++i)step(HIRE,i);
        if(!pass){
            step(PORT);step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);
        }
    }
    assert(info(ROSTER_COUNT)==20 && info(CREW_COUNT)==12 && info(FOOD_RATE)==40);
    refuse(HIRE);step(REORDER,0,19);
    assert(person(0,PERSON_ID)==19 && person(19,PERSON_ID)==0);
    step(PORT);step(TRANSFER,1);step(PAUSE_FLIGHT);step(ADVANCE,130);
    assert(info(DESTINATION)==1);step(ADVANCE,3600);
    step(SELECT,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(PAUSE_FLIGHT);step(ADVANCE,3600);
    // At contact personal gear and storage are still editable. Empty slots
    // survive launch, resume and debrief without generating phantom drops.
    for(int s=0;s<SLOT_COUNT;++s)step(STOW_ITEM,2,s,personItem(2,s,SERIAL));
    const int cargoBefore=int(info(CARGO_COUNT));
    step(INTERCEPT);
    assert(!readGame(UNIT,2,AVAILABLE_ACTIONS));
    refuse(STOW_ITEM,1,MODULE,personItem(1,MODULE,SERIAL));
    const int before=person(19,XP);
    assert(info(CREW_COUNT)==12 && info(ROSTER_COUNT)==20);
    step(-1);
    assert(person(19,XP)==before);
    step(RETURN_CREW);
    assert(info(CARGO_COUNT)>=cargoBefore);
    std::printf("11B: 20 hired, 12 fielded, 8 reserve, %.0f credits and %.0f food, %.0f cargo after two battles\n",
                info(CREDITS),info(PROVISIONS),info(CARGO_COUNT));
}
}
int main(){
    formulas();
    logbook=std::fopen("build/economy.txt","w");assert(logbook);
    economicRun();
    std::fclose(logbook);
    std::printf("11B: %d C++ restores, trading, hiring, payroll, repair, healing and reserve OK\n",count);
}

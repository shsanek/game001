#include "economy.h"
#include "studies.h"
#include "hull.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <set>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* logbook;
int steps=0;
double info(int key){return readGame(GAME,0,key);}
int cargo(int id,int key){return int(readGame(CARGO,id,key));}
double get(int id,int key){return readGame(WORKSHOP,id,key);}
int total(int key){return int(get(-1,key));}
Bytes save(){auto bytes=savePtr();return {bytes,bytes+saveSize()};}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
unsigned digest(const Bytes& data,int skip=0){
    unsigned hash=2166136261u;
    for(int i=0;i<int(data.size())-skip;++i)hash=(hash^data[i])*16777619u;
    return hash;
}
void sign(Bytes& data){
    const auto hash=digest(data,4);
    for(int i=0;i<4;i++)data[data.size()-4+i]=static_cast<unsigned char>(hash>>(8*i));
}
constexpr int shipBytes=4*(workshop::Queue::words+studies::School::words+hull::wireWords);
int startOfQueue(){
    constexpr int absent=4*(intercept::Fleet::words+chart::Survey::words+2);
    return saveSize()-4-6*absent-4*(32+4)-shipBytes;
}
void migration(){
    auto current=save(),old=current;
    const auto offset=startOfQueue();
    constexpr int activities=4*(workshop::Queue::words+studies::School::legacyWords);
    old.erase(old.begin()+offset+activities,old.begin()+offset+shipBytes);
    old[4]-=4; // v21/v22: 20 school records, no hull or ward
    sign(old);
    start(17,DRILL);
    assert(load(old) && save()==current);
    old.erase(old.begin()+offset,old.begin()+offset+activities);
    old[4]-=2; // v19/v20: no activities
    sign(old);
    start(17,DRILL);
    assert(load(old) && save()==current);
}
void corrupt(int word,int value){
    auto before=save(),bad=before;
    std::memcpy(bad.data()+startOfQueue()+word*4,&value,4);
    sign(bad);
    assert(!load(bad) && save()==before);
}
void check(){
    std::set<int> ids;
    for(int i=0;i<info(ROSTER_COUNT);++i)
        for(int s=0;s<SLOT_COUNT;++s){
            const int id=personItem(i,s,SERIAL);
            if(id>=0)assert(ids.insert(id).second);
        }
    for(int i=0;i<info(CARGO_COUNT);++i)assert(ids.insert(cargo(i,SERIAL)).second);
    for(int i=0;i<total(CRAFT_COUNT);++i){
        const int id=int(get(i,CRAFT_SERIAL));
        switch(int(get(i,CRAFT_RECIPE))){
            case CRAFT_CELL:assert(ids.insert(id).second);break;
            case CRAFT_KIT:assert(ids.count(id));break;
            case CRAFT_MEDICINE:assert(id==-1);break;
            default:assert(false);
        }
    }
}
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=command==-1 ? voyageAuto() : act(command,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"step %d failed (%d %d %d %d)\n",steps,command,a,b,c);
    assert(ok==expected);
    const auto after=save();
    if(!ok)assert(after==before);
    check();
    std::fprintf(logbook,"%d %d %d %d %d %u\n",command,a,b,c,ok,digest(after));
    const bool port=info(PORT_OPEN);
    start(7,DRILL);
    assert(load(after) && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++steps;
}
void refuse(int cmd,int a=0,int b=0,int c=0){step(cmd,a,b,c,0);}
void boundary(){
    using namespace economy;
    Account x{};
    Stores stores{};
    Company crew{};
    auto die=[](int){return 1;};
    crew.reset(FOUNDERS,die,false);
    auto& q=x.workshop;
    auto craft=[&](int recipe){return q.command(CRAFT,recipe,-1,0,x,stores);};
    x.kits=14;assert(!craft(CRAFT_MEDICINE) && !craft(CRAFT_CELL));
    x.kits=15;x.food=1;assert(!craft(CRAFT_MEDICINE));
    x.food=2;x.ammo=9;assert(!craft(CRAFT_CELL));
    x.ammo=10;stores.medicine=100;assert(!craft(CRAFT_MEDICINE));
    stores.medicine=99;assert(craft(CRAFT_MEDICINE));
    assert(!x.kits && !x.food && !x.amount(MEDICAL_PACK,stores));
    assert(q.command(CANCEL_CRAFT,1,0,0,x,stores) && x.food==2 && x.kits==15);
    stores.cargo.count=workshop::departureLimit;assert(!craft(CRAFT_CELL));
    stores.cargo.count=0;x.next=workshop::serialLimit;assert(!craft(CRAFT_CELL));
    x.next=0;x.ammo=300;x.kits=150*15;
    assert(craft(CRAFT_CELL) && !x.amount(AMMO_PACK,stores) && !x.amount(TOOL_PACK,stores));
    Port port{0,42,0,50};
    assert(!x.buy(port,AMMO_PACK,crew,stores) && !x.buy(port,TOOL_PACK,crew,stores));
    assert(q.command(CANCEL_CRAFT,2,0,0,x,stores) && x.ammo==300 && x.kits==150*15);
    assert(craft(CRAFT_CELL));
    // Loot may have filled the hold mid-order. Do not lose the materials.
    stores.cargo.count=workshop::departureLimit;
    for(int i=0;i<182;++i)q.advance(x,stores,0);
    assert(q.count==1 && q.orders[0].work==0);
    stores.cargo.count=0;
    for(int i=0;i<163;++i)q.advance(x,stores,10);
    assert(q.count==1 && q.orders[0].work==17930);
    q.advance(x,stores,10);assert(!q.count && stores.cargo.count==1);
    assert(q.valid(x,stores,crew));
}
void campaign(){
    start(42,GALAXY);
    migration();
    assert(total(CRAFT_CAPACITY)==3 && !total(CRAFT_COUNT));
    assert(get(0,CRAFT_TICKS)==180 && get(0,CRAFT_AMMO)==10);
    assert(get(-1,CRAFT_TICKS)==-1 && get(0,CRAFT_SERIAL)==-1);
    refuse(CRAFT,-1,-1);refuse(CRAFT,RECIPE_COUNT,-1);refuse(CRAFT,CRAFT_CELL,0);
    refuse(CRAFT,CRAFT_KIT,-1);refuse(CRAFT,CRAFT_MEDICINE,-1,1);
    step(CRAFT,CRAFT_CELL,-1);
    const int retired=int(get(0,CRAFT_SERIAL));
    step(CRAFT,CRAFT_MEDICINE,-1);step(CRAFT,CRAFT_CELL,-1);
    assert(total(CRAFT_HELD_AMMO)==20 && total(CRAFT_HELD_KITS)==3 && total(CRAFT_HELD_FOOD)==2);
    assert(info(AMMUNITION)==20 && info(REPAIR_KITS)==17 && info(PROVISIONS)==48);
    corrupt(1,4);corrupt(6,0);corrupt(7,RECIPE_COUNT);corrupt(8,3);
    corrupt(9,1);corrupt(9,18000);corrupt(13,1);corrupt(16,retired);
    refuse(CRAFT,CRAFT_CELL,-1);refuse(CANCEL_CRAFT,0);refuse(CANCEL_CRAFT,1,1);
    step(CANCEL_CRAFT,2);refuse(CANCEL_CRAFT,2);
    assert(get(1,CRAFT_ID)==3 && !total(CRAFT_HELD_FOOD));
    step(CANCEL_CRAFT,3);step(CANCEL_CRAFT,1);
    assert(!total(CRAFT_COUNT) && info(AMMUNITION)==40 && info(REPAIR_KITS)==20 && info(PROVISIONS)==50);

    // Pack an actual personal item. Its lock follows its serial across row
    // deletion, never the offset occupied at the time of reservation.
    const int lens=personItem(0,BACKUP,SERIAL),spare=personItem(0,SPARE,SERIAL);
    step(STOW_ITEM,0,BACKUP,lens);step(STOW_ITEM,0,SPARE,spare);
    refuse(CRAFT,CRAFT_KIT,lens);step(CRAFT,CRAFT_KIT,spare);
    refuse(CRAFT,CRAFT_KIT,spare);refuse(FIT_CARGO,1,BATTERY,spare);
    assert(cargo(1,IN_WORKSHOP)==1 && fitInfo(CARGO,1,0,SPARE,LOAD_AFTER)==-1);
    step(FIT_CARGO,0,BACKUP,lens);
    assert(cargo(0,IN_WORKSHOP)==1 && cargo(0,SERIAL)==spare);
    step(CANCEL_CRAFT,4);assert(!cargo(0,IN_WORKSHOP));

    step(CRAFT,CRAFT_CELL,-1);step(CRAFT,CRAFT_MEDICINE,-1);step(CRAFT,CRAFT_KIT,spare);
    const int first=int(get(0,CRAFT_SERIAL));
    assert(first>retired && !info(MEDICINE_USED) && !info(AMMO_USED));
    step(TRANSFER,1);step(ADVANCE,76);step(PAUSE_FLIGHT,1);
    refuse(ADVANCE,1);assert(get(0,CRAFT_PROGRESS)==76 && get(0,CRAFT_REMAINING)==104);
    step(PAUSE_FLIGHT);step(ADVANCE,103);
    assert(info(CARGO_COUNT)==1 && get(0,CRAFT_PROGRESS)==179);
    step(ADVANCE,1);
    assert(info(CARGO_COUNT)==2 && cargo(1,SERIAL)==first && cargo(1,CONDITION)==10);
    assert(!total(CRAFT_HELD_AMMO) && get(0,CRAFT_PROGRESS)==0 && !get(CRAFT_MEDICINE,CRAFT_COMPLETED));
    refuse(CANCEL_CRAFT,5);
    step(ADVANCE,3600);
    assert(info(WORLD_TICKS)==367 && info(MEDICINE)==21 && get(0,CRAFT_PROGRESS)==67);
    assert(get(CRAFT_MEDICINE,CRAFT_COMPLETED)==1 && total(CRAFT_HELD_CELLS)==1);
    refuse(ADVANCE,20);
    step(CRAFT,CRAFT_CELL,-1);step(CRAFT,CRAFT_CELL,-1);
    const int second=int(get(1,CRAFT_SERIAL)),third=int(get(2,CRAFT_SERIAL));
    corrupt(12,first);corrupt(8,first+16);
    step(SELECT,1);step(PAUSE_FLIGHT);step(ADVANCE,22);
    assert(cargo(0,SERIAL)==spare && get(0,CRAFT_REMAINING)==1);
    step(ADVANCE,1);
    assert(!total(CRAFT_HELD_CELLS) && info(CARGO_COUNT)==1 && cargo(0,SERIAL)==first && info(REPAIR_KITS)==17);
    step(ADVANCE,3600);assert(info(WORLD_TICKS)==627 && cargo(1,SERIAL)==second);
    step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(info(WORLD_TICKS)==692 && get(0,CRAFT_PROGRESS)==118 && get(0,CRAFT_SERIAL)==third);
    refuse(ADVANCE,1);refuse(CRAFT,CRAFT_MEDICINE,-1);refuse(CANCEL_CRAFT,9);
    step(INTERCEPT);refuse(CANCEL_CRAFT,9);refuse(CRAFT,CRAFT_CELL,-1);refuse(ADVANCE,1);
    step(-1);
    assert(info(OUTCOME)==VICTORY && info(WORLD_TICKS)==692 && get(0,CRAFT_PROGRESS)==118);
    step(RETURN_CREW);refuse(RETURN_CREW);
    assert(get(0,CRAFT_PROGRESS)==118 && total(CRAFT_HELD_AMMO)==10 && info(AMMO_USED)+info(AMMUNITION)==10);
    assert(cargo(0,SERIAL)==first && cargo(1,SERIAL)==second);
    step(FIT_CARGO,0,SPARE,first);assert(personItem(0,SPARE,SERIAL)==first);
    step(CRAFT,CRAFT_KIT,second);step(PORT,1);
    refuse(ADVANCE,1);refuse(SELL_CARGO,0,second);refuse(FIT_CARGO,0,BATTERY,second);
    refuse(CANCEL_CRAFT,10);step(PORT);step(CANCEL_CRAFT,10);
    step(PORT,1);step(SELL_CARGO,0,second);step(PORT);
    const int before=int(info(CARGO_COUNT));
    step(TRANSFER,0);step(PAUSE_FLIGHT);step(ADVANCE,61);
    assert(info(CARGO_COUNT)==before && get(0,CRAFT_REMAINING)==1);
    step(ADVANCE,1);
    assert(info(CARGO_COUNT)==before+1 && cargo(before,SERIAL)==third && !total(CRAFT_COUNT));
    step(ADVANCE,3600);
    assert(info(CARGO_COUNT)==before+1 && get(CRAFT_CELL,CRAFT_COMPLETED)==3 && total(CRAFT_LAST_CELL)==third);
}
void extra(){
    start(42,CAMPAIGN);assert(!act(CRAFT,0,-1,0) && total(CRAFT_COUNT)==-1);
    start(42,GALAXY);
    assert(act(CRAFT,CRAFT_MEDICINE,-1,0) && act(ADVANCE,30,0,0) && get(0,CRAFT_PROGRESS)==0);
    assert(act(SELECT,0,0,0) && act(ADVANCE,30,0,0) && get(0,CRAFT_PROGRESS)==30);
    assert(act(DIALOGUE,1,0,0) && !act(ADVANCE,1,0,0) && act(DIALOGUE,0,0,0));
    assert(act(CANCEL_CRAFT,1,0,0) && !act(CANCEL_CRAFT,1,0,0));
    assert(info(MEDICINE)==20 && info(REPAIR_KITS)==20 && info(PROVISIONS)==50);
    start(42,GALAXY);
    assert(act(TRANSFER,1,0,0) && act(ADVANCE,367,0,0));
    assert(act(SELECT,1,0,0) && act(PAUSE_FLIGHT,0,0,0) && act(ADVANCE,3600,0,0));
    assert(act(PAUSE_FLIGHT,0,0,0) && act(ADVANCE,3600,0,0) && act(INTERCEPT,0,0,0));
    migration();
}
}
int main(){
    boundary();
    logbook=std::fopen("build/workshop.txt","w");assert(logbook);
    campaign();
    std::fclose(logbook);
    extra();
    std::printf("12A: %d C++ checkpoints, reserved stock, serials, contact, loot, migration, corruption OK\n",steps);
}

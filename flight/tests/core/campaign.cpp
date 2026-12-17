#include "api.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes = std::vector<unsigned char>;
FILE* stream;
double read(int key) { return readGame(GAME,0,key); }
double ship(int key) { return readGame(SHIP,0,key); }
double person(int id,int key) { return readGame(PERSON,id,key); }
Bytes snapshot() {
    auto* p=savePtr();
    return {p,p+saveSize()};
}
bool load(const Bytes& data) {
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void checkpoint() {
    const auto data=snapshot();
    assert(load(data) && snapshot()==data);
    assert(std::fwrite(data.data(),1,data.size(),stream)==data.size());
}
void command(int cmd,int a=0,int b=0) { assert(act(cmd,a,b,0)==1); }
void reject(int cmd,int a=0,int b=0) {
    auto data=snapshot();
    assert(!act(cmd,a,b,0) && data==snapshot());
}
void advance(int ticks) {
    for (int i=0;i<ticks;++i) command(ADVANCE,1);
}
void corrupt(int offset) {
    const auto prior=snapshot();
    auto data=prior;
    data[offset]^=1;
    unsigned checksum=2166136261u;
    for (unsigned i=0;i<data.size()-4;++i) checksum=(checksum^data[i])*16777619u;
    for (int i=0;i<4;++i) data[data.size()-4+i]=static_cast<unsigned char>(checksum>>(8*i));
    assert(!load(data) && snapshot()==prior);
}
}
int main() {
    stream=std::fopen("build/campaign.snapshots","wb");
    assert(stream);
    start(42,CAMPAIGN);
    assert(read(SCENARIO)==ORBIT && read(WORLD_DAY)==1 && read(WORLD_TICKS)==0);
    assert(read(ROSTER_COUNT)==3 && read(CREW_COUNT)==3 && read(BATTLE_LIMIT)==12);
    assert(read(TILES)==9 && read(LANES)==14 && read(SIGNALS)==8);
    assert(read(ROSTER_ORIGIN)==VOYAGE && read(CAN_DEPART));
    assert(!restartEncounter(47,REEF,0));
    reject(PORT,1); reject(REST_DAY); reject(INVESTIGATE,0); reject(INTERCEPT);
    checkpoint();
    const auto world=snapshot();
    command(PAUSE_FLIGHT,1);
    command(COURSE,1000000000,-1000000000);
    reject(ADVANCE,1); reject(COURSE,-1000000001,-1);
    command(PAUSE_FLIGHT,0);
    command(COURSE,0,-30000);
    advance(128);
    checkpoint();
    const auto turn=snapshot();
    command(DIALOGUE,1);
    assert(read(WORLD_STOPPED));
    reject(ADVANCE,1); reject(SELECT,0);
    command(DIALOGUE,0);
    assert(snapshot()==turn);
    advance(172);
    assert(ship(SHIP_Z)==-30 && !ship(UNDERWAY));
    command(COURSE,45000,-46000);
    advance(700);
    assert(read(DISCOVERIES)==1 && read(INSPECTED)==0);
    command(INVESTIGATE,3);
    advance(200);
    assert(read(INSPECTED)==1 && readGame(SIGNAL,3,INVESTIGATED));
    assert(read(WORLD_TICKS)==1200 && read(WORLD_HOUR)==4 && read(WORLD_MINUTE)==34);
    checkpoint();
    command(COURSE,412350,-715820);
    advance(7100);
    assert(ship(SHIP_X)==412.35 && ship(SHIP_Z)==-715.82 && !ship(UNDERWAY));
    checkpoint();
    assert(load(world));
    command(REORDER,0,2);
    command(PREPARE,1,BACKUP);
    checkpoint();
    assert(person(0,PERSON_ID)==2);
    startCrew(42,TRAINING);
    assert(read(ROSTER_COUNT)==20 && read(WORLD_TICKS)==-1 && read(CREW_COUNT)==12);
    assert(load(world));
    command(SELECT,0);
    advance(107);
    assert(ship(PAUSED));
    command(PAUSE_FLIGHT,0);
    advance(61);
    assert(read(DOCKED)==0 && read(WORLD_TICKS)==168 && read(WORLD_STOPPED));
    reject(PORT,1);
    command(INTERCEPT);
    assert(read(SCENARIO)==TACTICAL && read(SITE)==SURFACE);
    reject(ADVANCE,5); reject(PAUSE_FLIGHT,0); reject(RETURN_CREW);
    checkpoint();
    corrupt(8); // mismatched battle seed, valid checksum
    const auto battle=snapshot();
    command(WORLD_VIEW,1);
    assert(read(SCENARIO)==ORBIT && read(WORLD_STOPPED) && snapshot()==battle);
    reject(ADVANCE,10); reject(REORDER,0,1); reject(COURSE,100,100);
    assert(!voyageAuto() && read(SCENARIO)==ORBIT && !read(CAN_REORDER));
    command(WORLD_VIEW,0);
    assert(voyageAuto() && read(OUTCOME)==VICTORY && read(WORLD_TICKS)==168);
    checkpoint();
    const int haul=int(read(RETURNED)+read(TROPHIES));
    command(RETURN_CREW);
    reject(RETURN_CREW);
    assert(read(SCENARIO)==ORBIT && read(CARGO_COUNT)==haul && read(DOCKED)==0);
    assert(read(WORLD_TICKS)==168 && person(1,BATTLES)==1 && person(1,INJURY_COUNT)==1);
    checkpoint();
    const auto hp=person(1,HP);
    command(PAUSE_FLIGHT,0);
    command(PORT,1);
    assert(read(PORT_OPEN)==1 && read(WORLD_STOPPED));
    reject(ADVANCE,1); reject(COURSE,0,0);
    command(PORT,0);
    advance(94);
    assert(person(1,HP)==hp);
    advance(1);
    assert(person(1,HP)==hp+1);
    advance(6037);
    assert(read(WORLD_DAY)==2 && !read(WORLD_HOUR) && !read(WORLD_MINUTE));
    assert(person(1,HP)==hp+24 && read(MEDICINE)==19);
    checkpoint();
    corrupt(8);
    start(0xffffffffu,CAMPAIGN);
    assert(read(WORLD_SEED)==4294967295.);
    checkpoint();
    std::fclose(stream);
    std::puts("C++ campaign: free course, survey, modal holds, clock, battle, cargo, travel care and snapshot validation OK");
}

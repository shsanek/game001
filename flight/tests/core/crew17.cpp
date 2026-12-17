#include "studies.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

// No generated XP or patched heroes. Compare identical seed, encounter and
// roster with and without training. Replay each C++ snapshot in packaged Wasm.
namespace {
using Bytes=std::vector<unsigned char>;
FILE* logFile;
int states=0;
int game(int key){return int(readGame(GAME,0,key));}
int person(int slot,int key){return int(readGame(PERSON,slot,key));}
int study(int id,int key){return int(readGame(STUDIES,id,key));}
int craft(int id,int key){return int(readGame(WORKSHOP,id,key));}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
unsigned checksum(const Bytes& data,int trim=0){
    unsigned h=2166136261u;
    for(int i=0;i<int(data.size())-trim;++i)h=(h^data[i])*16777619u;
    return h;
}
void corrupt(int field,int value){
    const auto good=save();
    assert(good[4]==41);
    auto bad=good;
    const auto offset=bad.size()-4*(1+studies::School::trainingWords-field);
    std::memcpy(&bad[offset],&value,4);
    const auto hash=checksum(bad,4);
    std::memcpy(&bad[bad.size()-4],&hash,4);
    std::memcpy(savePtr(),bad.data(),bad.size());
    assert(!restoreCampaign(int(bad.size()),GALAXY) && good==save());
}
void step(int cmd,int a=0,int b=0,int ok=1){
    const auto before=save();
    const int result=cmd==-2 ? startCampaign(a,b) : cmd==-1 ? voyageAuto() : act(cmd,a,b,0);
    if(ok!=result)std::fprintf(stderr,"crew step %d: %d %d %d at %d\n",states,cmd,a,b,game(WORLD_TICKS));
    assert(ok==result);
    const auto data=save();
    if(!ok)assert(data==before);
    std::fprintf(logFile,"%d %d %d %d %u\n",cmd,a,b,ok,checksum(data));
    const bool port=game(PORT_OPEN);
    start(17,DRILL);
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restoreCampaign(int(data.size()),GALAXY)==data[4] && data==save());
    if(port)assert(act(PORT,1,0,0));
    ++states;
}
void timings(){
    step(-2,42);
    step(TRAIN_FLIGHT,3,0,0);
    step(TRAIN_FLIGHT,1,FLIGHT_PROGRAMS,0);
    step(TRAIN_FLIGHT,-1,FLIGHT_BRIEFING,0);
    step(TRAIN_FLIGHT,0,-1,0);
    const auto clean=save();
    step(TRAIN_FLIGHT,0);step(TRAIN_FLIGHT,0,-1);
    assert(save()==clean);
    for(int i=0;i<3;++i){
        step(TRAIN_FLIGHT,i,i);
        assert(study(i,FLIGHT_TICKS)==1050+525*i && study(i,FLIGHT_BONUS)==50-15*i);
        assert(study(i,FLIGHT_BATTLES)==1+2*i && study(i,FLIGHT_ACTIVE)==i);
    }
    corrupt(0,3);corrupt(1,1);corrupt(2,2);corrupt(3,10);corrupt(4,4);
    corrupt(4,studies::target(0));corrupt(7*3,0);
    step(ADVANCE,10); // idle
    assert(!study(0,FLIGHT_WORK_0));
    step(TRANSFER,1);
    step(ADVANCE,150);
    step(TRAIN_FLIGHT,0,1);
    step(ADVANCE,50);
    step(STUDY,0);
    step(ADVANCE,20);
    assert(study(0,FLIGHT_ACTIVE)==-1 && study(0,STUDY_WORK_0)==20);
    step(TRAIN_FLIGHT,0,2);
    step(TRAIN_FLIGHT,0,-1);
    step(ADVANCE,10);
    assert(study(0,FLIGHT_WORK_0)==150 && study(0,FLIGHT_WORK_1)==50 && !study(0,FLIGHT_WORK_2));
    step(TRAIN_FLIGHT,0);
    step(PAUSE_FLIGHT,1);step(ADVANCE,1,0,0);step(PAUSE_FLIGHT);
    step(ADVANCE,899);
    assert(study(0,FLIGHT_LEFT_0)==1 && !study(0,FLIGHT_USES));
    step(ADVANCE,1);
    assert(study(0,FLIGHT_READY)==0 && study(0,FLIGHT_USES)==1 && !study(0,FLIGHT_WORK_0));
    corrupt(0,1);corrupt(1,3);corrupt(2,0);corrupt(2,2);corrupt(4,100);
    step(TRAIN_FLIGHT,0,0,0);step(TRAIN_FLIGHT,0,1,0);
    step(STUDY,0);
    step(ADVANCE,444);
    assert(study(0,STUDY_KNOWN)==1 && study(0,FLIGHT_USES)==1 && study(1,FLIGHT_LEFT_1)==1);
    step(ADVANCE,1);
    assert(study(1,FLIGHT_USES)==3 && game(WORLD_TICKS)==1585);
    step(ADVANCE,524);
    assert(!study(2,FLIGHT_USES) && study(2,FLIGHT_LEFT_2)==1);
    step(ADVANCE,1);
    assert(study(2,FLIGHT_USES)==5 && game(WORLD_TICKS)==2110);
    for(int i=0;i<3;++i)assert(!person(i,XP) && !person(i,PERK_POINTS) && person(i,NEXT_XP)==200);
}
void skills(){
    step(-2,42);
    for(int i=0;i<3;++i)step(STUDY,i);
    step(SELECT);step(ADVANCE,180);
    assert(study(0,STUDY_RATE)==150 && study(0,STUDY_LEFT_1)==200);
    step(STUDY,0,STUDY_ASSEMBLY);step(STUDY,1,STUDY_MENTOR);step(STUDY,2,STUDY_MENTOR);
    step(ADVANCE,200);
    assert(study(1,STUDY_GROUP)==50 && study(1,STUDY_RATE)==200 && craft(-1,CRAFT_SPEED)==50);
    step(CRAFT,CRAFT_CELL,-1);
    assert(craft(0,CRAFT_REMAINING)==120);
    step(STUDY,0,STUDY_PRECISION);step(STUDY,1,STUDY_SEMINAR);
    step(ADVANCE,120);
    assert(craft(CRAFT_CELL,CRAFT_COMPLETED)==1 && study(0,STUDY_LEFT_3)==120);
    step(ADVANCE,120);
    assert(study(0,STUDY_KNOWN)==11 && study(1,STUDY_KNOWN)==21);
    assert(study(2,STUDY_GROUP)==100 && study(2,STUDY_RATE)==250 && craft(-1,CRAFT_SPEED)==100);
    step(CRAFT,CRAFT_CELL,-1);step(TRAIN_FLIGHT,2);
    assert(craft(0,CRAFT_REMAINING)==90 && study(2,FLIGHT_LEFT_0)==420);
    step(ADVANCE,90);
    assert(craft(CRAFT_CELL,CRAFT_COMPLETED)==2 && study(2,FLIGHT_WORK_0)==225);
    step(ADVANCE,330);
    assert(study(2,FLIGHT_READY)==0);
}
void combat(int origin,bool retreat){
    int baseline[field::crew]{};
    for(bool trained:{false,true}){
        step(-2,42,origin);
        if(trained)for(int i=0;i<game(ROSTER_COUNT);++i)step(TRAIN_FLIGHT,i,i%3);
        step(SELECT);step(ADVANCE,3600);step(ADVANCE,15);
        if(origin==START_SETTLERS){
            step(PORT,1);step(HIRE);step(PORT);step(REORDER,0,12);
            assert(person(12,PERSON_ID)==0 && person(0,PERSON_ID)==12);
        }
        step(DESCEND);step(PURSUE,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);
        step(TRAIN_FLIGHT,0,1,0);step(INTERCEPT);
        step(TRAIN_FLIGHT,0,1,0);
        if(retreat){
            while(game(AUTOMATIC))step(AUTO_STEP,game(ACTIVE));
            step(RETREAT,game(ACTIVE));
        }
        if(!game(OUTCOME))step(-1);
        assert(game(OUTCOME)==(retreat?RETREATED:VICTORY));
        for(int i=0;i<game(CREW_COUNT);++i){
            const int id=person(i,PERSON_ID),xp=person(i,BATTLE_XP);
            assert(xp==person(i,LAST_XP));
            if(!trained){baseline[i]=xp;continue;}
            if(id==12){assert(xp==baseline[i] && !study(id,FLIGHT_USES));continue;}
            const int extra=study(id,FLIGHT_LAST_XP);
            assert(xp==baseline[i]+extra && (retreat ? xp==0 : extra>0));
            assert(study(id,FLIGHT_USES)==1+2*(id%3)-int(extra>0));
            if(origin==START_FOUNDERS&&!retreat)std::printf("Member %d: %d + %d = %d XP, %d uses left\n",
                id,baseline[i],extra,xp,study(id,FLIGHT_USES));
        }
        if(trained && origin==START_SETTLERS)assert(!person(12,XP) && study(0,FLIGHT_USES)==1);
        const auto settled=save();
        step(RETURN_CREW);step(RETURN_CREW,0,0,0);
        if(trained){
            assert(settled[4]==41 && save()[4]==41);
            assert(study(1,FLIGHT_USES)==(retreat?3:2));
            if(origin==START_FOUNDERS&&!retreat)step(TRAIN_FLIGHT,0,FLIGHT_SERIES);
        }
    }
}
}
int main(){
    logFile=std::fopen("build/crew17.trace","w");assert(logFile);
    timings();skills();
    for(int origin:{START_FOUNDERS,START_SETTLERS})for(bool retreat:{false,true})combat(origin,retreat);
    std::fclose(logFile);
    std::printf("Crew 17 C++: %d reloads, timing, shared rates, switching, corrupt courses, XP, retreat and reserve\n",states);
}

#include "studies.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* logbook;
int steps=0;
bool held=false;
double read(int key){return readGame(GAME,0,key);}
int person(int slot,int key=PERSON_ID){return int(readGame(PERSON,slot,key));}
double study(int id,int key){return readGame(STUDIES,id,key);}
double work(int id,int course=STUDY_METHOD){return study(id,STUDY_WORK_0+course);}
double craft(int key,int i=-1){return readGame(WORKSHOP,i,key);}
Bytes save(){auto bytes=savePtr();return {bytes,bytes+saveSize()};}
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    int ok=1;
    if(command==-2){start(42,GALAXY);held=false;}
    else if(command==-1)ok=voyageAuto();
    else ok=act(command,a,b,c);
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
void travel(){
    step(-2);
    assert(study(0,STUDY_KNOWN)==0 && study(0,STUDY_AVAILABLE)==1);
    assert(study(0,STUDY_TICKS)==180 && study(STUDY_PRECISION,STUDY_NEEDS)==STUDY_ASSEMBLY);
    assert(study(3,STUDY_ACTIVE)==-1 && study(-1,STUDY_KNOWN)==-1 && study(0,999)==-1);
    refuse(STUDY,-1);refuse(STUDY,3);refuse(STUDY,0,STUDY_ASSEMBLY);
    refuse(STUDY,0,-1);refuse(STUDY,0,-2);refuse(STUDY,0,STUDY_COUNT);refuse(STUDY,0,0,1);
    step(DIALOGUE,1);step(STUDY,0);step(STUDY,1);
    refuse(STUDY,0);refuse(ADVANCE,1);step(DIALOGUE);
    step(TRANSFER,1);step(ADVANCE,75);step(PAUSE_FLIGHT,1);
    refuse(ADVANCE,1);assert(work(0)==75 && work(1)==75 && work(2)==0);
    step(PAUSE_FLIGHT);step(ADVANCE,104);
    assert(study(0,STUDY_LEFT_0)==1 && !study(0,STUDY_KNOWN));
    step(ADVANCE,1);
    assert(study(0,STUDY_KNOWN)==1 && study(0,STUDY_AVAILABLE)==6 && study(0,STUDY_ACTIVE)==-1);
    refuse(STUDY,1);refuse(STUDY,0,STUDY_PRECISION);
    step(STUDY,0,STUDY_ASSEMBLY);step(STUDY,1,STUDY_MENTOR);
    step(ADVANCE,1);step(STUDY,0,STUDY_MENTOR);step(ADVANCE,1);step(STUDY,0,-1);
    assert(work(0,STUDY_ASSEMBLY)==1.1 && work(0,STUDY_MENTOR)==1.1);
    step(STUDY,0,STUDY_ASSEMBLY);step(ADVANCE,3600);
    assert(read(WORLD_TICKS)==367 && work(0,STUDY_ASSEMBLY)==204.6 && work(1,STUDY_MENTOR)==205.7);
    step(TRANSFER,0);step(PAUSE_FLIGHT);step(ADVANCE,86);
    assert(study(0,STUDY_GROUP)==10 && study(0,STUDY_RATE)==120 && study(2,STUDY_RATE)==110);
    assert(work(0,STUDY_ASSEMBLY)==299.2 && !craft(CRAFT_SPEED));
    step(STUDY,2);step(CRAFT,CRAFT_CELL,-1);step(ADVANCE,1);
    assert(work(2)==1.1 && craft(CRAFT_SPEED)==10 && craft(CRAFT_PROGRESS,0)==1);
    step(STUDY,0,STUDY_PRECISION);step(STUDY,1,STUDY_SEMINAR);
    step(ADVANCE,1);assert(craft(CRAFT_PROGRESS,0)==2.1);
    step(ADVANCE,161);assert(craft(CRAFT_REMAINING,0)==1);
    step(ADVANCE,1);assert(craft(CRAFT_COMPLETED,CRAFT_CELL)==1 && study(2,STUDY_KNOWN)==1);
    step(ADVANCE,3600);
    assert(read(WORLD_TICKS)==734 && work(0,STUDY_PRECISION)==336 && work(1,STUDY_SEMINAR)==336);
    step(TRANSFER,1);step(PAUSE_FLIGHT);step(ADVANCE,119);
    assert(study(0,STUDY_LEFT_3)==1 && study(1,STUDY_LEFT_4)==1);
    step(ADVANCE,1);
    assert(study(2,STUDY_RATE)==130 && study(0,STUDY_CRAFT)==20 && craft(CRAFT_SPEED)==20);
    step(CRAFT,CRAFT_CELL,-1);step(STUDY,2,STUDY_MENTOR);step(ADVANCE,149);
    assert(craft(CRAFT_REMAINING,0)==1 && work(2,STUDY_MENTOR)==193.7);
    step(ADVANCE,1);assert(craft(CRAFT_COMPLETED,CRAFT_CELL)==2);
    for(int s=0;s<3;++s){
        assert(!person(s,XP) && !person(s,PERK_POINTS) && person(s,RANK)==1);
        assert(!perkInfo(s,0,PERK_SPENT) && !perkInfo(s,0,PERK_KNOWN));
    }
}
void interception(){
    step(-2);
    for(int id=0;id<3;++id)step(STUDY,id);
    for(int s=0;s<SLOT_COUNT;++s)step(STOW_ITEM,2,s,personItem(2,s,SERIAL));
    step(TRANSFER,1);step(ADVANCE,180);step(STUDY,0,STUDY_ASSEMBLY);step(ADVANCE,187);
    step(SELECT,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);
    assert(read(WORLD_TICKS)==627 && craft(CRAFT_SPEED)==10);
    step(STUDY,0,STUDY_PRECISION);step(STUDY,1,STUDY_MENTOR);step(STUDY,2,STUDY_ASSEMBLY);
    step(PAUSE_FLIGHT);step(ADVANCE,3600);
    auto stopped=[](){
        assert(read(WORLD_TICKS)==692 && work(0,STUDY_PRECISION)==67.1);
        assert(work(1,STUDY_MENTOR)==67.1 && work(2,STUDY_ASSEMBLY)==67.1);
    };
    stopped();refuse(STUDY,0,-1);refuse(ADVANCE,1);
    step(INTERCEPT);refuse(STUDY,0,-1);refuse(ADVANCE,1);stopped();
    step(-1);stopped();step(RETURN_CREW);refuse(RETURN_CREW);
    assert(person(0)==1 && person(1)==2 && read(ROSTER_COUNT)==2);
    assert(study(0,STUDY_KNOWN)==-1 && work(0)==-1 && craft(CRAFT_SPEED)==0);
    assert(work(1,STUDY_MENTOR)==67.1 && work(2,STUDY_ASSEMBLY)==67.1);
    step(PORT,1);step(HIRE,0);step(PORT);step(REORDER,0,2);
    assert(person(0)==3 && !study(3,STUDY_KNOWN) && !work(3) && study(3,STUDY_ACTIVE)==-1);
    refuse(STUDY,0);
    step(TRANSFER,0);step(PAUSE_FLIGHT);step(ADVANCE,1);
    assert(work(1,STUDY_MENTOR)==68.2 && work(2,STUDY_ASSEMBLY)==68.2 && !work(3));
}
void reserve(){
    step(-2);step(STUDY,0);step(ADVANCE,30);
    assert(!work(0));step(SELECT,0);step(ADVANCE,250);
    assert(work(0)==99);
    for(int day=0;day<3;++day){
        step(PORT,1);
        for(int i=0;i<7 && read(ROSTER_COUNT)<20;++i)step(HIRE,i);
        step(PORT);
        if(day<2){step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);}
        assert(work(0)==99);
    }
    assert(read(ROSTER_COUNT)==20 && read(CREW_COUNT)==12);
    step(REORDER,0,19);
    for(int i=1;i<20;++i)step(STUDY,i);
    step(TRANSFER,1);step(PAUSE_FLIGHT);step(ADVANCE,81);
    assert(person(19)==0 && person(0)==19 && work(19)==81 && study(0,STUDY_KNOWN)==1);
    step(STUDY,0,STUDY_ASSEMBLY);step(ADVANCE,273);
    assert(craft(CRAFT_SPEED)==10 && !person(19,XP) && !person(19,PERK_POINTS));
    for(int i=1;i<20;++i)assert(study(i,STUDY_KNOWN)==1 && work(i)==180);
}
void validation(){
    for(int mode:{CAMPAIGN,TACTICAL,DRILL,ORBIT}){
        start(42,mode);
        assert(!act(STUDY,0,0,0) && study(0,STUDY_KNOWN)==-1);
    }
    studies::School school{};
    roster::Company crew{};
    crew.reset(FOUNDERS,[](int){return 1;},false);
    assert(school.valid(crew) && school.command(0,STUDY_METHOD,0,crew));
    school.advance(crew);
    const auto row=school.records[0];
    school.records[1]=row;assert(!school.valid(crew));school.records[1]={};
    auto& x=school.records[0];
    x.active=STUDY_COUNT;assert(!school.valid(crew));x=row;
    x.work[STUDY_ASSEMBLY]=100;assert(!school.valid(crew));x=row;
    x.work[0]=studies::goal(0);assert(!school.valid(crew));x=row;
    x.work[0]=-100;assert(!school.valid(crew));x=row;
    auto newShip=school;
    auto newCrew=crew;
    assert(newCrew.swap(0,1) && newShip.valid(newCrew) && newShip.read(0,STUDY_WORK_0,newCrew)==1);
    assert(newCrew.release(1) && !newShip.valid(newCrew));
    newShip.prune(newCrew);assert(newShip.valid(newCrew) && newShip.find(0)==-1);
}
}
int main(){
    validation();
    logbook=std::fopen("build/studies.txt","w");assert(logbook);
    travel();interception();reserve();
    std::fclose(logbook);
    std::printf("12B: %d C++ restores, five courses, workshop, pause, interception, loss and 12+8 OK\n",steps);
}

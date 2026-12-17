#include "ground.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* out;
double read(int key){return readGame(GAME,0,key);}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
unsigned digest(const Bytes& data,int skip=0){
    unsigned hash=2166136261u;
    for(int i=0;i<int(data.size())-skip;++i)hash=(hash^data[i])*16777619u;
    return hash;
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void step(int cmd,int a=0,int b=0){
    const int ok=cmd==-2 ? startCampaign(unsigned(a),b) : cmd==-1 ? voyageAuto() : act(cmd,a,b,0);
    if(!ok)std::fprintf(stderr,"Command failed: %d %d %d, tick %.0f\n",cmd,a,b,read(WORLD_TICKS));
    assert(ok);
    const auto data=save();
    assert(read(CREDITS)==read(INITIAL_FUNDS)+read(REWARDS)+read(SALES)-read(OUTLAY)-read(HIRING)-read(PAYROLL));
    std::fprintf(out,"%d %d %d %u\n",cmd,a,b,digest(data));
    const auto port=read(PORT_OPEN);
    start(7,DRILL);
    assert(load(data)&&save()==data);
    if(port)assert(act(PORT,1,0,0));
}
void reject(int id){
    auto before=save(),forged=before;
    constexpr int chartWords=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    std::memcpy(forged.data()+forged.size()-4*(2+chartWords),&id,4);
    unsigned sum=digest(forged,4);
    std::memcpy(forged.data()+forged.size()-4,&sum,4);
    assert(!load(forged) && save()==before);
}
}
int main(){
    out=std::fopen("build/origins.txt","w");assert(out);
    for(int id=0;id<START_COUNT;++id){
        const bool pair=id==START_COURIERS,group=id==START_SETTLERS;
        const int people=pair?2:group?12:3,credits=pair?1400:group?1000:2400;
        for(int seed:{0,1,-1,42}){
            start(unsigned(seed),GALAXY);
            const auto prior=save();
            assert(!startCampaign(55,-1)&&!startCampaign(55,START_COUNT)&&save()==prior);
            step(-2,seed,id);
            if(!id)assert(save()==prior);
            else {reject(-1);reject(0);reject(pair?START_SETTLERS:START_COURIERS);}
            assert(read(CAMPAIGN_ORIGIN)==id&&read(WORLD_SEED)==unsigned(seed));
            assert(read(ROSTER_COUNT)==people&&read(ROSTER_LIMIT)==(pair?12:group?24:20));
            assert(read(CREDITS)==credits&&read(INITIAL_FUNDS)==credits);
            assert(read(FOOD_RATE)==2*people&&read(PROVISIONS)==(pair?75:group?100:50));
            assert(read(REPAIR_KITS)==(group?10:20)&&read(MEDICINE)==(group?10:20)&&read(AMMUNITION)==(group?20:40));
            assert(readGame(HULL,-1,HULL_ID)==(pair?SWIFT:group?ARGOS:VESPER));
            assert(!readGame(YARD,-1,YARD_SERIAL)&&!readGame(YARD,-1,YARD_EARNED));
            for(int i=0;i<people;i++){
                assert(readGame(PERSON,i,PERSON_ID)==i);
                if(group)assert(readGame(PERSON,i,BACKGROUND)>=INTERN);
                else assert(readGame(PERSON,i,BACKGROUND)==(pair?CONVOY:i));
            }
        }
        step(REORDER,0,people-1);
        step(SELECT);step(ADVANCE,250);step(PORT,1);
        if(!pair){
            step(BUY_HULL,SWIFT);
            assert(readGame(YARD,-1,YARD_EARNED)==(group?1500:1000));
            assert(read(ROSTER_LIMIT)==12);
        }
        if(!group)step(HIRE);
        step(PORT);step(DESCEND);
        assert(read(GROUND_PLANET)==0);
        step(PURSUE);step(PAUSE_FLIGHT);step(ADVANCE,3600);step(INTERCEPT);
        assert(read(SCENARIO)==TACTICAL&&read(CAMPAIGN_ORIGIN)==id);
        step(-1);step(RETURN_CREW);
        assert(read(CAMPAIGN_ORIGIN)==id&&read(INITIAL_FUNDS)==credits);
        step(-2,42,id);step(SELECT,1);step(ADVANCE,3600);
        if(readGame(FLEET,-1,FLEET_PENDING)<0){step(PAUSE_FLIGHT);step(ADVANCE,3600);}
        step(INTERCEPT);step(-1);step(RETURN_CREW);
    }
    std::fclose(out);
}

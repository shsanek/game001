// One real campaign, first uninterrupted, then imported into a different
// live scene after every command. Feed the original bytes to Wasm as well.
#include "api.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
int get(int key){return int(readGame(GAME,0,key));}
int person(int slot,int key){return int(readGame(PERSON,slot,key));}
Bytes save(){const auto* p=savePtr();return {p,p+saveSize()};}
int load(const Bytes& data,int scenario=GALAXY){
    assert(int(data.size())<=saveCapacity());
    std::memcpy(savePtr(),data.data(),data.size());
    return restoreCampaign(int(data.size()),scenario);
}
void forge(Bytes& data,int offset,unsigned value){
    auto word=[&](int i,unsigned x){
        for(int n=0;n<4;++n)data[i+n]=static_cast<unsigned char>(x>>(8*n));
    };
    word(offset,value);
    unsigned hash=2166136261u;
    const int end=int(data.size())-4;
    for(int i=0;i<end;++i)hash=(hash^data[i])*16777619u;
    word(end,hash);
}
void corrupt(){
    const auto good=save();
    assert(good[4]==39);
    const auto reject=[&](const Bytes& bytes){assert(!load(bytes)&&save()==good);};
    const int end=int(good.size());
    for(int offset:{4,8,20,end-16,end-12,end-8}){
        auto bad=good;
        forge(bad,offset,~0u);
        reject(bad);
    }
    auto bad=good;
    forge(bad,end-8,NOVA_FOCUS); // wrong module, valid skill and checksum
    reject(bad);
    bad=good;
    bad[end/2]^=1;
    reject(bad);
    reject({good.begin(),good.end()-1});
    assert(!load(good,CAMPAIGN)&&!load(good,TACTICAL)&&save()==good);
    assert(!restoreCampaign(-1,GALAXY)&&!restoreCampaign(saveCapacity()+1,GALAXY)&&save()==good);
}

struct Step { int cmd,a,b,c,ok; Bytes bytes; };
std::vector<Step> tape;
int execute(int cmd,int a,int b,int c){
    return cmd==-1?voyageAuto():cmd==-2?startCampaign(a,b):act(cmd,a,b,c);
}
void step(int cmd,int a=0,int b=0,int c=0,int ok=1){
    assert(execute(cmd,a,b,c)==ok);
    if(!ok)assert(tape.back().bytes==save());
    tape.push_back({cmd,a,b,c,ok,save()});
}
void play(){
    step(-2,42,START_FOUNDERS);
    step(SELECT);step(ADVANCE,250);step(PORT,1);step(JOB_ORDER,JOB_ACCEPT,1);
    step(TRYOUT,6);
    for(int i=0;i<6;++i)step(HIRE,i);
    step(BUY_CARGO,SUPPLY_COUNT+MOD_TICK);
    const int serial=int(readGame(CARGO,get(CARGO_COUNT)-1,SERIAL));
    step(FIT_CARGO,6,MODULE,serial);step(PORT);
    step(STUDY,4);step(CRAFT,CRAFT_CELL,-1);step(CRAFT,CRAFT_MEDICINE,-1);
    step(DESCEND);step(PURSUE);step(PAUSE_FLIGHT);step(ADVANCE,140);
    assert(get(WORLD_TICKS)==390&&readGame(FLEET,-1,FLEET_PENDING)==-1);
    step(ADVANCE,1);assert(readGame(FLEET,-1,FLEET_PENDING)==0);
    step(INTERCEPT);
    assert(get(WORLD_TICKS)==391&&readGame(UNIT,12,SPECIES)==SPARKPAW);
    bool waited=false;
    for(int i=0;i<100;++i){
        const int actor=get(ACTIVE),target=int(readGame(UNIT,12,CELL));
        if(actor==6&&previewSkill(actor,target,TICK_PUSH)){
            assert(waited);
            const int revision=get(REVISION);
            const auto prior=save();
            step(PLAN_ORDER,actor,ATTACK_SKILL,TICK_PUSH);
            step(PLAN_ORDER,actor,-1);
            assert(save()==prior);
            step(PLAN_ORDER,actor,ATTACK_SKILL,NOVA_FOCUS,0);
            step(PLAN_ORDER,actor,ATTACK_SKILL,TICK_PUSH);
            assert(get(REVISION)==revision);
            step(SELECT,target);
            assert(get(PLANNED_ACTION)==TICK_PUSH&&get(SELECTED)==target);
            step(ATTACK_SKILL,actor,target,TICK_PUSH);
            assert(get(PLANNED_COMMAND)==-1&&readGame(ACTION,0,ACTION_TYPE)==TICK_PUSH);
            break;
        }
        if(!waited&&get(CAN_WAIT)&&!get(AUTOMATIC)){
            step(WAIT,actor);
            assert(readGame(UNIT,actor,HAS_WAITED));
            waited=true;
        }else step(get(AUTOMATIC)?AUTO_STEP:END_TURN,actor);
    }
    assert(readGame(ACTION,0,ACTION_TYPE)==TICK_PUSH);
    step(-1);
    assert(get(OUTCOME)==VICTORY&&get(SAMPLE_YIELD)==1&&get(WORLD_TICKS)==391);
    assert(readGame(STUDIES,4,STUDY_WORK_0)==141&&readGame(WORKSHOP,0,CRAFT_PROGRESS)==141);
    const int meds=get(MEDICINE),xp=person(6,XP);
    step(RETURN_CREW);step(RETURN_CREW,0,0,0,0);
    assert(get(MEDICINE)==meds+1&&person(6,XP)==xp&&!readGame(JOB,-1,JOB_RETURNING));
    step(ASCEND);
    const auto goal=[](int key){return int(std::round(1000*readGame(JOB,-1,key)));};
    step(COURSE,goal(JOB_X),goal(JOB_Z));step(PAUSE_FLIGHT);step(ADVANCE,3600);
    step(PURSUE);step(PAUSE_FLIGHT);step(ADVANCE,24);
    assert(get(WORLD_TICKS)==661&&readGame(FLEET,-1,FLEET_PENDING)==-1);
    step(ADVANCE,1);step(INTERCEPT);step(-1);
    assert(get(OUTCOME)==VICTORY&&get(WORLD_TICKS)==662);
    const int haul=get(TROPHIES),stock=get(CARGO_COUNT);
    step(RETURN_CREW);step(RETURN_CREW,0,0,0,0);
    assert(haul>0&&get(CARGO_COUNT)==stock+haul&&readGame(JOB,-1,JOB_RETURNING));
    step(BERTH,6,1);step(BERTH,8,0);step(STUDY,4,STUDY_ASSEMBLY);
    const int spare=personItem(0,SPARE,SERIAL);
    step(STOW_ITEM,0,SPARE,spare);
    step(CRAFT,CRAFT_CELL,-1);step(CRAFT,CRAFT_KIT,spare);step(CRAFT,CRAFT_MEDICINE,-1);
    step(SELECT);step(PAUSE_FLIGHT);step(ADVANCE,600);step(DESCEND);
    step(PORT,1);step(INSTALL,QUARTERS);step(INSTALL,INFIRMARY);step(REORDER,6,0);
    assert(readGame(APPLICANT,6,TRIED)&&readGame(FLEET,0,FLEET_RESULT)==VICTORY);
    assert(get(CREDITS)==1242&&readGame(JOB,-1,JOB_DUE)==331);
    step(BUY_HULL,SWIFT);step(BUY_HULL,SWIFT,0,0,0);
    assert(readGame(WARD,1,WARD_PATIENT)==6&&person(0,PERSON_ID)==6&&personItem(0,MODULE,SERIAL)==serial);
    assert(readGame(STUDIES,4,STUDY_WORK_1)==266.2&&readGame(WORKSHOP,0,CRAFT_PROGRESS)==62);
    assert(readGame(WORKSHOP,0,CRAFT_SERIAL)==spare&&readGame(WORKSHOP,-1,CRAFT_COUNT)==2);
    step(JOB_ORDER,JOB_CLAIM,1);step(JOB_ORDER,JOB_CLAIM,1,0,0);
    assert(get(CREDITS)==1773);
    step(PORT);step(ASCEND);step(TRANSFER,1);step(PAUSE_FLIGHT);step(ADVANCE,30);step(ADVANCE,3600);
    assert(get(WORLD_TICKS)==1629&&get(SYSTEM_ID)==1&&!readGame(WORKSHOP,-1,CRAFT_COUNT));
    assert(readGame(WORKSHOP,CRAFT_KIT,CRAFT_COMPLETED)==1&&readGame(STUDIES,4,STUDY_KNOWN)==3);
}
}

int main(){
    play();
    FILE* out=std::fopen("build/save15.trace","wb");
    assert(out);
    for(const auto& step:tape){
        const auto& data=step.bytes;
        assert(execute(step.cmd,step.a,step.b,step.c)==step.ok&&save()==data);
        const int port=get(PORT_OPEN);
        start(7,TACTICAL);
        assert(load(data)==data[4]&&save()==data&&!get(PORT_OPEN));
        if(data[4]==39)corrupt();
        if(port)assert(act(PORT,1,0,0));
        std::fprintf(out,"%d %d %d %d %d %zu\n",step.cmd,step.a,step.b,step.c,step.ok,data.size());
        assert(std::fwrite(data.data(),1,data.size(),out)==data.size());
    }
    std::fclose(out);
    const auto last=save();
    for(int mode:{CAMPAIGN,TACTICAL,DRILL,ORBIT,COMPANY}){
        start(42,mode);
        const auto other=save();
        assert(load(last));
        assert(!load(other)&&save()==last);
    }
    std::printf("15A: %zu exact C++ resumes, both encounters, planned action, two settlements and ship purchase\n",tape.size());
}

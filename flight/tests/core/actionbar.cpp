#include "legacy.h"
#include <vector>

namespace {
using Bytes = std::vector<unsigned char>;
Bytes save() {
    const auto* p = savePtr();
    return {p,p+saveSize()};
}
int get(int key) { return int(readGame(GAME,0,key)); }
int cell(int actor) { return int(readGame(UNIT,actor,CELL)); }
unsigned reasons = 0;
void deny(int actor,int dest,int skill,int reason) {
    const auto before = save();
    assert(!previewSkill(actor,dest,skill) && actionInfo(REASON)==reason);
    assert(!act(ATTACK_SKILL,actor,dest,skill) && save()==before);
    reasons |= 1u<<reason;
}
void zones() {
    const int actor=get(ACTIVE);
    const auto before=save();
    assert(previewPath(actor,neighbor(cell(actor),0)));
    const int steps=routeInfo(0,PATH_STEPS);
    for (int type=CONTACT; type<=FOCUSED; ++type) {
        prepareZone(actor,ATTACK_SKILL,type);
        for (int k=0;k<get(TILES);++k) {
            const bool marked=readGame(TILE,k,ACTION_ZONE);
            if(!readGame(TILE,k,VISIBLE)) assert(!marked);
            if(readGame(TILE,k,OCCUPANT)>=0) assert(marked==bool(previewSkill(actor,k,type)));
        }
        assert(routeInfo(0,PATH_STEPS)==steps);
    }
    prepareZone(actor,MOVE,0);
    for(int k=0;k<get(TILES);++k)
        if(readGame(TILE,k,VISIBLE))assert(readGame(TILE,k,ACTION_ZONE)==previewPath(actor,k));
    assert(save()==before);
}
void battle(unsigned seed,std::FILE* out) {
    start(seed,TACTICAL);
    while (!get(OUTCOME)) {
        const int actor=get(ACTIVE);
        assert(get(REVISION)<1200);
        if(get(AUTOMATIC)){
            assert(act(AUTO_STEP,actor,0,0));
            continue;
        }
        int best=-1,skill=-1;
        double high=-1;
        for(int enemy=get(BATTLE_LIMIT);enemy<get(UNITS);++enemy){
            const int dest=cell(enemy);
            if(dest<0)continue;
            const bool ok=previewAttack(actor,dest);
            const int type=int(actionInfo(ACTION_TYPE)), reason=int(actionInfo(REASON));
            const double chance=actionInfo(PROBABILITY);
            if(!ok){
                if(!(reasons&(1u<<reason)))deny(actor,dest,type,reason);
            }else{
                assert(previewSkill(actor,dest,type) && chance==actionInfo(PROBABILITY));
                if(chance>high){ high=chance;best=dest;skill=type; }
            }
        }
        if(best<0)assert(act(END_TURN,actor,0,0));
        else assert(act(ATTACK_SKILL,actor,best,skill));
    }
    const auto data=save();
    assert(std::fwrite(data.data(),data.size(),1,out)==1);
}
}
int main() {
    assert(startBattle(42,SURFACE,0));
    zones();
    for(int k=0;k<get(TILES);++k)
        if(!readGame(TILE,k,VISIBLE)){ deny(0,k,PULSE,BAD_TARGET);break; }
    start(42,TACTICAL);
    zones();
    assert(act(MOVE,0,56,0));
    deny(1,62,PULSE,BAD_ACTOR);
    deny(0,56,PULSE,BAD_TARGET);
    deny(0,57,PULSE,BAD_TARGET);
    deny(0,62,CONTACT,TOO_FAR);
    for(int type:{-1,int(FOCUSED),3,2000000000})deny(0,62,type,BAD_SKILL);
    assert(previewSkill(0,62,PULSE)&&actionInfo(PROBABILITY)==15);
    assert(act(ATTACK_SKILL,0,62,PULSE) && readGame(ACTION,0,COVER_ROLL)==26);
    deny(0,62,PULSE,NO_AP);
    checkpoint("contact",0);
    deny(0,36,PULSE,POINT_BLANK);
    deny(0,62,PULSE,ENGAGED);
    assert(act(ATTACK_SKILL,0,36,CONTACT) && readGame(ACTION,0,ACTION_TYPE)==CONTACT);
    checkpoint("approach",42);
    deny(0,63,CONTACT,TOO_FAR);
    assert(act(ATTACK_SKILL,0,63,PULSE));
    assert(!readGame(ACTION,0,HIT) && readGame(ACTION,0,HIT_ROLL)==67);
    auto* out=std::fopen("build/actionbar.snapshots","wb");
    assert(out);
    battle(42,out);battle(2,out);
    assert(!std::fclose(out));
    for(int reason:{EMPTY_CELL,TIRED,OBSCURED})assert(reasons&(1u<<reason));
    std::puts("Orders C++: explicit skills, zones, denials, cover, miss and two complete encounters OK");
}

#include "combat.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <cmath>
#include <vector>

namespace {
using Bytes = std::vector<unsigned char>;
int game(int key) { return int(readGame(GAME,0,key)); }
int unit(int id,int key) { return int(readGame(UNIT,id,key)); }
int row(int key) { return int(readGame(ACTION,0,key)); }
Bytes snapshot(){
    auto data=savePtr();
    return {data,data+saveSize()};
}
void load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restore(int(data.size())) && snapshot()==data);
}
void step(int command,int a=0,int b=0,int c=0){
    assert(act(command,a,b,c));
}
void denied(int actor,int cell,int type,int reason){
    const auto before=snapshot();
    assert(!previewSkill(actor,cell,type) && actionInfo(REASON)==reason);
    assert(!act(ATTACK_SKILL,actor,cell,type) && before==snapshot());
}
void pass(){
    step(game(AUTOMATIC) ? AUTO_STEP : END_TURN,game(ACTIVE));
    load(snapshot());
}

// Buy real goods with the public campaign commands. Expensive modules
// require one completed contract and an advance on a second one.
int equip(int kind,int seed,int actor){
    start(seed,GALAXY);
    step(SELECT);step(ADVANCE,250);step(PORT,1);
    if(kind==MOD_WHIP || kind==MOD_NOVA){
        step(JOB_ORDER,JOB_ACCEPT,1);step(PORT);
        step(COURSE,int(std::round(readGame(JOB,-1,JOB_X)*1000)),int(std::round(readGame(JOB,-1,JOB_Z)*1000)));
        step(ADVANCE,3600);step(PAUSE_FLIGHT);step(ADVANCE,3600);step(INTERCEPT);
        assert(voyageAuto() && game(OUTCOME)==VICTORY);step(RETURN_CREW);
        step(SELECT);step(PAUSE_FLIGHT);step(ADVANCE,600);step(PORT,1);
        step(JOB_ORDER,JOB_CLAIM,1);step(JOB_ORDER,JOB_ACCEPT,3);
    }
    const auto mask=static_cast<itemskills::Mask>(readGame(CATALOG,kind,ACTION_MASK));
    step(BUY_CARGO,kind+SUPPLY_COUNT);
    step(FIT_CARGO,actor,MODULE,int(readGame(CARGO,game(CARGO_COUNT)-1,SERIAL)));
    step(PORT);step(DESCEND);step(PURSUE);step(PAUSE_FLIGHT);step(ADVANCE,3600);step(INTERCEPT);
    for(int n=0;n<100 && !game(OUTCOME);++n){
        if(game(ACTIVE)==actor && !game(AUTOMATIC)){
            const int where=unit(field::crew,CELL);
            bool ready=where>=0 && previewAttack(actor,where);
            for(int id=0;id<ACTION_COUNT && ready;++id)
                if(mask&(1ull<<id))ready=previewSkill(actor,id==WHIP_RETURN ? unit(actor,CELL) : where,id);
            if(ready)return where;
        }
        pass();
    }
    assert(false);
    return -1;
}

void live(){
    auto trace=std::fopen("build/itemskills.bin","wb");
    assert(trace);
    int seen=0;
    for(int kind=MOD_TICK;kind<=MOD_NOVA;++kind){
        constexpr int seeds[]={1,4,4,7,10,1,1,1,1,82};
        const int actor=kind<MOD_WHIP ? 0 : kind==MOD_WHIP || kind==MOD_NOVA ? 2 : 1;
        const int where=equip(kind,seeds[kind-MOD_TICK],actor);
        const auto before=snapshot();
        const auto mask=static_cast<itemskills::Mask>(readGame(UNIT,actor,AVAILABLE_ACTIONS));
        assert(mask==gear::spec(kind).actions && itemInfo(actor,MODULE,KIND)==kind);
        denied(actor,where,CONTACT,BAD_SKILL);
        denied(actor,where,ACTION_COUNT,BAD_SKILL);
        for(int id=0;id<ACTION_COUNT;++id){
            if(!(mask & (1ull<<id)))continue;
            ++seen;
            load(before);
            const int from=unit(actor,CELL),cell=id==WHIP_RETURN ? from : where;
            const int ap=unit(actor,AP),fatigue=unit(actor,FATIGUE),charges=unit(actor,CHARGES);
            const int condition=itemInfo(actor,MODULE,CONDITION);
            prepareZone(actor,ATTACK_SKILL,id);
            assert(readGame(TILE,cell,ACTION_ZONE) && previewSkill(actor,cell,id));
            const auto chance=actionInfo(PROBABILITY);
            assert(chance>0 && actionInfo(ACTION_TYPE)==id && before==snapshot());
            const int destination=int(actionInfo(PUSH_CELL));
            step(ATTACK_SKILL,actor,cell,id);
            assert(row(ACTION_TYPE)==id && readGame(ACTION,0,PROBABILITY)==chance);
            assert(unit(actor,AP)==(game(OUTCOME) ? 0 : ap-row(VALUE)) && unit(actor,FATIGUE)==fatigue+row(EXTRA));
            assert(unit(actor,CHARGES)==charges-row(CHARGE_COST) && row(CHARGE_COST)==itemskills::ranged(id));
            assert(itemInfo(actor,MODULE,CONDITION)==condition-row(WEAR_COST));
            if(itemskills::ranged(id))assert(row(WEAR_COST)==2);
            if(id!=WHIP_RETURN)assert(row(HIT));
            if(id==COMB_PHASE)assert(!readGame(DAMAGE,0,CRITICAL) && !readGame(DAMAGE,0,ARMOR_LOST));
            if(id==FORK_CROWN)assert(readGame(DAMAGE,0,CRITICAL));
            if(id==TICK_PUSH){
                assert(destination==row(PUSH_CELL) && unit(field::crew,CELL)==destination);
                assert(hexDistance(where,destination)==1 && readGame(DAMAGE,0,HP_LOST)==-1);
            }
            if(id==CORE_LOCK)assert(unit(field::crew,STUN_TURNS) && row(STUN_APPLIED));
            if(id==WHIP_RETURN){
                assert(unit(actor,DEFLECTING) && !row(HIT_ROLL));
                denied(actor,from,id,ACTIVE_STANCE);
            }
            const auto after=snapshot();
            load(after);
            assert(before.size()==after.size());
            std::fprintf(trace,"%zu %d %d %d\n",before.size(),actor,cell,id);
            for(auto bytes:{&before,&after})assert(std::fwrite(bytes->data(),1,bytes->size(),trace)==bytes->size());
            if(id==CORE_LOCK){
                while(game(ACTIVE)!=field::crew)pass();
                assert(!unit(field::crew,AP) && game(AUTOMATIC));
                pass();
                assert(!unit(field::crew,STUN_TURNS));
            }
            if(id==WHIP_RETURN){
                assert(itemInfo(actor,BACKUP,SWAP_REASON)==READY);
                step(EQUIP,actor,BACKUP);
                assert(!unit(actor,DEFLECTING));
                denied(actor,from,id,BAD_SKILL);
                load(after);
                bool replied=false;
                for(int n=0;n<30 && !replied && !game(OUTCOME);++n){
                    if(game(ACTIVE)==actor && previewSkill(actor,from,id))step(ATTACK_SKILL,actor,from,id);
                    else pass();
                    replied=row(EVENT)==REACTED && row(ACTION_TYPE)==WHIP_RETURN;
                }
                assert(replied && !row(VALUE) && !row(EXTRA) && !row(CHARGE_COST));
            }
        }
    }
    assert(seen==NOVA_FOCUS-TICK_TOUCH+1 && !std::fclose(trace));
}

int alwaysOne(int){return 1;}
int alwaysLast(int n){return n;}
void boundaries(){
    field::Board b{};
    for(int& pos:b.positions)pos=-1;
    b.positions[0]=58;b.positions[field::crew]=59;
    assert(b.rebuild());
    turns::Schedule queue{};
    queue.reset();
    auto& p=queue.people[0];
    auto& target=queue.people[field::crew];
    auto& kit=p.gear;
    auto equipOnly=[&](int kind){
        kit.items[MODULE]={0,kind,1};
        kit.control(b,0);
    };
    auto preview=[&](int type,int ap=9,int stamina=60){
        return hit::preview(b,0,b.positions[field::crew],ap,stamina,&kit,&queue,type);
    };
    combat::Journal journal{};
    combat::Resolution use{b,queue,journal,1,alwaysOne};
    equipOnly(MOD_TICK);
    assert(preview(TICK_PUSH).attempt.landing==60);
    target.shielded=true;
    assert(preview(TICK_PUSH).reason==IMMUNE);
    target.shielded=false;
    b.tiles[60].cover=HIGH_COVER;
    const int side=preview(TICK_PUSH).attempt.landing;
    assert(side>=0 && side!=60 && b.distance(58,side)==2);
    b.tiles[side].cover=HIGH_COVER;
    b.tiles[preview(TICK_PUSH).attempt.landing].level=2;
    assert(preview(TICK_PUSH).reason==NO_LANDING);
    equipOnly(MOD_CORE);
    assert(preview(CORE_LOCK,5).reason==NO_AP && preview(CORE_LOCK,6,29).reason==TIRED);
    assert(preview(CORE_LOCK,6,30).reason==READY);
    target.shielded=true;
    assert(use.apply(preview(CORE_LOCK).attempt,ATTACKED));
    assert(!target.stunned && !journal.rows[0].secondRoll);
    assert(!kit.items[MODULE].condition && !kit.actions() && (b.noContact&1));
    assert(preview(CORE_TOUCH).reason==BROKEN_MODULE);
    target.shielded=false;
    equipOnly(MOD_WHIP);
    p.deflecting=true;
    auto reaction=hit::contact(b,0,59,kit);
    assert(reaction.type==WHIP_TOUCH && use.apply(reaction,REACTED));
    assert(!p.deflecting && !kit.actions());
    equipOnly(MOD_GLINT);
    b.positions[field::crew]=55;assert(b.rebuild());
    assert(preview(GLINT_FOCUS).reason==READY);
    use.die=alwaysLast;
    assert(!use.apply(preview(GLINT_FOCUS).attempt,ATTACKED));
    assert(!kit.items[MODULE].condition && kit.charges()==9);
    equipOnly(MOD_NOVA);
    kit.items[BATTERY].condition=0;
    assert(preview(NOVA_PULSE).reason==EMPTY_CELL);
    equipOnly(MOD_FORK);
    assert(kit.actions()==gear::spec(MOD_FORK).actions);
    const perks::Tree specialist{perks::bit(PERK_LINK)|perks::bit(PERK_PRISM)};
    assert(hit::action(CORE_LOCK,specialist).fatigue==23);
    assert(hit::action(NOVA_PULSE,specialist).fatigue==15 && hit::action(NOVA_FOCUS,specialist).fatigue==15);
    assert(specialist.injuryLimit(12,60,false,false,WHIP_FAULT)==29);
    damage::Vitals v=damage::fixture();
    damage::Modifiers mods{};mods.locked=true;
    auto direct=damage::apply(v,COMB_PHASE,alwaysOne,60,mods);
    assert(!direct.critical() && v.body==100 && v.head==100 && v.hp==45);
}
}
int main(){
    boundaries();
    live();
    std::puts("Module actions: 21 profiles, real purchases, preview, push, stun, stance, reaction, breakage and restore OK");
}

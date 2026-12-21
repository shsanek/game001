#pragma once
#include "api.h"
#include "pace.h"
#include "debrief.h"

// Old campaigns still reconcile with the original Medium balances.
// The new budgets are calibrated to Astera’s payroll and freight rates.
namespace departure {
struct Manifest {
    int hull, credits, provisions, tools, ammo, medicine;
    int count, profession[12];
};
constexpr Manifest original[]={
    {VESPER,2400,50,20,40,20,3,{DOCKER,NAVIGATOR,OPERATOR}},
    {SWIFT,1400,75,20,40,20,2,{CONVOY,CONVOY}},
    {ARGOS,1000,100,10,20,10,12,{GROWER,GROWER,RESCUER,INTERN,INTERN,GROWER,
                                  RESCUER,CONVOY,CONVOY,INTERN,REFUGEE,REFUGEE}}
};
static_assert(sizeof(original)/sizeof(*original)==START_COUNT);
constexpr Manifest starting(int id,int cash){
    auto start=original[id];
    start.credits=cash;
    return start;
}
constexpr Manifest starts[]={starting(START_FOUNDERS,800),starting(START_COURIERS,700),
                             starting(START_SETTLERS,900)};
static_assert(sizeof(starts)/sizeof(*starts)==START_COUNT);
constexpr bool known(int id){return unsigned(id)<START_COUNT;}
constexpr const Manifest& manifest(int id,bool modern=!pace::historical){
    return (modern ? starts : original)[known(id)?id:START_FOUNDERS];
}

// Empty positions have no serial, condition or price. A changed item
// uses the same durable identity encoding as a purchase. Unchanged items
// retain their old serial, including in the historical hiring path.
struct Outfit {
    int main,helmet,suit,backup=EMPTY_GEAR,spare=EMPTY_GEAR;
    gear::Loadout preview() const {
        const auto ranged=~itemskills::contactMask;
        const bool powered=(gear::spec(main).actions|gear::spec(backup).actions)&ranged;
        const int types[]={main,backup,powered ? POWER_CELL : EMPTY_GEAR,spare,helmet,suit};
        gear::Loadout kit{{},-1,0};
        for(int s=0;s<SLOT_COUNT;++s)
            kit.items[s]={-1,types[s],s<HELMET ? gear::spec(types[s]).maximum : 0};
        kit.roundLoad=kit.load();
        return kit;
    }
};
inline void issue(roster::Member& m,const gear::Loadout& grant,int& next){
    for(int s=0;s<SLOT_COUNT;++s){
        auto& item=m.kit.items[s];
        if(item.kind==grant.items[s].kind)continue;
        item=grant.items[s];
        if(item.kind!=EMPTY_GEAR)item.serial=debrief::Cargo::make(next++,item.kind,false);
    }
    m.head=m.kit.maximum(HELMET);
    m.body=m.kit.maximum(SUIT);
    m.kit.roundLoad=m.kit.load();
}
constexpr Outfit initialKit(int id,int slot){
    constexpr int none=EMPTY_GEAR;
    constexpr Outfit founders[]={
        {MOD_GUARD,HELM_3,SUIT_3},{MOD_PIKE,HELM_2,SUIT_3},
        {MOD_GLINT,HELM_1,SUIT_2,MOD_TICK,POWER_CELL}
    };
    constexpr Outfit couriers[]={{MOD_GUARD,HELM_2,SUIT_3},{MOD_GLINT,HELM_1,SUIT_2,MOD_COMB}};
    // Consecutive pairs occupy the front and back file of each entry row.
    constexpr Outfit settlers[]={
        {MOD_GUARD,HELM_1,SUIT_3},{MOD_PIKE,HELM_1,SUIT_2},
        {MOD_TICK,HELM_1,SUIT_2},{MOD_GLINT,none,SUIT_1},
        {MOD_GUARD,HELM_2,SUIT_2},{MOD_PIKE,none,SUIT_1},
        {MOD_GUARD,HELM_1,SUIT_2},{MOD_GLINT,none,SUIT_1},
        {MOD_COMB,HELM_1,SUIT_1},{MOD_GLINT,none,none},
        {MOD_TICK,none,SUIT_1},{MOD_GLINT,none,none}
    };
    static_assert(sizeof(founders)/sizeof(Outfit)==original[START_FOUNDERS].count &&
                  sizeof(couriers)/sizeof(Outfit)==original[START_COURIERS].count &&
                  sizeof(settlers)/sizeof(Outfit)==original[START_SETTLERS].count);
    return id==START_FOUNDERS ? founders[slot] : id==START_COURIERS ? couriers[slot] : settlers[slot];
}
template<class Company,class Die>
void assemble(Company& crew,int id,Die die,int* next){
    const auto& start=manifest(id);
    for(int i=0;i<start.count;i++){
        crew.enlist(start.profession[i],1<<(i%4),die,id==START_FOUNDERS);
        if(next)issue(crew.at(i),initialKit(id,i).preview(),*next);
    }
}
// Survivors keep their original profession regardless of formation,
// promotions and hire order. Dead founders need not remain on the roster.
template<class Company>
bool matches(const Company& crew,int id){
    if(!known(id))return false;
    const auto& start=manifest(id);
    if(crew.nextId<start.count)return false;
    for(int i=0;i<crew.count;i++){
        const auto& m=crew.members[i];
        if(m.id<start.count && (m.id<0 || m.background!=start.profession[m.id]))return false;
    }
    return true;
}
}

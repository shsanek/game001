#pragma once
#include "api.h"
#include "pace.h"
#include "itemskills.h"

// Fixed campaign catalogue. Price is the value of an item at full condition,
// before local rates. Tiers describe manufacture, not current wear.
// progress-goods.md maps each new entry to its numerical source.
namespace gear {
struct Spec { int maximum, load, actions, slot, tier, value, vision=0; };
constexpr Spec module(int kind,int maximum,int load,int tier,int value) {
    return {maximum,load,itemskills::mask(kind),MODULE,tier,value};
}
// Service gear competes with the corresponding catalogue grades.
// Old ledgers and their active recruitment boards keep the original tariff.
constexpr int service[]={700,350,400,350,30,350,600};
constexpr int legacy[]={16,12,12,16,4,8,12};
static_assert(sizeof(service)/sizeof(int)==EMPTY_GEAR && sizeof(legacy)/sizeof(int)==EMPTY_GEAR);
constexpr int tariff(int kind,bool modern=!pace::historical){
    return (modern ? service : legacy)[kind];
}
constexpr Spec catalogue[] = {
    module(DUPLEX,80,8,2,tariff(DUPLEX)), module(COIL,80,6,2,tariff(COIL)),
    module(LENS,80,6,2,tariff(LENS)), module(ARC,80,10,2,tariff(ARC)),
    {10,0,0,BATTERY,1,tariff(POWER_CELL)}, {100,3,0,HELMET,2,tariff(VISOR)}, {100,6,0,SUIT,2,tariff(CASING)},
    {}, // EMPTY_GEAR
    module(MOD_TICK,36,6,1,150),
    module(MOD_COMB,40,0,1,180),
    module(MOD_FORK,72,8,2,1300),
    module(MOD_CORE,64,14,2,600),
    module(MOD_WHIP,72,8,3,2900),
    module(MOD_GLINT,48,6,1,100),
    module(MOD_RIPPLE,52,3,1,250),
    module(MOD_PRISM,80,6,2,400),
    module(MOD_TIDE,62,4,2,500),
    module(MOD_NOVA,100,6,3,2900),
    {20,0,0,HELMET,1,30},
    {40,1,0,HELMET,1,70},
    {70,4,0,HELMET,1,150},
    {90,4,0,HELMET,2,250},
    {110,5,0,HELMET,2,375},
    {120,5,0,HELMET,2,1200},
    {150,9,0,HELMET,2,800,-1},
    {200,12,0,HELMET,3,1250,-2},
    {250,17,0,HELMET,3,2200,-2},
    {300,20,0,HELMET,3,3500,-3},
    {10,0,0,SUIT,1,20},
    {30,1,0,SUIT,1,40},
    {60,4,0,SUIT,1,100},
    {90,10,0,SUIT,2,250},
    {115,12,0,SUIT,2,450},
    {120,9,0,SUIT,2,1400},
    {150,18,0,SUIT,2,1000},
    {200,22,0,SUIT,3,1600},
    {240,28,0,SUIT,3,4000},
    {320,42,0,SUIT,3,7000},
    module(MOD_PIKE,64,14,1,180),
    module(MOD_GUARD,24,10,1,150)
};
static_assert(sizeof(catalogue)/sizeof(*catalogue)==ITEM_KIND_COUNT);
constexpr bool known(int kind) { return unsigned(kind)<ITEM_KIND_COUNT && kind!=EMPTY_GEAR; }
constexpr Spec spec(int kind) { return known(kind) ? catalogue[kind] : Spec{}; }
constexpr int role(int kind) {
    const int mask=spec(kind).actions;
    if(!mask)return ROLE_NONE;
    if(!(mask&itemskills::contactMask))return ROLE_RANGED;
    if(mask&~itemskills::contactMask)return ROLE_HYBRID;
    if(mask&(1<<GUARD_WALL))return ROLE_GUARD;
    if(mask&(1<<PIKE_REACH))return ROLE_REACH;
    return ROLE_CLOSE;
}
constexpr int ceiling(int slot) {
    int result=0;
    for(const auto& item:catalogue)
        if(item.slot==slot && item.maximum>result)result=item.maximum;
    return result;
}
constexpr int info(int kind,int key,bool modern=!pace::historical) {
    if(!known(kind))return -1;
    const auto& item=catalogue[kind];
    switch(key) {
        case KIND:return kind;
        case GEAR_SLOT:return item.slot;
        case GEAR_TIER:return item.tier;
        case GEAR_VISION:return item.vision;
        case BASE_PRICE:return kind<EMPTY_GEAR ? tariff(kind,modern) : item.value;
        case MAX_CONDITION:return item.maximum;
        case BURDEN:return item.load;
        case ACTION_MASK:return item.actions;
        case COMBAT_ROLE:return role(kind);
        case PROTECTION:case ALLY_PROTECTION:
            return kind==MOD_GUARD ? itemskills::protection(false,key==ALLY_PROTECTION) : 0;
    }
    return -1;
}
}

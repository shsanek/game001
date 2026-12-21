#pragma once
#include "api.h"
#include "pace.h"
#include "itemskills.h"

// Fixed campaign catalogue. Price is the value of an item at full condition,
// before local rates. Tiers describe manufacture, not current wear.
// progress-goods.md maps each new entry to its numerical source.
namespace gear {
struct Spec { int maximum, load; itemskills::Mask actions; int slot, tier, value, vision=0; };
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
    module(MOD_FORK,72,8,2,740),
    module(MOD_CORE,64,14,2,600),
    module(MOD_WHIP,72,8,3,1550),
    module(MOD_GLINT,48,6,1,100),
    module(MOD_RIPPLE,52,3,1,190),
    module(MOD_PRISM,80,6,2,400),
    module(MOD_TIDE,62,4,2,380),
    module(MOD_NOVA,100,6,3,1950),
    {20,0,0,HELMET,1,30},
    {40,1,0,HELMET,1,70},
    {70,4,0,HELMET,1,150},
    {90,4,0,HELMET,2,250},
    {110,5,0,HELMET,2,375},
    {120,5,0,HELMET,2,620},
    {150,9,0,HELMET,2,800,-1},
    {200,12,0,HELMET,3,1250,-2},
    {250,17,0,HELMET,3,2000,-2},
    {300,20,0,HELMET,3,3000,-3},
    {10,0,0,SUIT,1,20},
    {30,1,0,SUIT,1,40},
    {60,4,0,SUIT,1,100},
    {90,10,0,SUIT,2,250},
    {115,12,0,SUIT,2,450},
    {120,9,0,SUIT,2,830},
    {150,18,0,SUIT,2,900},
    {200,22,0,SUIT,3,1600},
    {240,28,0,SUIT,3,2600},
    {320,42,0,SUIT,3,4300},
    module(MOD_PIKE,64,14,1,180),
    module(MOD_GUARD,24,10,1,150),
    module(MOD_FAN,46,5,1,180),
    module(MOD_SHEAR,72,11,2,600),
    module(MOD_BEAM,84,8,3,1850)
};
static_assert(sizeof(catalogue)/sizeof(*catalogue)==ITEM_KIND_COUNT);
constexpr bool known(int kind) { return unsigned(kind)<ITEM_KIND_COUNT && kind!=EMPTY_GEAR; }
// Settlement saves before the modern payroll keep the original price list.
// Recruitment validates inspection charges on load. Revised prices for
// gear worn by recruits only go down, so old payments still cover the fee.
constexpr int value(int kind,bool modern){
    if(!known(kind))return -1;
    if(kind<EMPTY_GEAR)return tariff(kind,modern);
    if(!modern)switch(kind){
        case MOD_FORK:return 1300;
        case MOD_WHIP:return 2900;
        case MOD_RIPPLE:return 250;
        case MOD_TIDE:return 500;
        case MOD_NOVA:return 2900;
        case HELM_6:return 1200;
        case HELM_9:return 2200;
        case HELM_10:return 3500;
        case SUIT_6:return 1400;
        case SUIT_7:return 1000;
        case SUIT_9:return 4000;
        case SUIT_10:return 7000;
    }
    return catalogue[kind].value;
}
constexpr Spec spec(int kind) {
    if(!known(kind))return {};
    auto item=catalogue[kind];
    if(pace::historical)item.value=value(kind,false);
    return item;
}
constexpr int role(int kind) {
    const auto mask=spec(kind).actions;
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
constexpr long long info(int kind,int key,bool modern=!pace::historical) {
    if(!known(kind))return -1;
    const auto& item=catalogue[kind];
    switch(key) {
        case KIND:return kind;
        case GEAR_SLOT:return item.slot;
        case GEAR_TIER:return item.tier;
        case GEAR_VISION:return item.vision;
        case BASE_PRICE:return value(kind,modern);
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

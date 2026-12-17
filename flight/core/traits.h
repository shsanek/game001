#pragma once
#include "api.h"

// The same modifiers feed the inspector, personal records and deployment.
// Survivor and Resistant are resolved by voyage.h at the injury check.
namespace character {
struct Modifier { int attr, amount; };
constexpr Modifier traits[]={
    {WILL,10},{SPEED,10},{STAMINA,10},{CLOSE_DEFENSE,5},
    {-1,0},{-1,0},{CLOSE_SKILL,5},{HEALTH,10},
    {CLOSE_SKILL,-5},{HEALTH,-10},{WILL,-10},{SPEED,-10},{WILL,-5}
};
static_assert(sizeof(traits)/sizeof(*traits)==TRAIT_COUNT);
constexpr bool compatible(int mask){
    if(unsigned(mask)>=(1u<<TRAIT_COUNT))return false;
    for(int i=0;i<TRAIT_COUNT;++i)if((mask>>i)&1)
        for(int j=i+1;j<TRAIT_COUNT;++j)if((mask>>j)&1)
            if(traits[i].attr>=0 && traits[i].attr==traits[j].attr)return false;
    return true;
}
constexpr int bonus(int mask,int attr){
    for(int i=0;i<TRAIT_COUNT;++i)
        if((mask&(1<<i)) && traits[i].attr==attr)return traits[i].amount;
    return 0;
}
}

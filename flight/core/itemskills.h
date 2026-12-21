#pragma once
#include "api.h"

// One data source for previews, AI, execution, restored journal and market.
// The references and the adaptation of individual effects are in progress-itemskills.md.
namespace itemskills {
struct Action { int ap, fatigue, range, accuracy, perCell; };
struct Effect {
    int low, high, directPercent, armorPercent;
    int power = 100;
    constexpr bool contains(int roll) const { return roll >= low && roll <= high; }
};
struct Profile {
    int module;
    Action cost;
    Effect effect;
};
constexpr Profile pulse(int module, int baseRange, int low, int high, int armor) {
    return {module,{4,15,baseRange-1,0,-4},{low,high,35,armor}};
}
constexpr Profile focus(int module, int baseRange, int low, int high, int armor) {
    return {module,{7,20,baseRange,10,-2},{low,high,40,armor,110}};
}
constexpr Profile profiles[] = {
    {ARC,     {4,10,1,10,0},{40,45,20,80}},
    pulse(COIL,7,40,60,55), focus(LENS,7,40,60,55),
    {MOD_TICK,{4,10,1,20,0},{20,35,25,100}},
    {MOD_TICK,{4,20,1,25,0},{0,0,0,0}},
    {MOD_COMB,{4, 7,1, 0,0},{15,35,20,60}},
    {MOD_COMB,{4,20,1,-15,0},{15,35,100,0}},
    {MOD_FORK,{4,13,1, 0,0},{25,55,30,100}},
    {MOD_FORK,{4,25,1, 0,0},{25,55,30,100}},
    {MOD_CORE,{6,15,1,20,0},{45,75,25,110}},
    {MOD_CORE,{6,30,1, 0,0},{45,75,40,110,50}},
    {MOD_WHIP,{4,10,1,10,0},{45,50,20,75}},
    {MOD_WHIP,{4,20,1,10,0},{45,50,20,75}},
    {MOD_WHIP,{4,25,1,-10,0},{45,50,20,75}},
    pulse(MOD_GLINT,7,30,50,50),  focus(MOD_GLINT,7,30,50,50),
    pulse(MOD_RIPPLE,6,25,40,55), focus(MOD_RIPPLE,6,25,40,55),
    pulse(MOD_PRISM,6,40,55,70),  focus(MOD_PRISM,6,40,55,70),
    pulse(MOD_TIDE,7,30,50,60),   focus(MOD_TIDE,7,30,50,60),
    pulse(MOD_NOVA,7,50,70,60),   focus(MOD_NOVA,7,50,70,60),
    {MOD_PIKE, {6,15,2,10,0},{60,80,30,100}},
    {MOD_GUARD,{4,10,1, 0,0},{20,35,25,100}},
    {MOD_GUARD,{4,20,0, 0,0},{0,0,0,0}},
    {MOD_COMB, {5,18,1,10,0},{22,32,5,180}},
    {MOD_TICK, {5,18,2,10,0},{0,0,0,0}},
    {MOD_GLINT,{5,18,5, 0,-4},{16,29,15,35}},
    {MOD_RIPPLE,{5,18,6,8,-3},{17,29,25,48}},
    {MOD_TICK,  {5,16,2,15,0},{0,0,0,0}},
    {MOD_GUARD, {5,19,1, 0,0},{18,28,18,81}},
    {MOD_FAN,   {4,13,2,18,-10},{22,34,25,48}},
    {MOD_SHEAR, {6,20,3,14, -6},{41,55,22,105}},
    {MOD_BEAM,  {5,16,3,15, -9},{32,44,32,55}},
    {MOD_BEAM,  {7,21,4,22, -5},{40,55,40,78}}
};
static_assert(sizeof(profiles)/sizeof(*profiles) == ACTION_COUNT && MINE_CHIP < 31 && ACTION_COUNT <= 53);
constexpr bool valid(int id) { return unsigned(id) < ACTION_COUNT; }
constexpr Profile profile(int id) { return valid(id) ? profiles[id] : Profile{}; }
constexpr bool spread(int id) { return id>=FAN_SWEEP && id<=BEAM_LANE; }
constexpr int angle(int id) {
    return id==BEAM_LANE ? 30 : id==SHEAR_CUT ? 60 : spread(id) ? 120 : 0;
}
constexpr int falloff(int id) {
    return id==BEAM_LANE ? 20 : id==FAN_SWEEP ? 30 : spread(id) ? 25 : 0;
}
// Reach and ranged are different families. Only a projector spends charge.
constexpr bool ranged(int id) {
    return spread(id) || id==PULSE || id==FOCUSED || id==DECK_TRIP || id==IRT_CHORD || (id>=GLINT_PULSE && id<=NOVA_FOCUS);
}
constexpr bool self(int id) { return id==WHIP_RETURN || id==GUARD_WALL; }
constexpr bool pull(int id){return id==PORT_HAUL || id==IRT_SNARE;}
constexpr int minimum(int id) { return self(id) ? 0 : spread(id) ? 1 : ranged(id) || pull(id) ? 2 : 1; }
constexpr int penalty(int id) { return id==PIKE_REACH ? -15 : 0; }
constexpr int protection(bool active,bool ally) {
    return ally ? (active ? 15 : 5) : (active ? 30 : 15);
}
constexpr int stunChance(int id) { return id == CORE_LOCK ? 75 : id==IRT_BASH ? 40 : 0; }
constexpr int impactFatigue(int id) { return id == CORE_LOCK ? 10 : id == DECK_TRIP ? 8 : id==IRT_SNARE ? 12 : 0; }
constexpr int injuryThreshold(int id) { return id == WHIP_FAULT ? 67 : 100; }
constexpr int useWear(int id) { return id >= GLINT_PULSE && ranged(id) ? 2 : 0; }
constexpr int mastery(int id) {
    if (!ranged(id)) return PERK_LINK;
    return profiles[id].cost.ap == 4 ? PERK_WAVE : PERK_PRISM;
}
// These techniques belong to the specialist. Salvaged modules
// keep the stock action list, as do reactions and ordinary attacks.
constexpr int technique(int role) {
    return role==RAIDER_MINER ? MINE_CHIP : role==RAIDER_STEVEDORE ? PORT_HAUL :
           role==RAIDER_ELECTRICIAN ? DECK_TRIP : role==CHOIR_VOICE ? IRT_CHORD :
           role==CHOIR_WEAVER ? IRT_SNARE : role==CHOIR_SENTINEL ? IRT_BASH : -1;
}
constexpr bool local(int id){return id>=MINE_CHIP && id<=IRT_BASH;}
constexpr bool displacement(int id){return id==TICK_PUSH || pull(id);}
using Mask=unsigned long long;
constexpr Mask mask(int kind) {
    if (kind == DUPLEX) return (1<<CONTACT) | (1<<PULSE);
    Mask actions = 0;
    for (int id=0; id<ACTION_COUNT; ++id)
        if (!local(id) && profiles[id].module == kind) actions |= 1ull<<id;
    return actions;
}
constexpr Mask contactMask = (1<<CONTACT) | mask(MOD_TICK) | mask(MOD_COMB) |
                            mask(MOD_FORK) | mask(MOD_CORE) | mask(MOD_WHIP) |
                            mask(MOD_PIKE) | mask(MOD_GUARD);
constexpr int first(Mask offered) {
    for (int id=0; id<ACTION_COUNT; ++id)
        if (offered & (1ull<<id)) return id;
    return CONTACT;
}
}

#pragma once
#include "ground.h"

// Civilian infrastructure still out of use after the ceasefire. Systems
// share a history, but individual ports and settlements did not suffer
// equally. No time, market inventory or campaign RNG enters this profile.
namespace war28 {
struct Condition {
    int state=-1,damage=-1;
    unsigned districts=0;
    bool has(int kind) const {return unsigned(kind)<8 && (districts&(1u<<kind));}
    int read(int key) const {
        if(key==WAR_STATE)return state;
        if(key==WAR_DAMAGE)return damage;
        if(key==WAR_DISTRICTS && state>=0)return int(districts);
        return -1;
    }
};
// Even a cluster of small ports needs a high-rise passenger hub.
// Reserve the best-developed capital of the second inner system if
// none of its other capitals has a city-sized market.
inline int transferHub(const chart::Chart& map){
    int best=-1,score=-1;
    for(int body:ground::bodies){
        const unsigned key=ground::marketKey(map.worldSeed,ground::index(map.uid(TILE,body)));
        if(key%3==2)return -1;
        const int works=int((key>>8)%6);
        if(works>score){best=body;score=works;}
    }
    return best;
}
inline Condition port(const chart::Chart& map,int uid){
    if(uid<0 || (uid>>16)!=map.system)return {};
    const int body=ground::parent(uid),town=ground::town(uid);
    const bool station=chart::station(body);
    if(station ? uid!=map.uid(TILE,body) : !ground::validUID(uid))return {};
    if(town && town>=ground::generate(map,body).size)return {};

    // Capitals and orbital docks were the first sites to regain services.
    // The local relief programme follows the parent body's repair backlog.
    const unsigned planet=intercept::mix(map.variant[body]^0xda28c975u);
    const unsigned site=intercept::mix(planet^unsigned(uid)*0x94d049bbu);
    const int change=int(planet%25)-12+(town ? int(site%23)-7 : station ? -9 : -4);
    int damage=map.warDamage+change;
    if(!map.warState)damage=0;
    else if(damage<1)damage=1;
    else if(damage>96)damage=96;
    const int state=chart::warState(damage);
    if(station)return {state,damage,0};

    const bool city=ground::marketKey(map.worldSeed,ground::index(uid))%3==2;
    const bool capital=!town;
    unsigned districts=0;
    // District ids are the persistent urban map ids. A functioning port
    // can be the sole inhabited part of a devastated city.
    if((city||capital) && state<WAR_RAVAGED)districts|=1u<<0;
    if(state>=WAR_RAVAGED)districts|=1u<<1;
    if(state>=WAR_RAVAGED || damage>=28)districts|=1u<<2;
    if(state>=WAR_RAVAGED || (state==WAR_REBUILDING && (site&1)))districts|=1u<<3;
    if(state<WAR_RAVAGED || (state==WAR_RAVAGED && (site&2)))districts|=1u<<4;
    if(state==WAR_REBUILDING || (!state && (capital||site&4)))districts|=1u<<5;
    // Former Irt relay settlements survive on one world of the outer
    // frontier and at scattered sites along the old line of contact.
    if(state && ((map.warState==WAR_DEVASTATED && body==ground::bodies[map.key%ground::perSystem]) ||
                 (site>>8)%7==0))districts|=1u<<6;
    if(city && state<WAR_RAVAGED)districts|=1u<<7;
    else if(capital && !state && map.system && body==transferHub(map))districts|=1u<<7;
    return {state,damage,districts};
}
}

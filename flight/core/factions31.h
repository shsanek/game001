#pragma once
#include "economy.h"

namespace factions {
// Operators follow the same settlements, shortages and freight chain as
// the live market. A signed employer survives a sale, a day or a jump.
struct Office {
    int owner=-1,role=-1;
};
inline Office office(const chart::Chart& map,int uid){
    const auto site=war28::port(map,uid);
    if(site.state<0)return {};
    const int body=ground::parent(uid),index=ground::index(uid);
    const bool satellite=ground::satellite(uid),station=chart::station(body);
    const economy::Port market{index,map.worldSeed,0,50};
    const commerce::District trade(map,index);
    const bool industrial=trade.makes==TITANATE || trade.makes==PHOTOFIBER || trade.makes==HELIOCLUSTER;
    const bool supplies=trade.makes==PHYTOGEL || trade.makes==CRYOSALT || trade.makes==THERMOCLOTH;
    const bool clinic=trade.makes==PHYTOGEL || trade.needs==PHYTOGEL;
    // The surviving relay enclaves trade with people. A capital with an
    // old Irt quarter still has a separate, civilian port authority.
    if(satellite && site.state>=WAR_RAVAGED && site.has(6))return {FCT_CHOIR,FCT_RELAY};
    if(site.state>=WAR_RAVAGED){
        // Evacuation docks keep a supply line for field hospitals. Salvage
        // cooperatives run the isolated piers, including abandoned yards.
        if(supplies && (station || (!satellite && market.size()==2)))
            return {FCT_SUPPLY,clinic ? FCT_CLINIC : FCT_DEPOT};
        if(site.state==WAR_RAVAGED && industrial && (station || market.facilities()>=7))
            return {FCT_REPAIR,FCT_REFIT};
        return {FCT_FREE,FCT_SCRAP};
    }
    if(satellite && !market.size() && market.facilities()<6)return {FCT_FREE,FCT_COOP};
    if(supplies || (!industrial && clinic))return {FCT_SUPPLY,clinic ? FCT_CLINIC : FCT_DEPOT};
    if(site.state==WAR_REBUILDING){
        if(station || industrial)return {FCT_REPAIR,FCT_REFIT};
        // Foamstone and resin from the surface go into the new quarters.
        return {FCT_REPAIR,FCT_REBUILD};
    }
    if(industrial)return {FCT_YARDS,station ? FCT_SHIPYARD : FCT_FOUNDRY};
    return market.size() ? Office{FCT_SUPPLY,FCT_DEPOT} : Office{FCT_FREE,FCT_COOP};
}
inline int port(const chart::Chart& map,int uid){return office(map,uid).owner;}
inline int client(const chart::Chart& map,int uid,int kind){
    if(unsigned(kind)>JOB_RAID)return -1;
    const auto desk=office(map,uid);
    if(desk.owner<0 || desk.owner==FCT_CHOIR)return desk.owner;
    switch(kind){
        // The shipping union seals outgoing loads. Local couriers on
        // the surface and isolated frontier piers use the operator's seal.
        case JOB_DELIVERY:
            return ground::satellite(uid) || desk.owner==FCT_FREE ? desk.owner : FCT_SUPPLY;
        case JOB_SHUTTLE:return desk.owner==FCT_FREE ? FCT_FREE : FCT_SUPPLY;
        case JOB_SALVAGE:
            if(desk.role==FCT_SCRAP || desk.owner==FCT_YARDS)return desk.owner;
            return FCT_REPAIR;
        case JOB_SHIFT:return desk.owner==FCT_YARDS ? FCT_YARDS : FCT_REPAIR;
        // The beacon, archive and local records belong to the port.
        default:return desk.owner;
    }
}
inline int story(const chart::Chart& map,int uid,int id){
    if(unsigned(id)>=STORY_COUNT)return -1;
    const int owner=port(map,uid);
    if(owner<0)return -1;
    switch(id){
        case STORY_CONVOY:case STORY_SALT:case STORY_WARDS:return FCT_SUPPLY;
        case STORY_DEBT:return FCT_YARDS;
        case STORY_SHAFT:return owner==FCT_FREE ? FCT_FREE : FCT_REPAIR;
        default:return owner;
    }
}
// The orbital slots are the actual fleets on the chart. The final two
// vessels are the nursery patrols, outside the pool of pirate targets.
constexpr int fleet(int id){
    return unsigned(id)>=chart::vessels ? -1 : id>=intercept::irt::first ? FCT_CHOIR : FCT_RAIDERS;
}

struct Influence {
    int ports[FCT_COUNT]{},lead=-1;
    explicit Influence(const chart::Chart& map){
        // The most ports on the interplanetary network. Break ties by
        // main routes served, then by the size of the markets on them.
        int links[FCT_COUNT]{},size[FCT_COUNT]{};
        for(int i=0;i<chart::portCount;i++){
            const int uid=map.uid(TILE,i),owner=port(map,uid);
            if(owner<0)continue;
            ++ports[owner];
            size[owner]+=economy::Port{ground::index(uid),map.worldSeed,0,50}.size();
            for(int j=0;j<map.laneCount;j++){
                const auto& lane=map.lanes[j];
                if(lane.main && (lane.a==i || lane.b==i))++links[owner];
            }
        }
        for(int i=0;i<FCT_COUNT;i++)if(ports[i]){
            if(lead<0 || ports[i]>ports[lead] || (ports[i]==ports[lead] &&
               (links[i]>links[lead] || (links[i]==links[lead] && size[i]>size[lead]))))lead=i;
        }
    }
};
inline int system(const chart::Chart& map){return Influence(map).lead;}
inline int presence(const chart::Chart& map,const intercept::Fleet& patrols){
    int mask=0;
    for(int body=0;body<chart::portCount;body++){
        mask|=1<<port(map,map.uid(TILE,body));
        if(chart::station(body))continue;
        const auto& towns=ground::generate(map,body);
        for(int i=1;i<towns.size;i++)mask|=1<<port(map,towns.id(i));
    }
    for(int i=0;i<patrols.vessels();i++)
        if(patrols.band[i].state!=DISBANDED)mask|=1<<fleet(i);
    return mask;
}
}

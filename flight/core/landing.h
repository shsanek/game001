#pragma once
#include "war28.h"
#include "galaxy.h"
#include "fauna.h"

namespace ground {
constexpr int districtWords=1+15+planets+3+planets*fauna::count*5;
// The orbital anchor stays frozen at its exact near-side position. Player
// time and the single pause flag remain owned by the campaign clock.
struct Layer {
    Map map{};
    Flight ship{};
    fauna::Packs packs{};
    unsigned visits[planets]{};
    static constexpr int words=1+Flight::words+planets+fauna::Packs::words;
    template<class V> void fields(V v){
        v(map.planet);
        ship.fields(v);
        for(auto& mask:visits)v(mask);
        packs.fields(v);
    }
    bool active() const {return map.planet>=0;}
    bool explored() const {
        for(auto mask:visits)if(mask)return true;
        return false;
    }
    bool visited(int id) const {
        return validUID(id) && (visits[serial(id>>16,parent(id))]&(1u<<town(id)));
    }
    void visit(){
        if(ship.docked()>=0)visits[map.serial()]|=1u<<ship.target;
    }
    void enter(const chart::Chart& star,int planet){
        map=generate(star,planet);
        ship.enter(map);
        packs.enter(map);
        visit();
    }
    void leave(){
        packs.leave();
        map={};
        ship={};
    }
#include "district.inc"
    bool restore(const galaxy::Cluster& cluster,const orbit::Flight& anchor){
        if(!explored())return false;
        for(int i=0;i<planets;i++)if(visits[i]){
            const auto& area=generate(cluster.atlas[i/perSystem].map,bodies[i%perSystem]);
            if((visits[i]>>area.size) || !(visits[i]&1) ||
               !(cluster.visited&(1u<<(i/perSystem))))return false;
        }
        if(!active())return map.planet==-1 && ship.target==-1 && ship.pos==Vec{} &&
            ship.goal==Vec{} && ship.heading==Vec{} && !ship.speed;
        if(!body(map.planet) || cluster.flying() || orbit::moving(anchor) ||
            anchor.target!=map.planet)return false;
        map=generate(cluster.atlas[cluster.here].map,map.planet);
        ship.radius=map.radius;
        if(!visits[map.serial()] || !ship.valid(map))return false;
        return ship.docked()<0 || visited(map.id(ship.target));
    }
    double townInfo(const galaxy::Cluster& cluster,int id,int key,int approach) const {
        const Map* area=&map;
        if(validUID(id)){
            if(!active() || id>>16!=map.system || parent(id)!=map.planet){
                area=&generate(cluster.atlas[id>>16].map,parent(id));
            }
            id=town(id);
        }else if(!active()){
            if(!body(approach))return -1;
            area=&generate(cluster.atlas[cluster.here].map,approach);
        }
        if(id<0 || id>=area->size)return -1;
        const auto& t=area->towns[id];
        switch(key){
            case WAR_STATE:case WAR_DAMAGE:case WAR_DISTRICTS:
                return war28::port(cluster.atlas[area->system].map,area->id(id)).read(key);
            case X:return t.pos.x;
            case Y:return t.pos.y;
            case NEIGHBORS:return t.neighbors;
            case Z:return t.pos.z;
            case RADIUS:return t.radius;
            case UID:return area->id(id);
            case VARIANT:return t.variant;
            case VISITED:return visited(area->id(id));
        }
        return -1;
    }
};
}

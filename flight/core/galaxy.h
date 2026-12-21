#pragma once
#include "geography.h"

namespace galaxy {
using geography::stars;
using chart::Point;
using Word=unsigned;

// Active survey and inspections stay in the v15 flight and clock payload.
// Only absent systems use these two fields. All fleets remain live.
struct Local {
    intercept::Fleet fleet;
    chart::Survey survey{};
    Word inspected=0;
    static constexpr int words=intercept::Fleet::words+chart::Survey::words+2;
    template<class Visit> void fields(Visit v){
        fleet.fields(v);
        v(survey.found);
        for(Word& cell:survey.grid)v(cell);
        v(inspected);
    }
};
struct Cluster {
    geography::Star atlas[stars]{};
    Local local[stars]{};
    bool enabled=false;
    int here=0,destination=-1;
    Word elapsed=0,visited=1;
    // The top bit of the seven-system survey selects the patrol chart.
    // Old voyages regenerate their exact routes, including signed targets.
    bool localRoutes=false;

    static constexpr int words=4+orbit::capacity+(stars-1)*Local::words;
    template<class Visit> void header(Visit v){
        v(here);v(destination);v(elapsed);
        constexpr Word flag=1u<<31;
        Word survey=visited|(localRoutes ? flag : 0);
        v(survey);
        localRoutes=survey&flag;
        visited=survey&~flag;
    }
    template<class Visit> void fields(Visit v,orbit::Flight& ship){
        for(int& id:ship.systems)v(id);
        for(int i=0;i<stars;i++)if(i!=here)local[i].fields(v);
    }

    bool flying() const {return destination>=0;}
    bool index(int id) const {return enabled && id>=0 && id<stars;}
    intercept::Fleet& fleet(){return local[here].fleet;}
    void generate(Word seed){
        enabled=true;
        geography::generate(atlas,seed);
        chart::active=atlas[here].map;
    }
    // Three belt strongholds transmit static beacons. Their guard ships
    // circle the base instead of camping the initial delivery lanes. The
    // same chart is regenerated before validating a modern voyage.
    void strongholds(bool expanded,bool choir=false){
        for(auto& star:atlas){
            auto& map=star.map;
            for(int i=7;i<=9;++i){
                auto& r=map.routes[i];
                const int size=2*i-7+int(intercept::mix(map.key+i)&1);
                r.crew=(1u<<size)-1;
                const auto axis=intercept::toward(r.base,r.watch);
                r.watch=geography::offset(r.base,axis,2.1,1.1);
                r.turn=geography::offset(r.base,axis,-1.7,-1.3);
            }
            if(expanded)geography::outposts(map);
            if(choir)geography::nurseries(map);
            if(localRoutes)geography::approaches(map);
        }
        chart::active=atlas[here].map;
    }
    void reset(Word seed,bool generated,bool strong=false){
        if(!generated){
            chart::active=chart::classic();
            fleet().reset(seed);
        }else{
            generate(seed);
            localRoutes=strong;
            if(strong)strongholds(true,true);
            for(int i=0;i<stars;++i){
                auto& map=atlas[i].map;
                local[i].fleet.reset(map.key,map.entry,map,!i);
            }
        }
        orbit::reset(seed);
    }
    double distance(int id) const {return intercept::distance(atlas[here].pos,atlas[id].pos);}
    Word total() const {return flying() ? geography::duration(distance(destination)) : 0;}
    Point position() const {
        auto a=atlas[here].pos;
        if(!flying())return a;
        auto b=atlas[destination].pos;
        double f=double(elapsed)/total();
        return {a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f};
    }
    double read(int id,int key) const {
        if(!index(id))return -1;
        const auto& star=atlas[id];
        switch(key){
            case X:return star.pos.x;
            case Z:return star.pos.z;
            case RADIUS:return star.radius;
            case WAR_STATE:return star.map.warState;
            case WAR_DAMAGE:return star.map.warDamage;
            case STAR_TYPE:return star.type;
            case VARIANT:return star.map.key;
            case VISITED:return (visited>>id)&1u;
            case TILES:return chart::portCount;
            case DISTANCE:return distance(id);
            case DURATION:return geography::duration(distance(id));
            case DISCOVERIES:return __builtin_popcount(id==here ? orbit::state.survey.found : local[id].survey.found);
        }
        return -1;
    }
    bool depart(orbit::Flight& ship,int id){
        if(!index(id) || id==here || flying() || ship.revision>=0xfffffffeu)return false;
        destination=id;
        fleet().depart();
        auto heading=intercept::toward(atlas[here].pos,atlas[id].pos);
        ship.hx=heading.x;ship.hz=heading.z;
        ship.target=-1;ship.gx=ship.x;ship.gz=ship.z;ship.speed=0;
        ++ship.revision;
        orbit::logEvent(DEPARTED_SYSTEM,id);
        return true;
    }
    // Called exactly once per world tick. Until arrival the old survey stays
    // unchanged and no fleet can see the ship. On the arrival tick the new
    // fleet is processed by the usual local contact check, never twice.
    void advance(orbit::Flight& ship,Word& inspected,Word ticks,int stage=0){
        if(!enabled)return;
        if(flying() && ++elapsed==total()){
            local[here].survey=ship.survey;
            local[here].inspected=inspected;
            here=destination; destination=-1; elapsed=0;
            visited|=1u<<here;
            chart::active=atlas[here].map;
            auto p=chart::active.entry;
            ship.x=ship.gx=p.x;ship.z=ship.gz=p.z;
            ship.survey=local[here].survey;
            ship.survey.observe(p.x,p.z,ship.seed);
            inspected=local[here].inspected;
            ship.paused=1;
            ++ship.revision;
            orbit::logEvent(REACHED_SYSTEM);
        }
        for(int i=0;i<stars;i++)if(i!=here || flying())
            local[i].fleet.remoteTick(atlas[i].map,ticks,stage);
    }

    bool validHeader() const {
        return index(here) && (destination==-1 || (index(destination) && destination!=here)) &&
               (visited&1) && (visited&(1u<<here)) && !(visited>>stars);
    }
    bool valid(const orbit::Flight& ship,Word ticks,int docked,bool landed=false,int stage=0) const {
        if(!enabled)return local[0].fleet.valid(ship,ticks,docked);
        if(localRoutes && !local[here].fleet.choir)return false;
        // A v16–39 voyage can already have made part of the trip with
        // the old drive. Only whole legacy steps can predate the change.
        const Word minimumTicks=elapsed/pace::stellar+elapsed%pace::stellar;
        if(flying() ? (elapsed>=total() || minimumTicks>ticks || orbit::moving(ship) ||
                       ship.target!=-1 || ship.revision==~0u) : elapsed!=0)return false;
        for(int i=0;i<stars;i++){
            const auto& m=local[i];
            if(!m.fleet.valid(ship,ticks,docked,atlas[i].map,i==here && !flying() && !landed,stage))return false;
            if(i!=here && ((m.survey.found>>chart::regionCount) || (m.inspected&~m.survey.found)))return false;
            if(!(visited&(1u<<i))){
                if(m.survey.found || m.inspected)return false;
                for(auto cell:m.survey.grid)if(cell)return false;
                for(auto& g:m.fleet.band)if(g.known || g.result)return false;
                for(auto& link:m.fleet.links)if(link.visits)return false;
            }
        }
        for(Word age=0;age<orbit::capacity && age<=ship.revision;age++){
            int n=(ship.revision-age)%orbit::capacity;
            int id=ship.systems[n];
            auto event=ship.log[n].event;
            if(!index(id) || (event==STARTED && id))return false;
            if(!age && ((event==DEPARTED_SYSTEM)!=flying() || id!=(flying() ? destination : here)))return false;
            if((age || !flying()) && !(visited&(1u<<id)))return false;
        }
        return true;
    }
};
}

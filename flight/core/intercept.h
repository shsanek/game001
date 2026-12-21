#pragma once
#include "chart.h"
#include "pace.h"
#include "intercept_api.h"

namespace intercept {
using chart::Point;
using Word = unsigned;

// Original sector fixtures for stage 10. Each band leaves its own hideout;
// no roll on the player's course and no contract budget for roaming ships.
// The first three patrols are scouts, the remote ones have larger crews.
// Formation bits address slots 12..23 of the tactical board.
using chart::Route;
// Only this adapter knows the stage-10 chart. The first three hideouts are
// relative to local ports. The other routes follow the axes of a nebula or
// belt. A generated system can supply its camps through routeFor directly.
struct Camp { bool port; int anchor; Route pattern; };
constexpr Camp camps[] = {
    {true,0,{{ 6.6,-10.6}, { 6.6,-3.6}, { 9,-3.6},   1}},
    {true,1,{{-1.9,    2}, {-7.9,   6}, {-4.9,9},   3}},
    {true,2,{{   0, -6.5}, {  -6,-2.5}, {-3,-.5},   1}},
    {false,0,{{-.34,-.9}, {.06,.91}, {.31,-.34}, 5}},
    {false,4,{{-.36,.05}, {.3,-.14}, {0,-.52},   3}},
    {false,5,{{-.42,-.08},{.5,.16},  {.08,-.2},  7}},
    {false,6,{{-.5,.25},  {.5,0},    {.07,.26}, 13}},
    {false,7,{{-.56,.34}, {.44,-.26},{.014,.35},15}},
    {false,1,{{.6,-.72},  {-.42,-.1},{.5,.35},  19}},
    {false,2,{{-.32,.42}, {.36,-.26},{-.07,-.62},63}}
};
constexpr int count = sizeof camps / sizeof *camps;
static_assert(count==chart::patrols,"patrol slots");
// Days are the displayed, one-based dates. Remote hideouts recruit first.
// The introductory scout, watch beacon and veterans retain their roles.
constexpr int musterDays[]={12,32,70,120};
constexpr int wave(int day){
    int n=0;
    for(int from:musterDays)n+=day>=from;
    return n;
}
inline Word formation(const Route& route,int id,int stage){
    if(!stage || !id || id==7)return route.crew;
    const int initial=__builtin_popcount(route.crew);
    const int limit=id==9 ? 12 : id==8 ? 10 : id==1 ? 4 : 6;
    const int delay=id>=8 ? 2 : route.base.x*route.base.x+route.base.z*route.base.z<1600 ? 1 : 0;
    if(stage<=delay)return route.crew;
    const int size=initial+stage-delay;
    return (1u<<(size>limit ? limit : size))-1;
}
inline Route routeFor(int id,const chart::Chart& map=chart::active){
    if(map.system>=0)return map.routes[id];
    const auto& camp=camps[id];
    const auto point=[&](Point p){
        if(!camp.port)return map.regions[camp.anchor].point(p.x,p.z);
        const auto& center=map.ports[camp.anchor];
        return Point{center.x+p.x,center.z+p.z};
    };
    const auto& r=camp.pattern;
    return {point(r.base),point(r.watch),point(r.turn),r.crew};
}
constexpr double contactRadius=1.45; // test ship envelopes, sector units
inline double distance(Point a,Point b){
    const double x=a.x-b.x,z=a.z-b.z;
    return __builtin_sqrt(x*x+z*z);
}
inline Point toward(Point a,Point b) {
    double d=distance(a,b);
    return d ? Point{(b.x-a.x)/d,(b.z-a.z)/d} : Point{1,0};
}
inline Word mix(Word key){
    key=(key^(key>>16))*0x7feb352du;
    key=(key^(key>>15))*0x846ca68bu;
    return key^(key>>16);
}
inline double sight(Point p){
    return chart::baseRadius*chart::terrain[chart::mediumAt(p.x,p.z)].sight;
}
inline int fieldAt(Point p,int docked,int id,int& location){
    if(docked>=0 && !chart::station(docked)){
        location=docked;
        return SURFACE;
    }
    if(chart::mediumAt(p.x,p.z)==ASTEROIDS){
        location=chart::regionAt(p.x,p.z);
        return ASTEROID;
    }
    location=101+id+(chart::active.system>0 ? 100*chart::active.system : 0); // persistent hull numbers, distinct from both training hulls
    return DECK;
}

// More distant camps may send a strong crew on a longer sortie. Its
// leash covers the route and a short chase, never the entire system.
inline double reach(const Route& r){
    if(r.leash>0)return r.leash;
    const double a=distance(r.base,r.watch),b=distance(r.base,r.turn);
    const double span=a>b ? a : b;
    return span>18 ? span+5 : 23;
}

// Keep the full docking ring open, including the first leg out of port.
// A captain who explicitly chases a visible patrol can waive the protection.
inline bool protectedOrbit(Point p,const chart::Chart& map=chart::active){
    if(map.system<0 || pace::historical)return false;
    for(int i=0;i<chart::portCount;i++){
        const auto& port=map.ports[i];
        const double dx=port.x-p.x,dz=port.z-p.z,r=chart::dockingRadius(map,i)+1.2;
        if(dx*dx+dz*dz<=r*r)return true;
    }
    return false;
}

struct Group {
    Point pos, heading;
    Word mask;
    int leg, state, visible, warned, known, result, contract;
    // Disbanded ships use 0..6 for the replacement countdown. A destroyed
    // relay leaves the slot permanently empty, even away from this system.
    static constexpr int silenced=7;
    bool disabled() const {return state==DISBANDED && leg==silenced;}
    void disable(){
        state=DISBANDED;leg=silenced;mask=0;visible=warned=0;known=1;result=VICTORY;
    }

    static constexpr int words=16;
    template<class Visit> void fields(Visit v){
        // Use the same binary64 wire order as ORBIT on all hosts.
        const auto real=[&](double& value){
            unsigned long long bits;
            __builtin_memcpy(&bits,&value,8);
            Word low=Word(bits),high=Word(bits>>32);
            v(low);v(high);
            bits=low|(static_cast<unsigned long long>(high)<<32);
            __builtin_memcpy(&value,&bits,8);
        };
        real(pos.x);real(pos.z);real(heading.x);real(heading.z);
        v(mask);v(leg);v(state);v(visible);v(warned);v(known);v(result);v(contract);
    }
    bool reinforced(const Route& route) const {return mask>route.crew && route.crew<63;}
    double alert(const Route& route,chart::Factors terrain,bool roads) const {
        return chart::baseRadius*terrain.sight*(state==HUNTING || reinforced(route) ? 1 : roads ? .86 : .75);
    }
    // Tracking a patrol enables a masked approach. A crew that has
    // already acquired the ship keeps its existing scanner lock.
    double detection(const Route& route,chart::Factors terrain,bool roads,double signature) const {
        return alert(route,terrain,roads)*(state==HUNTING || signature<0 ? 1 : signature);
    }
    void move(const Route& route,Point player,chart::Factors terrain,bool roads,double hz,int pursuit=0){
        const bool extra=roads && reinforced(route);
        const auto to=state==HUNTING ? player : state==GOING_HOME || !leg ?
                       route.base : extra && leg==3 ? route.crossing : (leg&1) ? route.watch : route.turn;
        const double d=distance(pos,to);
        if(d>0)heading=toward(pos,to);
        // A scout can cut across a lane but cannot outpace the player in open space.
        const double speed=extra ? (state==HUNTING ? 7.35 : 5.2) :
            (roads ? (state==HUNTING ? 6.55 : 5.2) : 3.45)-.18*__builtin_popcount(mask);
        const double step=speed*terrain.speed/hz*(state==HUNTING ? 1.+.01*pursuit : 1.);
        if(d<=step){
            pos=to;
            // Watch several crossings between trips back to the base.
            if(state==PATROLLING)leg=(leg+1)%(roads ? 7 : 3);
            if(state==GOING_HOME)state=DISBANDED;
        }else{
            pos.x+=step*heading.x;
            pos.z+=step*heading.z;
        }
    }
    // The patrol sees nearby ships and has no access to the manifest or orders.
    void advance(const Route& route,Point player,double radius,bool& warn,
                 const chart::Chart& map=chart::active,bool sheltered=false,bool berthed=false,double signature=-1,int pursuit=0){
        if(radius>=0 && distance(route.base,player)<=radius)known=1;
        if(state==DISBANDED)return;

        const bool roads=map.system>=0 && !pace::historical;
        const auto terrain=chart::terrain[chart::mediumAt(pos.x,pos.z,map)];
        if(radius>=0 && state!=GOING_HOME){
            const double range=detection(route,terrain,roads,signature);
            state=!sheltered && distance(pos,player)<=range && distance(route.base,player)<(roads ? reach(route) : 23) ?
                  HUNTING : PATROLLING;
        }
        // A masked approach ends at the exact moment of detection. A
        // last step across a mine or warehouse boundary would otherwise
        // turn a scanner lock into a distant ground mission.
        if(signature<0 || state!=HUNTING)
            move(route,player,terrain,roads,60*(radius<0 || !roads ? 1 : pace::system),pursuit);
        if(radius<0)return; // Remote traffic has no player to spot.
        const double separation=distance(pos,player);
        visible=state!=DISBANDED && separation<=radius;
        if(sheltered && berthed)warned=0;
        else if(visible && !warned && !result){warn=true;warned=1;}
        // Don't re-pause for the same signal at a belt boundary.
        if(separation>radius+chart::baseRadius)warned=0;
    }
};
#include "irt.inc"
struct Fleet {
    Group band[chart::vessels]{};
    bool choir=false;
    irt::Link links[irt::count]{};
    bool expanded=false;
    Word world=0, stamp=0;
    int contact=-1, tracking=-1, ground=-1, place=-1;
    static constexpr int words=6+count*Group::words;
    template<class Visit> void fields(Visit v){
        v(world);v(stamp);v(contact);v(tracking);v(ground);v(place);
        for(int i=0;i<count;++i)band[i].fields(v);
    }
    static constexpr int extraWords=(chart::routeLimit-count)*Group::words;
    template<class Visit> void outposts(Visit v){
        for(int i=count;i<chart::routeLimit;++i)band[i].fields(v);
    }
    static constexpr int choirWords=irt::count*irt::Link::words;
    template<class Visit> void choirFields(Visit v){
        for(int i=0;i<irt::count;++i){
            band[irt::first+i].fields(v);
            links[i].fields(v);
        }
    }
    // groups() is the pirate pool used by contracts, risks and stories.
    int vessels() const {return choir ? chart::vessels : groups();}
    bool alien(int id) const {return choir && id>=irt::first && id<chart::vessels;}
    int groups() const {return expanded ? chart::routeLimit : count;}
    bool index(int id) const {return id>=0 && id<vessels();}
    void reset(Word key,Point origin={},const chart::Chart& map=chart::active,bool local=true){
        *this={};
        world=key;
        expanded=map.routes[count].crew!=0;
        choir=map.routes[irt::first].crew!=0;
        for(int i=0;i<vessels();i++){
            const auto route=routeFor(i,map);
            auto& g=band[i];
            g.pos=route.base;
            g.mask=route.crew;
            g.visible=g.warned=g.known=local && distance(origin,g.pos)<=(alien(i) ? irt::scan(sight(origin)) : sight(origin));
            g.contract=-1;
            g.leg=(mix(world+i)&1)+1;
            g.heading=toward(g.pos,g.leg==1 ? route.watch : route.turn);
        }
    }
    // A vanished band's leg slot is unused in transit. Count four to six
    // complete days at its existing base before a new crew can sail. Never
    // replace a signed target until the bounty has been settled or cancelled.
    void restock(const chart::Chart& map,bool present,Point player,int stage=0){
        for(int i=0;i<groups();++i){
            auto& g=band[i];
            if(g.state!=DISBANDED || g.contract>=0 || g.disabled())continue;
            if(g.leg<4+i%3){++g.leg;continue;}
            const auto& route=map.routes[i];
            // Never launch a replacement on top of a ship watching the base.
            if(present && distance(player,route.base)<=sight(player))continue;
            g.state=PATROLLING;
            g.pos=route.base;
            g.mask=formation(route,i,stage);
            g.result=ONGOING;
            g.leg=1;
            g.heading=toward(g.pos,route.watch);
            g.warned=0;
        }
    }
    void depart(){
        cancel();
        for(auto& link:links)link.clearance=0;
        for(auto& g:band){
            g.visible=g.warned=0;
            if(g.state==HUNTING)g.state=PATROLLING;
        }
    }
    // Returning from a surface excursion redisplays the current orbital
    // traffic without giving any vessel a second movement or combat tick.
    void reveal(Point player){
        for(int i=0;i<vessels();++i){
            const double radius=alien(i) ? irt::scan(sight(player)) : sight(player);
            auto& g=band[i];
            if(distance(routeFor(i).base,player)<=radius)g.known=1;
            g.visible=g.state!=DISBANDED && distance(g.pos,player)<=radius;
            g.warned=g.visible && !protectedOrbit(player);
        }
    }
    // Muster only on an actual return to base. A visible crew, a pursuit
    // and a signed target all retain the exact formation already observed.
    void muster(int i,const Route& route,int stage){
        auto& g=band[i];
        if(stage && g.leg==1 && g.state==PATROLLING && !g.visible && g.contract<0 &&
           g.pos.x==route.base.x && g.pos.z==route.base.z)
            g.mask=formation(route,i,stage);
    }
    void remoteTick(const chart::Chart& map,Word ticks=0,int stage=0){
        if(ticks%pace::system)return;
        bool warn=false;
        for(int i=0;i<groups();++i){
            band[i].advance(map.routes[i],{},-1,warn,map);
            muster(i,map.routes[i],stage);
        }
        for(int i=irt::first;i<vessels();++i)
            links[i-irt::first].advance(band[i],map.routes[i],i,map,{},-1,false,false,warn);
    }
    int pending() const {return contact;}
    Word mask() const {return index(contact) ? band[contact].mask : 0;}
    Word seed() const {return mix(world ^ mix(stamp) ^ mix(Word(contact)+1));}
    int site() const {return ground;}
    int location() const {return place;}
    void cancel(){ tracking=-1; }
    template<class Ship> bool pursue(int id,const Ship&){
        if(!index(id) || contact>=0 || tracking==id || !band[id].visible || band[id].result)return false;
        tracking=id;
        return true;
    }
    // Stage 11 can designate a real roaming target. Completion is queried by
    // stable group id and contract id, never by the number of ships in view.
    bool assign(int id,int contract){
        if(!index(id)||alien(id)||contract<0||contact>=0||band[id].result||band[id].contract>=0)return false;
        for(int i=0;i<groups();++i)if(band[i].contract==contract)return false;
        band[id].contract=contract;
        return true;
    }
    bool unassign(int id,int contract){
        if(!index(id)||alien(id)||contract<0||contact>=0||band[id].contract!=contract)return false;
        band[id].contract=-1;
        return true;
    }
    template<class Ship> bool tick(Ship& ship,Word ticks,int docked,int stage=0,
                                  double signature=-1,int pursuit=0,int passage=0){
        if(contact>=0)return true;
        const Point player{ship.x,ship.z};
        const double radius=sight(player);
        const bool shelter=protectedOrbit(player);
        double best=contactRadius;
        bool warn=false;
        int attack=-1;
        for(int i=0;i<groups();i++){
            auto& g=band[i];
            const bool safe=shelter && tracking!=i;
            const auto route=routeFor(i);
            const bool closing=tracking==i && signature>=0;
            g.advance(route,player,radius,warn,chart::active,safe,docked>=0,closing ? signature : -1,pursuit);
            if(tracking!=i)muster(i,route,stage);
            if(!g.visible || g.result || safe)continue;
            const double d=distance(g.pos,player);
            if(d<=best){contact=i;best=d;}
            // A patrol attacks a pursuer as soon as its sensors lock.
            // A warehouse, mine or surface meeting still requires arrival.
            if(closing && g.state==HUNTING && docked<0)attack=i;
        }
        if(contact<0)contact=attack;
        // A pirate already in contact takes precedence. An alien within
        // hailing distance can try again after the battle.
        for(int i=irt::first;i<vessels();++i){
            auto& link=links[i-irt::first];
            if(link.advance(band[i],chart::active.routes[i],i,chart::active,player,radius,
                            shelter,tracking==i,warn,passage) && contact<0){
                contact=i;
                link.invited=tracking==i;
            }
        }
        if(contact>=0){
            cancel();
            stamp=ticks;
            if(alien(contact)){ground=DECK;place=irt::deck(chart::active,contact);}
            else ground=fieldAt(player,docked,contact,place);
            ship.paused=1;
            return true;
        }
        if(tracking>=0){
            const auto& g=band[tracking];
            // Never disclose a hidden target's subsequent movement. The
            // courier can finish flying to the last observed position.
            if(!g.visible)cancel();
            else {ship.gx=g.pos.x;ship.gz=g.pos.z;}
        }
        if(warn)ship.paused=1;
        return false;
    }
    bool boarding() const {return alien(contact) && links[contact-irt::first].boarding;}
    bool clash(){
        if(!alien(contact))return false;
        auto& link=links[contact-irt::first];
        if(link.accepted || link.boarding)return false;
        link.boarding=1;
        return true;
    }
    bool reply(bool accept,chart::Survey& survey){
        if(!alien(contact) || boarding())return false;
        auto& link=links[contact-irt::first];
        if(accept && !link.accepted){
            // A single, real survey coordinate. Exploration and the
            // INVESTIGATED flag still require flying to the signal.
            int nearest=-1;
            double best=1.e6;
            for(int i=0;i<chart::regionCount;++i)if(!survey.known(i)){
                const auto d=distance(band[contact].pos,chart::signal(world,i));
                if(d<best){nearest=i;best=d;}
            }
            if(nearest>=0)survey.found|=1u<<nearest;
            link.accepted=1;
        }
        ++link.visits;
        link.invited=0;
        link.clearance=1;
        band[contact].state=PATROLLING;
        contact=ground=place=-1;
        stamp=0;
        return true;
    }
    bool finish(int result,Word alive){
        if(contact<0 || result<VICTORY || result>RETREATED || (alive&~mask()))return false;
        auto& g=band[contact];
        if(alien(contact)){
            if(!boarding() || (!alive && result!=VICTORY))return false;
            auto& link=links[contact-irt::first];
            ++link.visits;
            link.boarding=link.invited=0;
            g.mask=alive;
            if(alive){
                // Even on a rout the surviving berths still belong to this
                // ship. Permit one separation before another interception.
                link.clearance=1;
                g.state=PATROLLING;
            }else{
                link.clearance=0;
                g.state=DISBANDED;
                g.result=VICTORY;
                g.visible=g.warned=0;
            }
            contact=ground=place=-1;
            stamp=0;
            return true;
        }
        g.result=result;
        g.mask=alive;
        // A routed patrol is gone. Other survivors disengage and return to
        // their base under their own power without triggering a second fight.
        g.state=result==VICTORY || !alive ? DISBANDED : GOING_HOME;
        if(g.state==DISBANDED)g.visible=0;
        if(!pace::historical && chart::active.system>=0)g.leg=0;
        contact=ground=place=-1;
        stamp=0;
        return true;
    }
    double read(int id,int key) const {
        if(id==-1){
            if(key==FLEET_PENDING)return contact;
            if(key==FLEET_TRACK)return tracking;
            if(contact<0)return -1;
            switch(key){
                case FLEET_SEED:return seed();
                case FLEET_SITE:return ground;
                case FLEET_LOCATION:return place;
                case FLEET_TICK:return stamp;
            }
        }
        if(!index(id))return -1;
        const auto& g=band[id];
        if(key==FLEET_IRT)return alien(id) ? irt::hull(id) : IRT_NONE;
        if(alien(id)){
            const auto& link=links[id-irt::first];
            if(key==FLEET_BEACON_X)return routeFor(id).base.x;
            if(key==FLEET_BEACON_Z)return routeFor(id).base.z;
            if(key==FLEET_VISITS)return link.visits;
            if(key==FLEET_PASS)return link.accepted;
            if(key==FLEET_INVITED && contact==id)return link.invited;
            if(key==FLEET_BOARDING)return link.boarding;
            if(g.visible && key>=FLEET_IRT_NAME0 && key<=FLEET_IRT_NAME5){
                int seat=key-FLEET_IRT_NAME0;
                return (g.mask&(1u<<seat)) ? irt::name(world,id,seat) : -1;
            }
            if(g.visible && key>=FLEET_IRT_ROLE0 && key<=FLEET_IRT_ID5){
                const bool role=key<FLEET_IRT_ID0;
                const int seat=key-(role ? FLEET_IRT_ROLE0 : FLEET_IRT_ID0);
                if(!(g.mask&(1u<<seat)))return -1;
                return role ? double(irt::role(world,id,seat)) : double(irt::profile(world,id,seat));
            }
        }
        switch(key){
            case FLEET_VISIBLE:return g.visible;
            case FLEET_BASE:return g.known;
            case FLEET_DISABLED:return g.known && !alien(id) ? int(g.disabled()) : -1;
            case FLEET_BASE_X:return g.known ? routeFor(id).base.x : -1;
            case FLEET_BASE_Z:return g.known ? routeFor(id).base.z : -1;
            case FLEET_RESULT:return g.result;
            case FLEET_CONTRACT:return g.contract;
        }
        if(!g.visible)return -1;
        switch(key){
            case FLEET_X:return g.pos.x;
            case FLEET_Z:return g.pos.z;
            case FLEET_DX:return g.heading.x;
            case FLEET_DZ:return g.heading.z;
            case FLEET_STATE:return g.state;
            case FLEET_SIZE:return __builtin_popcount(g.mask);
            case FLEET_MASK:return g.mask;
        }
        return -1;
    }
    template<class Ship> bool valid(const Ship& s,Word ticks,int docked,
                                    const chart::Chart& map=chart::active,bool local=true,int stage=0) const {
        if(!local && (contact!=-1 || tracking!=-1))return false;
        if(world!=(map.system>=0 ? map.key : s.seed) || (tracking!=-1 && !index(tracking)) ||
           (contact!=-1 && !index(contact)))return false;
        const Point player{s.x,s.z};
        for(int i=0;i<vessels();i++){
            const double radius=alien(i) ? irt::scan(sight(player)) : sight(player);
            const auto& g=band[i];
            const auto route=routeFor(i,map);
            if(!(distance(route.base,g.pos)<=reach(route)+.1 &&
                 __builtin_fabs(distance({},g.heading)-1)<1.e-8))return false;
            if(alien(i)){
                const auto& link=links[i-irt::first];
                if(!link.valid(g,route,i,ticks,i==contact) || Word(g.warned)>1 || Word(g.known)>1)return false;
                if(!local){
                    if(g.visible || g.warned || link.clearance || g.state==HUNTING)return false;
                }else if(g.state!=DISBANDED && (g.visible!=int(distance(player,g.pos)<=radius) ||
                         (!g.known && distance(route.base,player)<=radius)))return false;
                continue;
            }
            if(g.disabled() && (!g.known || g.visible || g.warned || g.mask || g.result!=VICTORY || g.contract!=-1))return false;
            const int maxLeg=map.system<0 || pace::historical ? 2 : g.disabled() ? Group::silenced : g.state==DISBANDED ? 4+i%3 : 6;
            if(g.leg<0 || g.leg>maxLeg || g.state<PATROLLING || g.state>DISBANDED ||
               g.contract<-1 || g.result<ONGOING || g.result>RETREATED ||
               (g.mask&~formation(route,i,stage)) || Word(g.warned)>1 || Word(g.known)>1)return false;
            bool intact=g.mask==route.crew;
            for(int n=1;n<=stage && !intact;n++)intact=g.mask==formation(route,i,n);
            if(g.result==ONGOING ? (g.state>HUNTING || !intact) :
               (g.state<GOING_HOME || (g.state==GOING_HOME && (g.result==VICTORY || !g.mask))))return false;
            if(g.contract>=0)for(int j=0;j<i;j++)if(band[j].contract==g.contract)return false;
            if(!local){
                if(g.visible || g.warned || g.state==HUNTING)return false;
                continue;
            }
            const double d=distance(player,g.pos);
            // A second patrol can coincide with the just-settled one. Only
            // the next accepted tick may test another vessel for contact.
            if(g.visible!=int(g.state!=DISBANDED && d<=radius) ||
               (!g.known && distance(route.base,player)<=radius) ||
               (g.visible && !g.result && !g.warned && !protectedOrbit(player,map)))return false;
        }
        if(tracking>=0 && (!band[tracking].visible || band[tracking].result || s.target!=-1))return false;
        if(contact<0)return stamp==0 && ground==-1 && place==-1;
        int expected;
        return stamp>0 && stamp==ticks && s.paused && tracking<0 && !band[contact].result &&
               (distance(player,band[contact].pos)<=contactRadius ||
                (map.system>=0 && !alien(contact) && ground==DECK && docked<0 &&
                 band[contact].state==HUNTING && band[contact].visible &&
                 distance(player,band[contact].pos)<=chart::baseRadius)) &&
               (alien(contact) ? ground==DECK && place==irt::deck(map,contact) :
                ground==fieldAt(player,docked,contact,expected) && place==expected);
    }
};
} // namespace intercept

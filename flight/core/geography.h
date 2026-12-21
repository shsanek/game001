#pragma once
#include "intercept.h"
#include "pace.h"

// Original navigation scale, independent of K1 terrain and campaign rules.
// All map generation uses a local stream. The stream never rolls for combat,
// recruitment, movement or discoveries. No host math library or frame times.
namespace geography {
using chart::Chart;
using chart::Point;
using chart::Port;
using chart::Region;
using intercept::distance;
using intercept::toward;
using intercept::mix;

constexpr int stars=7;
constexpr double sectorExtent=54;
constexpr double entryOrbit=12;
constexpr double starSeparation=31;
constexpr double orbitGap=9.6;
constexpr double starClearance=8.5;
constexpr unsigned spoolTicks=90;
constexpr double ticksPerUnit=5.5;
inline unsigned duration(double d){
    return d ? pace::stellar*(spoolTicks+unsigned(__builtin_ceil(ticksPerUnit*d))) : 0;
}
struct Stream {
    unsigned cursor;
    unsigned next(){return mix(cursor+=0x9e3779b9u);}
    double range(double low,double high){
        return low+(high-low)*(next()>>8)/16777216.;
    }
    Point direction(){
        // A rational parametrisation of a unit semicircle and its opposite.
        double t=range(-1,1);
        double inv=(next()&1 ? 1 : -1)/(1+t*t);
        return {(1-t*t)*inv,2*t*inv};
    }
};
struct Star {
    Point pos;
    double radius;
    int type;
    Chart map;
};
inline double minimum(double a,double b){return a<b ? a : b;}
inline Point position(Port p){return {p.x,p.z};}
inline Point rotate(Point p,Point unit){
    return {p.x*unit.x-p.z*unit.z,p.x*unit.z+p.z*unit.x};
}
inline Point offset(Point origin,Point along,double a,double b=0){
    return {origin.x+a*along.x-b*along.z,origin.z+a*along.z+b*along.x};
}
inline double clearance(Point p,Point a,Point b){
    Point d{b.x-a.x,b.z-a.z};
    double t=((p.x-a.x)*d.x+(p.z-a.z)*d.z)/(d.x*d.x+d.z*d.z);
    return distance(p,offset(a,d,t<0 ? 0 : t>1 ? 1 : t));
}
inline double side(Point p,Point a,Point b){
    return (p.x-a.x)*(b.z-a.z)-(p.z-a.z)*(b.x-a.x);
}
inline bool crosses(Point a,Point b,Point c,Point d){
    return side(c,a,b)*side(d,a,b)<0 && side(a,c,d)*side(b,c,d)<0;
}

// A minimum spanning tree first, then several short, non-crossing shortcuts.
// Connections keep clear of every third body and the central star.
inline bool roads(Chart& map,Stream& rng){
    struct Edge {int a,b; double length;};
    Edge edges[chart::portCount*(chart::portCount-1)/2]{};
    int count=0,root[chart::portCount]{};
    for(int i=0;i<chart::portCount;++i){
        root[i]=i;
        for(int j=0;j<i;++j){
            Point a=position(map.ports[i]),b=position(map.ports[j]);
            if(clearance({},a,b)<starClearance)continue;
            bool free=true;
            for(int k=0;k<chart::portCount;k++)if(k!=i && k!=j){
                Port p=map.ports[k];
                if(clearance(position(p),a,b)<p.radius*1.6+1)free=false;
            }
            if(!free)continue;
            Edge edge{j,i,distance(a,b)};
            int n=count++;
            while(n && edges[n-1].length>edge.length){edges[n]=edges[n-1];--n;}
            edges[n]=edge;
        }
    }
    const int limit=chart::portCount+1+int(rng.next()%4);
    map.laneCount=0;
    for(int pass=0;pass<2;pass++){
        for(int i=0;i<count && map.laneCount<limit;i++){
            int a=edges[i].a,b=edges[i].b;
            if(!pass && root[a]==root[b])continue;
            bool free=true;
            for(int j=0;j<map.laneCount;++j){
                auto lane=map.lanes[j];
                if((lane.a==a && lane.b==b) ||
                    crosses(position(map.ports[a]),position(map.ports[b]),
                            position(map.ports[lane.a]),position(map.ports[lane.b])))free=false;
            }
            if(!free)continue;
            map.lanes[map.laneCount++]={a,b,!pass};
            int old=root[b];
            for(auto& branch:root)if(branch==old)branch=root[a];
        }
        if(!pass && map.laneCount!=chart::portCount-1)return false;
    }
    return true;
}

inline bool settlements(Chart& map,Stream& rng){
    // The safe approach to the home star frames a planet and a small station.
    // Other stars rotate this approach and have independent outer orbits.
    Point axis=map.system ? rng.direction() : Point{1,0};
    map.entry=rotate({0,entryOrbit},axis);
    auto place=[&](int id,Point p,double radius){map.ports[id]={p.x,p.z,radius};};
    Point first=rotate({rng.range(-15.3,-14.4),rng.range(9.6,11.9)},axis);
    place(0,first,rng.range(3.6,4.2));
    place(2,rotate({rng.range(11.5,13.8),rng.range(6.6,10.2)},axis),2.2);
    double orbit=distance({},first);
    for(int id=1;id<chart::portCount;id++)if(id!=2){
        bool station=chart::station(id);
        if(!station)orbit+=rng.range(orbitGap,10.6);
        double radius=station ? rng.range(2,2.6) : rng.range(2.6,id==7 ? 4.9 : 4.4);
        double best=0;
        Point body{};
        for(int n=0;n<10;++n){
            double r=station ? rng.range(32,66) : orbit;
            auto p=offset({},rng.direction(),r);
            double separation=distance(map.entry,p);
            for(int j=0;j<chart::portCount;j++)if(j<id || j==2)
                separation=minimum(separation,distance(p,position(map.ports[j])));
            if(separation>best){best=separation;body=p;}
        }
        if(best<20)return false;
        place(id,body,radius);
    }
    return roads(map,rng);
}

// Eight circular envelopes along the centreline enclose the entire curved
// shape. A half-slice has |du|<=1/8, |d(bend*u*u)|<=|bend|/4.
// Unlike centre-point tests this also protects the tips of long arcs.
struct Envelope {
    Point centres[8];
    double radius;
    bool fit(const Chart& map,const Region& shape,const Envelope* prior,int count){
        double x=shape.length/8,z=shape.width+__builtin_fabs(shape.bend)/4;
        radius=__builtin_sqrt(x*x+z*z);
        for(int j=0;j<8;++j){
            auto p=centres[j]=shape.point((j-3.5)/4,0);
            if(__builtin_fabs(p.x)+radius>79 || __builtin_fabs(p.z)+radius>79 ||
               distance(p,{})<radius+starClearance || distance(p,map.entry)<radius+10)return false;
            for(int i=0;i<chart::portCount;i++)
                if(distance(p,position(map.ports[i]))<radius+chart::dockingRadius(map,i)+1)return false;
            for(int i=0;i<map.laneCount;i++){
                auto l=map.lanes[i];
                if(clearance(p,position(map.ports[l.a]),position(map.ports[l.b]))<radius+1)return false;
            }
            for(int i=0;i<count;i++)for(auto q:prior[i].centres)
                if(distance(p,q)<radius+prior[i].radius+1)return false;
        }
        return true;
    }
};
inline bool regions(Chart& map,Stream& rng){
    Envelope bounds[chart::regionCount]{};
    for(int i=0;i<chart::regionCount;i++){
        const bool belt=i%2;
        const int index=i/2+(belt ? 4 : 0);
        bool placed=false;
        for(int attempt=0;attempt<180;attempt++){
            Point radial=rng.direction();
            double r=rng.range(25,72);
            Point p=offset({},radial,r);
            Point axis=belt ? Point{-radial.z,radial.x} : rng.direction();
            double size=attempt<65 ? 1 : .72;
            double length=size*(belt ? rng.range(14,24) : rng.range(11,21));
            double width=size*(belt ? rng.range(2.1,3.8) : rng.range(5,9));
            // Tangent arc of a circumstellar belt, with a quadratic inward sag.
            Region shape{belt ? ASTEROIDS : NEBULA,p.x,p.z,axis.x,axis.z,length,width,
                         belt ? length*length/(2*r) : 0};
            if(!bounds[i].fit(map,shape,bounds,i))continue;
            map.regions[index]=shape;
            placed=true;
            break;
        }
        if(!placed)return false;
    }
    return true;
}

// A base sends its patrol across a reachable stretch of a trade lane.
// Prefer different roads and leave the short approach to the capital open.
// Deep hideouts with no road in reach keep their local patrols.
inline void tradeRoutes(Chart& map){
    bool watched[chart::laneLimit]{};
    for(int id=0;id<chart::patrols;++id){
        auto& route=map.routes[id];
        int choice=-1;
        double best=1.e6;
        for(int i=0;i<map.laneCount;++i){
            const auto lane=map.lanes[i];
            const Point a=position(map.ports[lane.a]),b=position(map.ports[lane.b]);
            const auto axis=toward(a,b);
            const double span=distance(a,b);
            for(int step=3;step<=7;step++){
                const auto p=offset(a,axis,span*step*.1);
                if(clearance(p,map.entry,position(map.ports[0]))<10 ||
                   distance(a,p)<chart::dockingRadius(map,lane.a)+4 ||
                   distance(b,p)<chart::dockingRadius(map,lane.b)+4)continue;
                const double d=distance(route.base,p);
                if(d>21+3*__builtin_popcount(route.crew))continue;
                const double cost=d+2*__builtin_abs(step-5)+(watched[i] ? 15 : 0);
                if(cost>=best)continue;
                best=cost;choice=i;
                route.watch=offset(p,axis,-1.9,-1.65);
                route.turn=offset(p,axis,1.9,1.65);
            }
        }
        if(choice>=0)watched[choice]=true;
    }
}
// Occupy an unpatrolled flank of three different outer ports. A ship
// sweeps a short arc outside the berth and periodically returns to its
// own storehouse. Chart generation and the original circuits stay intact.
inline void outposts(Chart& map){
    static_assert(chart::routeLimit-chart::patrols<=chart::portCount-4);
    Stream rng{mix(map.key^0x41737472u)};
    bool taken[chart::portCount]{};
    for(int id=chart::patrols;id<chart::routeLimit;++id){
        const int rank=id-chart::patrols;
        const int size=1+rank+int(rng.next()%(rank==2 ? 3 : 2));
        int home=-1;
        double best=-1.e6;
        for(int p=4;p<chart::portCount;++p)if(!taken[p]){
            const auto port=position(map.ports[p]);
            const auto radius=chart::dockingRadius(map,p);
            for(int j=0;j<20;++j){
                const auto axis=rng.direction();
                const auto base=offset(port,axis,radius+.9);
                const auto mid=offset(port,axis,radius+4);
                // Reserve the capital approach and avoid stacking a new
                // patrol on the approach to a scout or a marked beacon.
                double gap=clearance(mid,map.entry,position(map.ports[0]));
                for(int k=0;k<id;++k){
                    const auto& r=map.routes[k];
                    gap=minimum(gap,minimum(distance(base,r.base),clearance(mid,r.base,r.watch)));
                    gap=minimum(gap,clearance(mid,r.base,r.turn));
                    if(!k || (k>=7 && k<=9)){
                        gap=minimum(gap,clearance(mid,map.entry,r.base));
                        gap=minimum(gap,clearance(mid,position(map.ports[0]),r.base));
                    }
                }
                for(int q=0;q<chart::portCount;++q)if(q!=p){
                    const auto other=position(map.ports[q]);
                    gap=minimum(gap,distance(mid,other)-chart::dockingRadius(map,q));
                    gap=minimum(gap,clearance(mid,port,other));
                }
                for(int k=0;k<map.laneCount;++k){
                    const auto lane=map.lanes[k];
                    gap=minimum(gap,clearance(mid,position(map.ports[lane.a]),position(map.ports[lane.b])));
                }
                const double edge=minimum(80-__builtin_fabs(mid.x),80-__builtin_fabs(mid.z));
                const double score=minimum(gap,24)+minimum(edge,6)+rng.range(0,2);
                if(score<=best)continue;
                best=score;home=p;
                map.routes[id]={base,offset(mid,axis,-1,3.8),offset(mid,axis,-1,-3.8),
                                (1u<<size)-1,offset(mid,axis,3)};
            }
        }
        taken[home]=true;
    }
}
// The Irt build their listening chambers on two separate nebula rims.
// Keep both loops inside the cloud, away from pirate camps and traffic.
// The nearer chamber favours an unobstructed approach from the entry.
inline void nurseries(Chart& map){
    int taken=-1;
    for(int id=intercept::irt::first;id<chart::vessels;++id){
        const bool guard=intercept::irt::hull(id)==IRT_MANTLE;
        const auto size=(guard ? 5 : 3)+int(mix(map.key+id)&1);
        double best=-1.e6;
        int choice=-1;
        for(int i=0;i<4;i++)if(i!=taken){
            const auto& cloud=map.regions[i];
            for(int flank=-1;flank<=1;flank+=2)for(int side=-1;side<=1;side+=2){
                const auto base=cloud.point(.76*flank,.26*side);
                const auto watch=cloud.point(.48*flank,.65*side);
                const auto turn=cloud.point(.55*flank,-.32*side);
                const auto outer=cloud.point(.86*flank,-.33*side);
                double gap=clearance(base,map.entry,position(map.ports[0]));
                double access=16;
                for(int n=0;n<chart::routeLimit;++n){
                    const auto& r=map.routes[n];
                    const Point loop[]={base,watch,turn,outer};
                    for(auto p:loop){
                        gap=minimum(gap,minimum(clearance(p,r.base,r.watch),clearance(p,r.base,r.turn)));
                    }
                    access=minimum(access,clearance(r.base,map.entry,base));
                    access=minimum(access,clearance(r.watch,map.entry,base));
                }
                const auto span=distance(map.entry,base);
                const auto score=minimum(gap,14)+ (guard ? .065*span : .6*access-.16*span);
                if(score<=best)continue;
                best=score;choice=i;
                map.routes[id]={base,watch,turn,(1u<<size)-1,outer};
            }
        }
        taken=choice;
    }
}

// A larger patrol can inspect a second crossing on its normal circuit.
// Prefer a different lane within the existing leash. Preserve the entry
// corridor and the shelter around ports. No player or contract is queried.
inline void crossings(Chart& map){
    for(int id=1;id<=6;++id){
        auto& r=map.routes[id];
        r.crossing=r.watch;
        double best=5;
        for(int i=0;i<map.laneCount;++i){
            const auto lane=map.lanes[i];
            const auto a=position(map.ports[lane.a]),b=position(map.ports[lane.b]);
            const auto direction=toward(a,b);
            for(int step=3;step<=7;step+=2){
                const auto p=offset(a,direction,distance(a,b)*step*.1);
                const double range=distance(p,r.base);
                if(range>=intercept::reach(r)-1 || clearance(p,map.entry,position(map.ports[0]))<10 ||
                   distance(p,a)<chart::dockingRadius(map,lane.a)+4 ||
                   distance(p,b)<chart::dockingRadius(map,lane.b)+4)continue;
                const double score=minimum(distance(p,r.watch),distance(p,r.turn))-.35*range;
                if(score>best){best=score;r.crossing=p;}
            }
        }
    }
}

// The established patrol AI gets local routes and formation masks. Crew
// strengths are scenario data, never a contract or enemy scaling formula.
inline void patrols(Chart& map,Stream& rng){
    for(int i=0;i<2;++i){
        int port=i ? 3 : 1;
        auto p=position(map.ports[port]);
        auto u=toward(p,map.entry);
        double r=chart::dockingRadius(map,port);
        double flank=rng.next()&1 ? 1 : -1;
        map.routes[i]={offset(p,u,r,3.1*flank),offset(p,u,r+1.4,1.8*flank),
                       offset(p,u,r-.55,4.2*flank),i ? 3u : 1u};
    }
    for(int i=0;i<chart::regionCount;i++){
        auto r=map.regions[i];
        double side=rng.next()&1 ? 1 : -1;
        unsigned n=1+rng.next()%(distance({},{r.x,r.z})<45 ? 3 : 6);
        map.routes[i+2]={r.point(-.36*side,rng.range(-.46,.46)),
                         r.point(.31*side,rng.range(-.42,.42)),
                         r.point(.03*side,.59*side),(1u<<n)-1};
    }
    if(!pace::historical){tradeRoutes(map);crossings(map);}
}
#include "local_routes31.inc"
inline void generate(Star (&all)[stars],unsigned seed){
    Stream rng{seed^0x7d61365du};
    int types[stars]={0,1,2,3,4,int(rng.next()%5),int(rng.next()%5)};
    for(int i=0;i<stars;++i){
        int k=i+int(rng.next()%(stars-i));
        int type=types[k]; types[k]=types[i];
        auto& star=all[i];
        star.type=type;
        star.radius=4+type*.36+rng.range(0,.55);
        double best=-1;
        // Jittered distribution with a guaranteed well-separated fallback.
        for(int n=0;n<80+16;n++){
            double e=i ? sectorExtent : 14;
            Point p=n<80 ? Point{rng.range(-e,e),rng.range(-e,e)}
                         : Point{(n%4-1.5)*36,((n-80)/4-1.5)*36};
            double d=200;
            for(int j=0;j<i;++j)d=minimum(d,distance(p,all[j].pos));
            if(d>best){star.pos=p;best=d;}
            if(best>=starSeparation)break;
        }
        auto& map=star.map;
        map.system=i;
        map.key=mix(seed+unsigned(i+1)*0x9e3779b9u);
        Stream local{map.key};
        for(auto& v:map.variant)v=local.next();
        // Retry only the local shape. Adding a local feature must never move
        // another star or perturb its identity.
        // The last stream has a tested fit for either approach orientation.
        // Bound generation even for an unlucky sequence of rejected shapes.
        for(int attempt=0;attempt<8;++attempt){
            if(attempt==7)local={0};
            if(settlements(map,local) && regions(map,local))break;
        }
        patrols(map,local);
    }
    // Rank the original stars by distance from the home system. Work
    // after generation so no new roll shifts a star, orbit, route or port.
    for(int i=0;i<stars;++i){
        auto& map=all[i].map;
        map.worldSeed=seed;
        const double radius=distance(all[0].pos,all[i].pos);
        int rank=0;
        for(int j=0;j<stars;++j){
            const double other=distance(all[0].pos,all[j].pos);
            if(other<radius || (other==radius && j<i))++rank;
        }
        constexpr int damage[stars]={0,0,17,29,48,62,81};
        map.warDamage=rank<2 ? 0 : damage[rank]+int(mix(map.key^0x28caed11u)%11);
        map.warState=chart::warState(map.warDamage);
    }
}
}

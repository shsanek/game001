#pragma once
#include "api.h"

// The shapes belong to the simulation. The renderer samples these same axes,
// including the parabolic bend of a belt. Nothing here restricts a course.
namespace chart {
struct Point { double x,z; };
struct Port { double x,z,radius; };
constexpr Port oldPorts[] = {
    {-17.6, 11.6, 5.2}, {15.9, -15.0, 4.1}, {15.0, 13.5, 2.85},
    {-36.5,-21.0, 3.1}, {48.0, 4.0, 4.7}, {-12.0,-52.0, 4.4},
    {-65.0, 24.0, 3.3}, {32.0,53.0, 5.5}, {-14.0, 65.0, 2.7}
};
struct Lane { int a,b; bool main; };
constexpr Lane oldLanes[] = {
    {0,1,true},{1,2,true},{2,0,false},{0,3,true},{3,5,false},{5,1,true},
    {3,6,true},{6,0,false},{1,4,false},{2,4,true},{2,7,true},{4,7,false},
    {0,8,false},{7,8,true}
};
struct Region {
    Medium medium;
    double x,z,ux,uz,length,width,bend;
    Point point(double u,double v) const {
        double a=length*u,b=width*v+bend*u*u;
        return {x+a*ux-b*uz,z+a*uz+b*ux};
    }
    bool contains(double px,double pz) const {
        double u=((px-x)*ux+(pz-z)*uz)/length;
        if(__builtin_fabs(u)>1)return false;
        double v=((pz-z)*ux-(px-x)*uz-bend*u*u)/width;
        return u*u+v*v<=1;
    }
};
constexpr Region oldRegions[] = {
    {NEBULA,-15,-13, .8,-.6, 13,6,0},
    {NEBULA, 30, 22, .8, .6, 10,6,0},
    {NEBULA,-41, 42, .6, .8, 22,10,0},
    {NEBULA, 45,-46, .8,-.6, 18,8,0},
    {ASTEROIDS,  2, 26,  1, 0,16.5,3.8, 6},
    {ASTEROIDS, 30,-20, .6,-.8, 10,3,-2},
    {ASTEROIDS,-40,  0,  0, 1, 14,4,-4},
    {ASTEROIDS, 11,-50, .8,-.6, 14,4,-4}
};
constexpr int portCount=sizeof oldPorts/sizeof *oldPorts;
constexpr bool station(int port){return port==2 || port==6 || port==8;}
constexpr int laneLimit=sizeof oldLanes/sizeof *oldLanes;
constexpr int regionCount=sizeof oldRegions/sizeof *oldRegions;
static_assert(regionCount<32,"discovery bitset");

// The legacy chart keeps the original port indices and region types.
// Both the renderer and the simulation read one common active chart.
struct Route {
    Point base,watch,turn;
    unsigned crew;
    Point crossing{}; // second lane in reach of a reinforced patrol
    double leash=0; // shorter range assigned to a local picket
};
constexpr int patrols=10, routeLimit=patrols+3, vessels=routeLimit+2;
constexpr int warState(int damage){
    return damage>=70 ? WAR_DEVASTATED : damage>=40 ? WAR_RAVAGED : damage ? WAR_REBUILDING : WAR_INTACT;
}
struct Chart {
    unsigned worldSeed=0;
    int warState=WAR_INTACT,warDamage=0;
    int system=-1;
    unsigned key=0, variant[portCount]{};
    Point entry{};
    Port ports[portCount]{};
    Lane lanes[laneLimit]{};
    int laneCount=0;
    Region regions[regionCount]{};
    Route routes[vessels]{};
    constexpr int uid(int section,int local) const {
        return system<0 ? -1 : (system<<16)|(section<<8)|local;
    }
};
constexpr Chart classic(){
    Chart map{};
    for(int i=0;i<portCount;i++)map.ports[i]=oldPorts[i];
    for(int i=0;i<laneLimit;i++)map.lanes[i]=oldLanes[i];
    map.laneCount=laneLimit;
    for(int i=0;i<regionCount;i++)map.regions[i]=oldRegions[i];
    return map;
}
inline Chart active=classic();
inline const auto& ports=active.ports;
inline const auto& lanes=active.lanes;
inline const auto& regions=active.regions;
inline const int& laneCount=active.laneCount;
inline double dockingRadius(const Chart& map,int id){
    return map.ports[id].radius*(id==0 || id==7 ? 1.86 : 1.34)+1.85;
}

// K1. Global Map, terrain table. Travel speed, sight radius and provisions
// are independent. Base scanner size is specific to this navigation fixture.
struct Factors { double speed,sight,food; };
constexpr Factors terrain[]={{1,1,1},{.65,1,1},{.25,2,2}};
constexpr double baseRadius=6;
inline int regionAt(double x,double z,const Chart& map=active){
    for(int i=0;i<regionCount;i++)if(map.regions[i].contains(x,z))return i;
    return -1;
}
inline Medium mediumAt(double x,double z,const Chart& map=active){
    int i=regionAt(x,z,map);
    return i<0?SPACE:map.regions[i].medium;
}
inline int laneAt(double x,double z){
    for(int i=0;i<laneCount;i++){
        auto a=ports[lanes[i].a],b=ports[lanes[i].b];
        double dx=b.x-a.x,dz=b.z-a.z;
        double t=((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz);
        if(t<0 || t>1)continue;
        double u=x-a.x-t*dx,v=z-a.z-t*dz;
        if(u*u+v*v<=.64)return i;
    }
    return -1;
}

// Independent of the simulation RNG. Every region holds a test location,
// offset within its boundaries by the world seed.
inline Point signal(unsigned seed,int id){
    if(active.system>=0)seed=active.key;
    unsigned key=(seed^unsigned(id+1)*0x9e3779b9u)*0x85ebca6bu;
    key=(key^(key>>16))*0x7feb352du;
    return regions[id].point((int(key&255)-128)/256.,(int((key>>8)&255)-128)/384.);
}

struct Survey {
    // A bit per sample within the charted sector. The actual flight plane
    // remains continuous and extends beyond this demonstration sector.
    static constexpr int side=128,words=side*side/32;
    static constexpr double cell=1.25,edge=side*cell/2;
    unsigned found,grid[words];

    static int index(double d){return int(__builtin_floor((d+edge)/cell));}
    static bool inBounds(int i){return i>=0 && i<side;}
    bool scanned(double x,double z) const {
        int i=index(x),j=index(z);
        return inBounds(i) && inBounds(j) && (grid[(j*side+i)/32]&(1u<<(i%32)));
    }
    bool known(int id) const {return found&(1u<<id);}
    void observe(double x,double z,unsigned seed){
        double r=baseRadius*terrain[mediumAt(x,z)].sight;
        if(x<-edge-r || x>edge+r || z<-edge-r || z>edge+r)return;
        for(int i=0;i<regionCount;i++)if(!known(i)){
            auto p=signal(seed,i);
            double u=x-p.x,v=z-p.z;
            if(u*u+v*v<=r*r)found|=1u<<i;
        }
        // Mark every grid sample in range, also on intermediate ticks of a
        // batched ADVANCE. Camera motion and paused ticks never call observe.
        int a=index(x-r),b=index(x+r),c=index(z-r),d=index(z+r);
        for(int j=c;j<=d;j++)if(inBounds(j)){
            double v=(j+.5)*cell-edge-z;
            for(int i=a;i<=b;i++)if(inBounds(i)){
                double u=(i+.5)*cell-edge-x;
                if(u*u+v*v<=r*r)grid[(j*side+i)/32]|=1u<<(i%32);
            }
        }
    }
    double probe(double x,double z,int key) const {
        if(!(x>=-1e6 && x<=1e6 && z>=-1e6 && z<=1e6))return -1;
        if(key==SCANNED)return scanned(x,z);
        if(key==SURVEYED)return scanned(x,z) || laneAt(x,z)>=0;
        if(key==LANE_ID)return laneAt(x,z);
        int i=regionAt(x,z);
        Medium medium=i<0?SPACE:regions[i].medium;
        auto f=terrain[medium];
        switch(key){
            case REGION:return i;
            case MEDIUM:return medium;
            case SPEED_MULT:return f.speed;
            case SIGHT_MULT:return f.sight;
            case FOOD_MULT:return f.food;
            case SCAN_RADIUS:return baseRadius*f.sight;
        }
        return -1;
    }
};
} // namespace chart

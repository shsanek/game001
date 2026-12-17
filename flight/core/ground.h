#pragma once
#include "geography.h"
#include "globe.h"

namespace ground {
using globe::Vec;
constexpr int count=9, perSystem=6;
constexpr int planets=perSystem*geography::stars;
constexpr int legacyTowns=planets*3, extraTowns=planets*(count-1);
constexpr int ports=chart::portCount*geography::stars;
constexpr int bodies[perSystem]={0,1,3,4,5,7};
constexpr bool body(int id){return unsigned(id)<chart::portCount && !chart::station(id);}
constexpr int serial(int system,int planet){
    return system*perSystem + planet-(planet>2)-(planet>6);
}
// Never renumber a previously known port, its local market or its board.
// Additional towns occupy a separate range in both address spaces.
constexpr bool satellite(int uid){return ((uid>>8)&255)==TOWN;}
constexpr int parent(int uid){
    const int n=uid&255;
    return !satellite(uid) ? n : n<64 ? n/4 : (n-64)/5;
}
constexpr int town(int uid){
    const int n=uid&255;
    return !satellite(uid) ? 0 : n<64 ? n%4 : 4+(n-64)%5;
}
constexpr int uid(int system,int planet,int i){
    const int n=i<4 ? planet*4+i : 64+planet*5+i-4;
    return (system<<16)|(i ? (TOWN<<8)|n : (TILE<<8)|planet);
}
constexpr bool validUID(int id){
    return id>=0 && (id>>16)<geography::stars && body(parent(id)) &&
           uid(id>>16,parent(id),town(id))==id;
}
constexpr int index(int id){
    if(!satellite(id))return (id>>16)*chart::portCount+parent(id);
    const int local=serial(id>>16,parent(id)),n=town(id);
    return ports+(n<4 ? local*3+n-1 : legacyTowns+local*5+n-4);
}
constexpr int identity(int n){
    if(n<ports)return uid(n/chart::portCount,n%chart::portCount,0);
    const bool old=n<ports+legacyTowns;
    const int offset=n-ports-(old ? 0 : legacyTowns),width=old ? 3 : 5,p=offset/width;
    return uid(p/perSystem,bodies[p%perSystem],offset%width+(old ? 1 : 4));
}
// Stable settlement size and facilities, shared by the port and its districts.
inline unsigned marketKey(unsigned seed,int index){
    return intercept::mix(seed^(unsigned(index)+1)*0x45d9f3bu);
}
inline int climate(const chart::Chart& map,int body){
    return body==0 ? (!map.system ? 0 : int(map.variant[0]%3)) :
           body==1 ? 1 : body==3 ? 2 : body==4 ? 3 : body==7 ? 4 : 5;
}
struct Town {
    Vec pos;
    double radius;
    unsigned variant;
    unsigned neighbors;
};
struct Map {
    int system=-1,planet=-1,kind=-1,size=0;
    unsigned seed=0;
    double radius=0;
    Town towns[count]{};
    bool moon() const {return kind==1 || kind==4;}
    int id(int i) const {return uid(system,planet,i);}
    int serial() const {return ground::serial(system,planet);}
    int pick(Vec p) const {
        for(int i=0;i<size;++i)
            if(distance(towns[i].pos,p,radius)<=towns[i].radius)return i;
        return -1;
    }
    double height(Vec p) const {return globe::height(seed,kind,p);}
};

// Original stream for the first four names, landing radii and signed v27
// prices. Keep it independent of the number of sites sampled on the sphere.
struct District {
    chart::Point pos[4]{};
    chart::Point den(unsigned seed,int id) const {
        using namespace geography;
        Stream rng{seed^intercept::mix(0x41537461u+id)};
        const auto town=pos[1+id%3];
        if(id<3)return offset(pos[0],toward(pos[0],town),distance(pos[0],town)*.5,rng.range(5.2,7));
        if(id<6){
            const auto axis=rotate(toward({},town),{.5,.8660254037844386});
            const double length=rng.range(24,30),shift=rng.range(-2,2);
            return offset({},axis,length,shift);
        }
        const double side=id==6 ? 1 : -1;
        return {side*rng.range(32,36),side*(seed&1 ? -1 : 1)*rng.range(32,36)};
    }
    explicit District(Map& map,unsigned capital){
        geography::Stream rng{map.seed};
        pos[0]={rng.range(-6,6),rng.range(-6,6)};
        map.towns[0].radius=2.4;
        map.towns[0].variant=capital;
        auto axis=rng.direction();
        unsigned name=rng.next()%32,step=1+2*(rng.next()%16);
        for(int i=1;i<count;i++){
            const double radius=rng.range(22,33),lateral=rng.range(-5,5);
            if(i<4)pos[i]=geography::offset({},axis,radius,lateral);
            map.towns[i].radius=rng.range(1.6,2.1);
            map.towns[i].variant=(rng.next()&~31u)|name;
            name=(name+step)%32;
            axis=geography::rotate(axis,{-.5,.86602540378443864676});
        }
    }
};
inline Vec sample(geography::Stream& rng){
    const double y=rng.range(-1,1),r=__builtin_sqrt(1-y*y);
    auto h=globe::turn(rng.range(-globe::pi,globe::pi));
    return {r*h.s,y,r*h.c};
}
inline Vec site(const Map& map,geography::Stream& rng,int n){
    // Start near a low, gently sloping coast. Keep one regional neighbour
    // and mix more compact river valleys with genuinely remote settlements.
    double best=-1e9;
    Vec choice{};
    const double span=n==1 ? rng.range(28,47) : map.radius*rng.range(.69,1.63);
    for(int k=0;k<88 || (best<0 && k<512);++k){
        Vec p=sample(rng);
        const auto start=map.towns[0].pos;
        if(n==1 && k<64)p=offset(start,tangent(start,p),map.radius,rng.range(23,55));
        double gap=4*map.radius;
        for(int j=0;j<n;++j)gap=geography::minimum(gap,globe::norm(p-map.towns[j].pos)*map.radius);
        if(gap<19)continue;
        const double h=map.height(p);
        if(h<.24)continue;
        const auto east=globe::east(p);
        double variation=0;
        for(int j=0;j<4;++j){
            Vec q=offset(p,east,map.radius,(j==0)-(j==1),(j==2)-(j==3));
            const double delta=__builtin_fabs(map.height(q)-h);
            variation+=delta+(delta>h ? 2 : 0);
        }
        const double fit=map.moon() ? 0 : globe::moisture(map.seed,map.kind,p);
        const double score=12+fit-variation*1.16-__builtin_fabs(h-.84)*.94+
                           (n ? -__builtin_fabs(gap-span)*.055 : -.53*p.y*p.y)+rng.range(0,.61);
        if(score>best){best=score;choice=p;}
    }
    return choice;
}
// Relative-neighbourhood graph. Keep an edge unless a third port is
// nearer to both ends. This contains a spanning tree. Sample the crossings
// so a short land hop can beat a slightly shorter open-water route.
inline void links(Map& map){
    double cost[count][count]{};
    for(int i=0;i<map.size;++i)for(int j=0;j<i;++j){
        auto a=map.towns[i].pos,b=map.towns[j].pos;
        const auto forward=tangent(a,b);
        const double d=distance(a,b,map.radius);
        double weight=1;
        for(int k=1;k<=8;++k){
            const double h=map.height(offset(a,forward,map.radius,d*k/9));
            weight+=h<0 ? .031 : h>2.65 ? .018 : 0;
        }
        cost[i][j]=cost[j][i]=d*weight;
    }
    for(int i=0;i<map.size;++i)for(int j=0;j<i;++j){
        bool near=true;
        const double limit=.89*cost[i][j];
        for(int k=0;k<map.size;++k)
            if(cost[i][k]<limit && cost[j][k]<limit)near=false;
        if(near){
            map.towns[i].neighbors|=1u<<j;
            map.towns[j].neighbors|=1u<<i;
        }
    }
}
inline const Map& generate(const chart::Chart& star,int body){
    // Reading every column of a foreign job must not regenerate its world.
    static Map cache[planets]{};
    Map& map=cache[serial(star.system,body)];
    const auto seed=intercept::mix(star.key^star.variant[body]^unsigned(body+1)*0x903ecbadu);
    if(map.planet==body && map.seed==seed && map.towns[0].variant==star.variant[body])return map;
    map={};
    map.system=star.system;
    map.planet=body;
    map.kind=climate(star,body);
    map.seed=seed;
    District district(map,star.variant[body]);
    geography::Stream rng{seed^0xeae3afb1u};
    map.radius=map.moon() ? rng.range(40,52) : rng.range(69,91);
    map.size=map.moon() ? 4+int(rng.next()%2) : 6+int(rng.next()%4);
    for(int i=0;i<map.size;++i)map.towns[i].pos=site(map,rng,i);
    links(map);
    return map;
}

template<class V> void real(double& value,V v){
    unsigned long long bits;
    __builtin_memcpy(&bits,&value,8);
    unsigned low=unsigned(bits),high=unsigned(bits>>32);
    v(low);v(high);
    bits=low|(static_cast<unsigned long long>(high)<<32);
    __builtin_memcpy(&value,&bits,8);
}
struct Flight {
    Vec pos{},goal{},heading{};
    double speed=0,radius=0;
    int target=-1;
    static constexpr int words=21;
    template<class V> void fields(V v){
        auto point=[&](Vec& p){real(p.x,v);real(p.y,v);real(p.z,v);};
        point(pos);point(goal);point(heading);real(speed,v);
        v(target);
    }
    bool moving() const {return pos!=goal;}
    int docked() const {return moving() ? -1 : target;}
    void enter(const Map& map){
        *this={};
        pos=goal=map.towns[0].pos;
        heading=globe::east(pos);
        radius=map.radius;
        target=0;
    }
    bool course(Vec p,int town=-1){
        if(goal==p && target==town)return false;
        goal=p;target=town;
        if(!moving())speed=0;
        return true;
    }
    bool plot(const Map& map,int cmd,int a,int b,int c){
        if(cmd==SELECT)return !b && !c && a>=0 && a<map.size && course(map.towns[a].pos,a);
        const Vec p{a/1.e6,b/1.e6,c/1.e6};
        if(cmd!=COURSE || __builtin_fabs(dot(p,p)-1)>.000002)return false;
        return course(normalized(p));
    }
    static constexpr double cruise=9.6, acceleration=22;
    void tick(){
        if(!moving())return;
        // Transport the heading along the very same arc as the position,
        // including turns at high latitude. At exact antipodes continue
        // forward on the current meridian of flight.
        const auto normal=cross(pos,goal);
        const double sine=norm(normal);
        Vec to=sine>1e-13 ? cross(normal,pos)*(1/sine) : heading;
        const double alignment=dot(heading,to);
        if(alignment<.9968){
            const double s=(dot(cross(heading,to),pos)<0 ? -.08 : .08)/pace::surface;
            heading=normalized(heading*__builtin_sqrt(1-s*s)+cross(pos,heading)*s);
            if(alignment<.90){speed=0;return;}
        }else heading=to;
        const double d=radius*globe::angle(sine,dot(pos,goal));
        speed=geography::minimum(cruise,speed+acceleration/(60*pace::surface));
        speed=geography::minimum(speed,__builtin_sqrt(2*acceleration*d));
        const auto next=speed/(60*pace::surface)>=d ? goal : offset(pos,to,radius,speed/(60*pace::surface));
        // Parallel transport on S² along one (short) tick.
        heading=normalized(heading-(pos+next)*(dot(heading,next)/(1+dot(pos,next))));
        pos=next;
        if(!moving())speed=0;
    }
    double read(int key) const {
        switch(key){
            case SHIP_X:return pos.x;
            case SHIP_Y:return pos.y;
            case SHIP_Z:return pos.z;
            case HEADING_X:return heading.x;
            case HEADING_Y:return heading.y;
            case HEADING_Z:return heading.z;
            case GOAL_X:return goal.x;
            case GOAL_Y:return goal.y;
            case GOAL_Z:return goal.z;
            case UNDERWAY:return moving();
            case GOAL_ID:return target;
        }
        return -1;
    }
    bool valid(const Map& map) const {
        if(!(canonical(pos) && canonical(goal) && canonical(heading) &&
             __builtin_fabs(dot(pos,heading))<1e-9 && speed>=0 && speed<=cruise))return false;
        if(!moving() && speed)return false;
        return target==-1 || (target>=0 && target<map.size && goal==map.towns[target].pos);
    }
};
} // namespace ground

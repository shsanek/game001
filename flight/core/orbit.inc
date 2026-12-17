#include "chart.h"
#include "pace.h"
// Standalone navigation fixture. Base scale and speed are presentation
// values. Terrain factors follow K1. The campaign economy is not active.
namespace orbit {
using Word = unsigned;
using chart::ports;
using chart::portCount;
constexpr int capacity = 32;
struct Entry { Word seq, event; int id, x, z; };
struct Flight {
    Word seed, revision, paused;
    int target;
    double x,z,hx,hz,gx,gz,speed;
    Entry log[capacity];
    int systems[capacity]; // v16 extension, stored with the cluster
    chart::Survey survey;
};
static Flight state;
static bool moving(const Flight &s){return s.x!=s.gx || s.z!=s.gz;}
static int milli(double x){return int(x*1000+(x>=0?.5:-.5));}
static double length(double x,double z){return __builtin_sqrt(x*x+z*z);}
static void logEvent(Event e,int system=chart::active.system){
    auto &s=state;
    s.systems[s.revision%capacity]=system;
    s.log[s.revision%capacity]={s.revision,Word(e),s.target,milli(s.gx),milli(s.gz)};
}
static void reset(unsigned seed){
    state={};
    state.seed=seed;
    state.hx=.8;
    state.hz=-.6;
    state.target=-1;
    state.x=state.gx=chart::active.entry.x;
    state.z=state.gz=chart::active.entry.z;
    state.survey.observe(state.x,state.z,seed);
    logEvent(STARTED);
}
static int pick(double x,double z){
    for(int i=0;i<portCount;++i){
        auto p=ports[i];
        double dx=x-p.x,dz=z-p.z;
        if(dx*dx+dz*dz<=p.radius*p.radius)return i;
    }
    return -1;
}
// Both the real course and the route planner call this integrator. Only
// a real movement observes the map, writes history or triggers contact.
static void integrate(Flight& s,unsigned scale){
    double dx=s.gx-s.x,dz=s.gz-s.z,d=length(dx,dz);
    if(!d)return;
    dx/=d;dz/=d;
    double cross=s.hx*dz-s.hz*dx, dot=s.hx*dx+s.hz*dz;
    if(dot<.999998){
        double sinStep=.065;
        if(dot>.95 && __builtin_fabs(cross)*.24<sinStep)sinStep=__builtin_fabs(cross)*.24;
        if(cross<0)sinStep=-sinStep;
        sinStep/=scale;
        double cosStep=__builtin_sqrt(1-sinStep*sinStep);
        double x=s.hx*cosStep-s.hz*sinStep,z=s.hz*cosStep+s.hx*sinStep;
        double inv=1/length(x,z);
        s.hx=x*inv;s.hz=z*inv;
        if(dot<.90 || d<2){s.speed=0;return;}
    }else{
        s.hx=dx;s.hz=dz;
    }
    constexpr double acceleration=20.0, topSpeed=7.6;
    s.speed+=acceleration/(60*scale);
    if(s.speed>topSpeed)s.speed=topSpeed;
    double limit=__builtin_sqrt(2*acceleration*d);
    if(s.speed>limit)s.speed=limit;
    double step=s.speed*chart::terrain[chart::mediumAt(s.x,s.z)].speed/(60*scale);
    if(step>=d){
        s.x=s.gx;s.z=s.gz;s.speed=0;
    }else{
        s.x+=s.hx*step;s.z+=s.hz*step;
    }
}
static void tick(unsigned scale=1){
    auto &s=state;
    if(!moving(s))return;
    integrate(s,scale);
    if(!moving(s)){
        ++s.revision;
        logEvent(ARRIVED);
    }
    s.survey.observe(s.x,s.z,s.seed);
}
static double orbitRadius(int id){
    return chart::dockingRadius(chart::active,id);
}
static void approach(const Flight& s,int id,double& x,double& z){
    auto p=ports[id];
    // Stop in near-side orbit, clear of the projected limb at any yaw.
    double dx=s.x-p.x,dz=s.z-p.z,dist=length(dx,dz);
    if(!dist){dx=dist=1;}
    double offset=orbitRadius(id)/dist;
    x=p.x+dx*offset;z=p.z+dz*offset;
}
static int act(int cmd,int a,int b,int c){
    auto &s=state;
    if(c)return 0;
    if(cmd==ADVANCE){
        if(b || a<=0 || a>3600 || s.paused || !moving(s))return 0;
        while(a-- && moving(s))tick();
        return 1;
    }
    if(cmd==PAUSE_FLIGHT){
        if(b || (a!=0 && a!=1) || s.paused==Word(a))return 0;
        s.paused=Word(a);
        return 1;
    }
    if(s.revision>=0xfffffffeu)return 0;
    double x,z;
    int target=-1;
    if(cmd==COURSE){
        if(a<-1000000000||a>1000000000||b<-1000000000||b>1000000000)return 0;
        x=a/1000.;z=b/1000.;
    }else if(cmd==SELECT){
        if(b || a<0 || a>=portCount || a==s.target)return 0;
        approach(s,a,x,z);
        target=a;
    }else return 0;
    if(s.gx==x && s.gz==z && s.target==target)return 0;
    s.gx=x;s.gz=z;s.target=target;
    if(!moving(s))s.speed=0;
    ++s.revision;
    logEvent(COURSE_SET);
    return 1;
}
static double read(int section,int id,int key){
    if(id<0)return -1;
    const auto &s=state;
    int records=s.revision>=capacity?capacity:int(s.revision)+1;
    if(section==GAME && !id){
        switch(key){
            case SCENARIO:return ORBIT;
            case SEED:return s.seed;
            case REVISION:return s.revision;
            case SELECTED:return s.target;
            case TILES:return portCount;
            case RECORDS:return records;
            case LANES:return chart::laneCount;
            case SIGNALS:return chart::regionCount;
            case DISCOVERIES:return __builtin_popcount(s.survey.found);
        }
    }else if(section==SHIP && !id){
        switch(key){
            case SHIP_X:return s.x;
            case SHIP_Z:return s.z;
            case HEADING_X:return s.hx;
            case HEADING_Z:return s.hz;
            case GOAL_X:return s.gx;
            case GOAL_Z:return s.gz;
            case UNDERWAY:return moving(s);
            case PAUSED:return s.paused;
            case GOAL_ID:return s.target;
        }
    }else if(section==TILE && id<portCount){
        auto p=ports[id];
        if(key==X)return p.x;
        if(key==Z)return p.z;
        if(key==RADIUS)return p.radius;
        if(key==STATION)return chart::station(id);
        if(key==UID)return chart::active.uid(TILE,id);
        if(chart::active.system>=0){
            if(key==VARIANT)return chart::active.variant[id];
            if(key==STAR_ORBIT)return chart::station(id) ? 0 : length(p.x,p.z);
        }
    }else if(section==LANE && id<chart::laneCount){
        auto lane=chart::lanes[id];
        if(key==PORT_A)return lane.a;
        if(key==PORT_B)return lane.b;
        if(key==MAIN_ROAD)return lane.main;
        if(key==UID)return chart::active.uid(LANE,id);
    }else if(section==SIGNAL && id<chart::regionCount){
        bool known=s.survey.known(id);
        if(key==VISIBLE)return known;
        if(!known)return -1;
        if(key==UID)return chart::active.uid(SIGNAL,id);
        auto p=chart::signal(s.seed,id);
        if(key==X)return p.x;
        if(key==Z)return p.z;
    }else if(section==LOG && id<records){
        auto &e=s.log[(s.revision-id)%capacity];
        switch(key){
            case SEQUENCE:return e.seq;
            case SYSTEM_ID:return chart::active.system<0 ? -1 : s.systems[(s.revision-id)%capacity];
            case EVENT:return e.event;
            case TARGET:return e.id;
            case VALUE:return e.x/1000.;
            case EXTRA:return e.z/1000.;
        }
    }
    return -1;
}

// Payload of the ORBIT snapshot. The game wrapper handles version and checksum.
constexpr int legacyBytes=4*4+7*8+capacity*5*4;
constexpr int bytes=legacyBytes+4*(1+chart::Survey::words);
static_assert(sizeof(double)==8 && sizeof(unsigned long long)==8,"binary64 required");
static void save(unsigned char *dst){
    auto put=[&](Word w){for(int i=0;i<4;i++)*dst++=static_cast<unsigned char>(w>>(i*8));};
    auto real=[&](double v){
        unsigned long long bits;
        __builtin_memcpy(&bits,&v,8);
        put(Word(bits));put(Word(bits>>32));
    };
    const auto &s=state;
    put(s.seed);put(s.revision);put(s.paused);put(s.target);
    real(s.x);real(s.z);real(s.hx);real(s.hz);real(s.gx);real(s.gz);real(s.speed);
    for(auto &e:s.log){put(e.seq);put(e.event);put(e.id);put(e.x);put(e.z);}
    put(s.survey.found);
    for(Word w:s.survey.grid)put(w);
}
static bool restore(const unsigned char *src,bool legacy,Flight& destination=state,
                    chart::Point origin={}){
    auto get=[&](){Word w=0;for(int i=0;i<4;++i)w|=Word(*src++)<<(i*8);return w;};
    auto real=[&](){
        unsigned long long bits=get();
        bits|=static_cast<unsigned long long>(get())<<32;
        double v;
        __builtin_memcpy(&v,&bits,8);
        return v;
    };
    Flight s{};
    s.seed=get();s.revision=get();s.paused=get();s.target=int(get());
    s.x=real();s.z=real();s.hx=real();s.hz=real();s.gx=real();s.gz=real();s.speed=real();
    for(auto &e:s.log)e={get(),get(),int(get()),int(get()),int(get())};
    auto coord=[](double v){return v>=-1e6 && v<=1e6;};
    if(!(coord(s.x) && coord(s.z) && coord(s.gx) && coord(s.gz) &&
         __builtin_fabs(length(s.hx,s.hz)-1)<1e-8 && s.speed>=0 && s.speed<=7.6))return false;
    if(s.paused>1 || s.target<-1 || s.target>=portCount || (!moving(s) && s.speed))return false;
    if(s.revision==~0u && moving(s))return false;
    for(Word age=0;age<capacity && age<=s.revision;age++){
        Word seq=s.revision-age;
        auto &e=s.log[seq%capacity];
        if(e.seq!=seq || e.id<-1 || e.id>=portCount)return false;
        if(!seq){
            if(e.event!=STARTED || e.id!=-1 || e.x!=milli(origin.x) || e.z!=milli(origin.z))return false;
        }else if(e.event!=COURSE_SET && e.event!=ARRIVED){
            if(chart::active.system<0 || (e.event!=DEPARTED_SYSTEM && e.event!=REACHED_SYSTEM) || e.id!=-1)return false;
        }
        if(age==0 && (e.id!=s.target || e.x!=milli(s.gx) || e.z!=milli(s.gz) || (moving(s) && e.event!=COURSE_SET)))return false;
    }
    if(!legacy){
        s.survey.found=get();
        if(s.survey.found>>chart::regionCount)return false;
        for(Word &w:s.survey.grid)w=get();
    }
    // Older saves have no scan history. Only the ship's current surroundings
    // can be recovered, as past courses may have been interrupted.
    s.survey.observe(s.x,s.z,s.seed);
    destination=s;
    return true;
}
} // namespace orbit

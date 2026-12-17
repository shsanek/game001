#include "geography.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* out;
double read(int key){return readGame(GAME,0,key);}
double systemAt(int id,int key){return readGame(SYSTEM,id,key);}
double ship(int key){return readGame(SHIP,0,key);}
double band(int id,int key){return readGame(FLEET,id,key);}
void send(int command,int a=0,int b=0){assert(act(command,a,b,0)==1);}
Bytes save(){
    auto p=savePtr();
    return {p,p+saveSize()};
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
void checkpoint(){
    auto data=save();
    if (read(SCENARIO)==TACTICAL) {
        assert(data[4]==26 && read(TILES)==609 && read(COLUMNS)==29 && read(ROWS)==21);
    } else assert(data[4]==25);
    start(51,CAMPAIGN);
    assert(load(data) && save()==data);
    assert(std::fwrite(data.data(),1,data.size(),out)==data.size());
}
void reject(int command,int a=0,int b=0){
    auto before=save();
    assert(!act(command,a,b,0) && save()==before);
}
void step(int n){
    for(int i=0;i<n;++i)send(ADVANCE,1);
}
void toStop(){
    int n=3600;
    while(!ship(PAUSED) && n--)send(ADVANCE,1);
    assert(ship(PAUSED));
}
void corrupt(int offset){
    auto before=save();
    auto chartX=readGame(TILE,0,X);
    auto data=before;
    data[offset]^=128;
    unsigned checksum=2166136261u;
    for(unsigned i=0;i<data.size()-4;i++)checksum=(checksum^data[i])*16777619u;
    for(int i=0;i<4;i++)data[data.size()-4+i]=static_cast<unsigned char>(checksum>>(8*i));
    assert(!load(data) && save()==before && readGame(TILE,0,X)==chartX);
}

// Shape and coverage checks use the same public chart queries as the view.
// The eight samples around each boundary include both parabolic tips.
void validate(const geography::Star& star){
    using namespace geography;
    auto& m=star.map;
    assert(star.radius>=4 && star.radius<=6 && star.type>=0 && star.type<5);
    assert(distance({},m.entry)==entryOrbit || std::abs(distance({},m.entry)-entryOrbit)<1e-10);
    assert(m.laneCount>=chart::portCount-1 && m.laneCount<=chart::laneLimit);
    bool reached[chart::portCount]={true};
    chart::active=m;
    for(int i=0;i<chart::portCount;++i){
        auto a=position(m.ports[i]);
        assert(distance({},a)>star.radius+chart::dockingRadius(m,i)+1);
        assert(chart::mediumAt(a.x,a.z)==SPACE);
        for(int j=0;j<i;++j){
            auto b=position(m.ports[j]);
            assert(distance(a,b)>chart::dockingRadius(m,i)+chart::dockingRadius(m,j));
            if(!chart::station(i)&&!chart::station(j))
                assert(distance({},a)-distance({},b)>m.ports[i].radius+m.ports[j].radius);
        }
    }
    for(int i=0;i<m.laneCount;i++){
        auto l=m.lanes[i];
        Point a=position(m.ports[l.a]),b=position(m.ports[l.b]);
        assert(l.a<l.b && clearance({},a,b)>star.radius);
        for(int j=0;j<i;++j){
            auto line=m.lanes[j];
            assert(l.a!=line.a || l.b!=line.b);
            assert(!crosses(a,b,position(m.ports[line.a]),position(m.ports[line.b])));
        }
        for(int n=0;n<=40;n++){
            auto p=offset(a,{b.x-a.x,b.z-a.z},n/40.);
            assert(chart::mediumAt(p.x,p.z)==SPACE && chart::laneAt(p.x,p.z)>=0);
        }
    }
    for(int n=0;n<chart::portCount;++n)for(int j=0;j<m.laneCount;++j){
        auto line=m.lanes[j];
        if(reached[line.a] || reached[line.b])reached[line.a]=reached[line.b]=true;
    }
    for(bool port:reached)assert(port);
    for(int i=0;i<chart::regionCount;++i){
        auto signal=chart::signal(0,i);
        assert(chart::regionAt(signal.x,signal.z)==i);
        assert(chart::laneAt(signal.x,signal.z)<0);
        assert(distance(m.entry,signal)>chart::baseRadius);
        auto r=m.regions[i];
        assert(r.medium==chart::oldRegions[i].medium);
        for(double x:{-1.,-.7,0.,.7,1.})for(double side:{-1.,1.}){
            double z=side*std::sqrt(1-x*x);
            auto inner=r.point(.999*x,.999*z),outer=r.point(1.001*x,1.001*z);
            assert(chart::regionAt(inner.x,inner.z)==i && chart::regionAt(outer.x,outer.z)==-1);
            assert(std::abs(outer.x)<80 && std::abs(outer.z)<80);
            for(int j=0;j<chart::regionCount;++j)
                if(i!=j)assert(!m.regions[j].contains(inner.x,inner.z));
        }
    }
    for(auto g:m.routes){
        assert(distance(g.base,m.entry)>chart::baseRadius);
        assert(distance(g.base,g.watch)<23 && distance(g.base,g.turn)<23);
        assert(g.crew>0 && g.crew<=63);
    }
}
void geographyTests(){
    using namespace geography;
    for(int id:{0,1}){
        Stream fallback{0};
        Chart m{}; m.system=id;
        assert(settlements(m,fallback) && regions(m,fallback));
    }
    for(unsigned seed=0;seed<256;seed++){
        Star all[stars]{};
        generate(all,seed);
        unsigned types=0;
        for(int i=0;i<stars;i++){
            const auto& s=all[i];
            validate(s);
            types|=1u<<s.type;
            for(int j=0;j<i;++j){
                assert(distance(s.pos,all[j].pos)>=starSeparation);
                assert(s.map.key!=all[j].map.key);
            }
        }
        assert(types==31);
    }
}
}
int main(){
    geographyTests();
    out=std::fopen("build/galaxy.snapshots","wb");
    assert(out);
    start(42,CAMPAIGN);
    const auto old=save();
    assert(read(SYSTEMS)==0 && old[4]==15);
    reject(TRANSFER,1);
    start(42,GALAXY);
    const auto initial=save();
    const auto planet=readGame(TILE,0,X);
    const auto portId=readGame(TILE,0,UID);
    assert(read(SYSTEMS)==7 && read(SYSTEM_ID)==0 && read(DESTINATION)==-1 && ship(SHIP_Z)==12);
    assert(read(ROSTER_COUNT)==3 && read(DISCOVERIES)==0 && readGame(SIGNAL,0,X)==-1);
    assert(systemAt(0,VISITED)==1 && !systemAt(1,VISITED) && systemAt(7,X)==-1);
    reject(TRANSFER,-1);reject(TRANSFER,0);reject(TRANSFER,7);reject(TRANSFER,1,1);
    start(43,GALAXY);
    assert(readGame(TILE,0,X)!=planet);
    start(42,GALAXY);
    assert(save()==initial && readGame(TILE,0,X)==planet);
    checkpoint();
    send(SELECT,2);
    step(250);
    assert(read(DOCKED)==2);
    send(PORT,1);reject(TRANSFER,1);send(PORT,0);
    send(TRANSFER,1);
    assert(read(DOCKED)==-1);
    assert(load(initial));

    // Flight from a non-port, no gate or fuel action, held and resumed twice.
    send(PAUSE_FLIGHT,1);
    send(TRANSFER,1);
    assert(read(TRANSIT_TOTAL)==systemAt(1,DURATION) && ship(UNDERWAY));
    reject(ADVANCE,1);reject(PORT,1);reject(SELECT,1);reject(COURSE,1,1);reject(TRANSFER,2);
    send(PAUSE_FLIGHT,0);
    step(97);
    send(DIALOGUE,1);reject(ADVANCE,1);send(DIALOGUE,0);
    send(PAUSE_FLIGHT,1);
    assert(read(TRANSIT_TICKS)==97 && read(WORLD_TICKS)==97);
    assert(std::abs(read(GALAXY_X)-(systemAt(0,X)+(systemAt(1,X)-systemAt(0,X))*97/read(TRANSIT_TOTAL)))<1e-10);
    checkpoint();
    constexpr int absent=4*(intercept::Fleet::words+chart::Survey::words+2);
    const int metadata=saveSize()-4-6*absent-4*(32+4);
    corrupt(metadata);corrupt(metadata+4);corrupt(metadata+11);corrupt(metadata+12);
    corrupt(metadata+16+4);corrupt(saveSize()-4-absent);
    send(PAUSE_FLIGHT,0);
    step(int(read(TRANSIT_TOTAL)-read(TRANSIT_TICKS)-1));
    checkpoint();
    step(1);
    assert(ship(PAUSED) && !ship(UNDERWAY) && read(SYSTEM_ID)==1 && read(DESTINATION)==-1);
    assert(read(WORLD_TICKS)==367 && readGame(TILE,0,UID)!=portId);
    assert(readGame(LOG,0,EVENT)==REACHED_SYSTEM && readGame(LOG,1,EVENT)==DEPARTED_SYSTEM);
    assert(readGame(LOG,0,SYSTEM_ID)==1 && readGame(LOG,1,SYSTEM_ID)==1 && readGame(LOG,2,SYSTEM_ID)==0);
    const auto arrival=save();
    checkpoint();
    send(SELECT,1);
    send(PAUSE_FLIGHT,0);
    toStop();
    assert(band(0,FLEET_VISIBLE) && band(-1,FLEET_PENDING)==-1);
    send(PAUSE_FLIGHT,0);
    toStop();
    assert(read(WORLD_TICKS)==692 && read(DOCKED)==1 && band(-1,FLEET_PENDING)==0);
    reject(TRANSFER,0);
    send(INTERCEPT);
    assert(read(SITE)==SURFACE && read(LOCATION)==1);
    reject(ADVANCE,1);reject(TRANSFER,0);
    checkpoint();
    assert(voyageAuto() && read(OUTCOME)==VICTORY);
    send(RETURN_CREW);
    assert(read(DOCKED)==1 && read(WORLD_TICKS)==692 && band(0,FLEET_RESULT)==VICTORY);
    send(PORT,1);send(PORT,0);
    checkpoint();
    const double cargo=read(CARGO_COUNT);
    assert(cargo>0);
    send(TRANSFER,0);send(PAUSE_FLIGHT,0);toStop();
    assert(band(0,FLEET_RESULT)==ONGOING && readGame(TILE,0,UID)==portId);
    send(TRANSFER,1);send(PAUSE_FLIGHT,0);toStop();
    assert(band(0,FLEET_RESULT)==VICTORY && read(CARGO_COUNT)==cargo);
    checkpoint();

    assert(load(arrival));
    send(COURSE,3450,-39900);send(PAUSE_FLIGHT,0);toStop();
    assert(readGame(SIGNAL,3,VISIBLE) && !readGame(SIGNAL,3,INVESTIGATED));
    send(INVESTIGATE,3);send(PAUSE_FLIGHT,0);toStop();
    assert(readGame(SIGNAL,3,INVESTIGATED) && read(INSPECTED)==1);
    assert(band(-1,FLEET_SITE)==DECK && band(-1,FLEET_LOCATION)==206);
    send(INTERCEPT);
    // Keep exploring after this larger patrol. The route test must not
    // require winning a second battle with the three founders.
    send(RETREAT,int(read(ACTIVE)));
    assert(voyageAuto() && read(OUTCOME)==RETREATED);
    send(RETURN_CREW);
    checkpoint();
    send(TRANSFER,0);send(PAUSE_FLIGHT,0);toStop();
    assert(!read(INSPECTED) && !read(DISCOVERIES) && !readGame(SIGNAL,3,VISIBLE));
    assert(systemAt(1,DISCOVERIES)==1);
    send(TRANSFER,1);send(PAUSE_FLIGHT,0);toStop();
    assert(read(INSPECTED)==1 && readGame(SIGNAL,3,INVESTIGATED));
    assert(probe(3.459,-39.747,SCANNED)==1);
    checkpoint();

    assert(load(arrival));
    send(COURSE,-30595,46139);
    for(int i=0;i<8;i++){
        if(band(-1,FLEET_PENDING)>=0){
            send(INTERCEPT);
            if(read(SITE)==ASTEROID)break;
            send(RETREAT,int(read(ACTIVE)));
            assert(voyageAuto() && read(OUTCOME)==RETREATED);send(RETURN_CREW);
        }
        send(PAUSE_FLIGHT,0);toStop();
    }
    assert(read(SITE)==ASTEROID && read(LOCATION)==4);
    checkpoint();
    assert(load(old) && save()==old && readGame(TILE,0,X)==-17.6);
    start(~0u,GALAXY);
    send(COURSE,1000000000,-1000000000);
    step(12);
    send(TRANSFER,6);
    step(80);
    assert(read(WORLD_SEED)==4294967295.);
    checkpoint();
    std::fclose(out);
    std::puts("C++ galaxy: 1,792 charts, orbits, edges, connected routes, transit, landing, survey, persistent fleets and v15/v25/v26 OK");
}

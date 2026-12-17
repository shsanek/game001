// Native reference for the same flight issued to the embedded Wasm module.
#include "../../core/api.h"
#include "../../core/chart.h"
#include <cassert>
#include <cstdio>
#include <string>

static void snapshot(const std::string &name){
    auto file=std::fopen(name.c_str(),"wb");
    assert(file && std::fwrite(savePtr(),saveSize(),1,file)==1);
    assert(std::fclose(file)==0);
}

int main(int argc,char **argv){
    assert(argc==2);
    start(42,ORBIT);
    assert(act(COURSE,-22000,-14500,0));
    assert(act(ADVANCE,75,0,0));
    assert(act(COURSE,8243,13192,0));
    assert(act(ADVANCE,20,0,0));
    assert(act(PAUSE_FLIGHT,1,0,0));
    snapshot(argv[1]);

    // Main roads and local routes are genuinely clear corridors. The game
    // never silently overrides the speed of a tile under a road.
    for(const auto &lane:chart::lanes){
        auto a=chart::ports[lane.a],b=chart::ports[lane.b];
        for(int i=0;i<=500;++i){
            double t=i/500.;
            double x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
            assert(probe(x,z,MEDIUM)==SPACE);
            if(i>0 && i<500)assert(probe(x,z,SURVEYED)==1);
        }
    }
    for(unsigned seed:{0u,42u,0xffffffffu})
        for(int id=0;id<chart::regionCount;id++){
            auto p=chart::signal(seed,id);
            assert(probe(p.x,p.z,REGION)==id);
            assert(probe(p.x,p.z,LANE_ID)==-1);
        }

    start(42,ORBIT);
    // Compare fixed single-tick native movement with batched Wasm ADVANCE.
    constexpr int waypoints[][2]={{-15,-13},{30,22},{-41,42},{-48,34},{-34,50},
        {45,-46},{2,26},{30,-20},{-40,0},{11,-50},{0,0}};
    for(const auto &p:waypoints){
        assert(act(COURSE,p[0]*1000,p[1]*1000,0));
        for(int n=0;n<3600 && readGame(SHIP,0,UNDERWAY);++n)assert(act(ADVANCE,1,0,0));
        assert(!readGame(SHIP,0,UNDERWAY));
        assert(readGame(SHIP,0,SHIP_X)==p[0] && readGame(SHIP,0,SHIP_Z)==p[1]);
    }
    assert(readGame(GAME,0,DISCOVERIES)==chart::regionCount);
    snapshot(std::string(argv[1])+".chart");
}

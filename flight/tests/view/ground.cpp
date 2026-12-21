#include "../../core/api.h"
#include "../../core/globe.h"
#include "../../view/view.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <vector>

// The landscape has its own cached heights and reuses the service models.
// Check order independence, including switching to a yard close-up and back.
static unsigned frame(int w,int h,globe::Vec p,float zoom,float angle){
    auto hor=globe::east(p);
    auto right=hor*std::cos(angle)+cross(p,hor)*std::sin(angle);
    int n=draw(w,h,p.x,p.y,zoom,angle,1,-1,p.z,right.x,right.y,right.z);
    assert(n%3==0&&n<320000&&opaqueCount()<n);
    assert(worldView()[47]==2);
    unsigned digest=2166136261u;
    for(int i=0;i<n;++i){
        auto v=mesh()[i];
        assert(std::isfinite(v.x)&&std::isfinite(v.y)&&v.z>=0&&v.z<=1);
        auto p=reinterpret_cast<const unsigned char*>(&v);
        for(unsigned j=0;j<sizeof(Vertex);j++)digest=(digest^p[j])*16777619u;
    }
    // Even on a face edge or at either pole the centre ray must strike.
    assert(groundRay(0,0,0,1)>0);
    return digest;
}
int main(){
    for(int id:{0,1,3,4,5,7}){
        start(id==3?1:42,GALAXY);
        act(SELECT,id,0,0);
        for(int i=0;i<8&&!readGame(GAME,0,CAN_DESCEND);i++){
            act(PAUSE_FLIGHT,0,0,0);
            act(ADVANCE,3000,0,0);
            const int contact=int(readGame(FLEET,-1,FLEET_PENDING));
            if(contact>=0){
                // A patrol may initiate a naval fight before landing.
                const auto result=[](){return readGame(ENCOUNTER,0,EN_RESULT);};
                if(result()!=NAV_LIVE){
                    const bool radio=readGame(FLEET,contact,FLEET_BOARDING)==1;
                    assert(act(radio?OPEN_NAVAL:INTERCEPT,0,0,0));
                }
                if(result()==NAV_LIVE){
                    assert(navalOrder(NAV_PRIORITY,PW_CLOAK,0));
                    if(!readPower(0,0,PW_CLOAK_REASON))assert(navalOrder(NAV_CLOAK,1,0));
                    assert(navalOrder(NAV_BOARD,0,0));
                    assert(navalOrder(NAV_PAUSE,0,0));
                    for(int n=0;n<180&&result()==NAV_LIVE;++n)assert(navalStep(1000));
                    assert(result()==NAV_BOARDED&&act(END_NAVAL,NAV_BOARDED,0,0));
                }
                assert(readGame(GAME,0,SCENARIO)==TACTICAL);
                assert(voyageAuto());
                assert(act(RETURN_CREW,0,0,0));
            }
        }
        assert(act(DESCEND,0,0,0));
        auto bytes=savePtr();
        const std::vector<unsigned char> original(bytes,bytes+saveSize());
        globe::Vec p{readGame(TOWN,0,X),readGame(TOWN,0,Y),readGame(TOWN,0,Z)};
        auto check=frame(612,672,p,28,.44f);
        assert(drawYard(612,300,VESPER,.3f,.6f)>0);
        assert(check==frame(612,672,p,28,.44f));
        const auto seed=unsigned(readGame(GAME,0,GROUND_SEED));
        const int kind=int(readGame(GAME,0,GROUND_KIND));
        assert(std::abs(groundRay(p.x,p.y,p.z,0)-globe::height(seed,kind,p))<.0001);
        for(auto q:{p,globe::unit(180,0),globe::unit(0,90),globe::unit(0,-90),
                    globe::normalized({1,1,1}),globe::normalized({1,-1,0})}){
            for(int i=0;i<5;i++){
                int w=i==4?3840:1440,h=i==4?2160:900;
                auto crc=frame(w,h,q,4+i*13,i*.75f);
                std::printf("%d %d %u\n",id,i,crc);
            }
        }
        bytes=savePtr();
        assert(original==std::vector<unsigned char>(bytes,bytes+saveSize()));
    }

    // A town outside the old 4-site UID range still marks the correct
    // parent on the orbital map. Exercise the chart's radius lookup.
    start(42,GALAXY);
    assert(act(SELECT,0,0,0));assert(act(ADVANCE,3600,0,0));assert(act(ADVANCE,3600,0,0));
    assert(act(DESCEND,0,0,0));assert(act(SELECT,1,0,0));
    assert(act(PAUSE_FLIGHT,0,0,0));assert(act(ADVANCE,3600,0,0));
    assert(act(PORT,1,0,0));
    const int job=int(readGame(JOB,JOB_DELIVERY,JOB_ID));
    assert(act(JOB_ORDER,JOB_ACCEPT,job,0));
    assert((int(readGame(JOB,-1,JOB_GOAL))&255)>=64);
    assert(act(PORT,0,0,0));assert(!act(ASCEND,0,0,0));
    assert(act(SELECT,0,0,0));assert(act(PAUSE_FLIGHT,0,0,0));
    assert(act(ADVANCE,3600,0,0));assert(act(ASCEND,0,0,0));
    assert(draw(612,672,0,0,8,0,1,-1,0,0)>0);
}

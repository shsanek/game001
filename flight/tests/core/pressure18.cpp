// Standalone, like autoturn17.cpp. The trace uses only game commands.
// The remaining unit tests arrange combat and market boundary conditions.
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>
#include "../../core/game.cpp"

namespace {
using Bytes=std::vector<unsigned char>;
int read(int key){return int(readGame(GAME,0,key));}
int job(int key,int i=-1){return int(readGame(JOB,i,key));}
Bytes bytes(){const auto* p=savePtr();return {p,p+saveSize()};}
FILE* trace;
void step(int command,int a=0,int b=0,int c=0){
    assert(command<0 ? startCampaign(a,b) : act(command,a,b,c));
    const auto data=bytes();
    unsigned hash;
    std::memcpy(&hash,data.data()+data.size()-4,4);
    std::fprintf(trace,"%d %d %d %d %u %d\n",command,a,b,c,hash,job(JOB_GRADE));
    const bool open=read(PORT_OPEN);
    start(17,DRILL);
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restoreCampaign(int(data.size()),GALAXY)==data[4] && bytes()==data);
    if(open)assert(act(PORT,1,0,0));
}
void sail(int id){
    if(read(PORT_OPEN))step(PORT);
    step(SELECT,id);
    for(int i=0;i<32 && readGame(SHIP,0,UNDERWAY);++i){
        if(travel.pending()>=0)step(AVOID);
        if(orbit::state.paused)step(PAUSE_FLIGHT);
        step(ADVANCE,3600);
    }
    assert(read(DOCKED)==id);
    step(PORT,1);
}
void flight(int id){
    step(-1,42,id);
    sail(0);
    assert(job(JOB_GRADE)==0 && job(JOB_NEXT_WAVE)==12 && job(JOB_NEXT_PAY)==55);
    step(PORT);step(DESCEND);
    sail(1);
    const int archive=job(JOB_ID,JOB_ARCHIVE);
    assert(job(JOB_TOTAL,JOB_ARCHIVE)==78);
    step(JOB_ORDER,JOB_ACCEPT,archive);
    sail(0);step(JOB_ORDER,JOB_COLLECT,archive);
    sail(1);step(JOB_ORDER,JOB_CLAIM,archive);
    assert(job(JOB_ID,JOB_ARCHIVE)<0 && job(JOB_SUPPLIED,JOB_ARCHIVE)==1);
    sail(0);step(PORT);step(ASCEND);step(PORT,1);
    const int invoice=job(JOB_ID,JOB_DELIVERY);
    const int port=job(JOB_TARGET,JOB_DELIVERY)&255;
    assert(port==1 && job(JOB_PREMIUM,JOB_DELIVERY)==0);
    step(JOB_ORDER,JOB_ACCEPT,invoice);
    const int pay=job(JOB_TOTAL);
    if(id==START_COURIERS)step(HIRE,4);
    sail(port);
    assert(job(JOB_TOTAL)==pay && job(JOB_OFFER_GRADE)==0);
    step(JOB_ORDER,JOB_CLAIM,invoice);
    assert(job(JOB_GRADE)==1);
    sail(0);
    assert((job(JOB_TARGET,JOB_DELIVERY)&255)!=port);
    step(PORT);step(DESCEND);sail(1);
    assert(job(JOB_ID,JOB_ARCHIVE)>0 && !job(JOB_SUPPLIED,JOB_ARCHIVE));
}
void readiness(){
    assert(startCampaign(42,START_SETTLERS));
    travel.jobs.renown=300;
    travel.hull.installed=1u<<INFIRMARY;
    for(int i=0;i<12;++i){
        squad.at(i).level=i<5 ? 2 : 1;
        auto& m=squad.at(i);
        m.head=0;
        if(i<4){
            m.kit=gear::fixture(i);
            m.head=100;m.body=100;
        }
    }
    assert(job(JOB_STRENGTH)==130 && job(JOB_GRADE)==3);
    auto& m=squad.at(0);
    m.hp=1;assert(job(JOB_GRADE)==2);
    m.hp=m.value(HEALTH);
    m.injuries.mask=injury::bit(LEG_BRUISE);assert(job(JOB_GRADE)==2);
    m.injuries.mask=0;
    m.head=79;assert(job(JOB_GRADE)==2);
    m.head=80;assert(job(JOB_GRADE)==3);
    m.kit.items[MODULE].condition=0;assert(job(JOB_GRADE)==2);
    m.kit=gear::fixture(field::crew-1);
    m.kit.items[BATTERY].condition=0;
    m.kit.items[SPARE].condition=0;
    assert(job(JOB_GRADE)==2);
    m.kit.items[BATTERY].condition=1;
    assert(job(JOB_GRADE)==3);
    squad.order[12]=12;
    ++squad.count;
    assert(squad.swap(0,12));
    assert(job(JOB_STRENGTH)==130 && job(JOB_GRADE)==2);
    assert(squad.swap(0,12));
    travel.hull.installed=0;
    assert(job(JOB_GRADE)==1);
    travel.hull.installed=1u<<INFIRMARY;
    travel.hull.kind=VESPER;
    assert(job(JOB_GRADE)==2);
    travel.hull.installed|=1u<<QUARTERS;
    assert(job(JOB_GRADE)==3);
}
void patrols(){
    assert(startCampaign(42,START_SETTLERS));
    auto& f=travel.cluster.fleet();
    auto& g=f.band[1];
    const auto r=chart::active.routes[1];
    g.leg=1;
    assert(f.assign(1,1));
    f.muster(1,r,4);
    assert(g.mask==r.crew && f.unassign(1,1));
    g.visible=1;f.muster(1,r,4);assert(g.mask==r.crew);
    g.visible=0;g.pos=r.turn;f.muster(1,r,4);assert(g.mask==r.crew);
    g.pos=r.base;f.muster(1,r,4);assert(g.mask==15);
    assert(!f.valid(orbit::state,0,-1));
    assert(f.valid(orbit::state,0,-1,chart::active,true,4));
    g.mask=11;
    assert(!f.valid(orbit::state,0,-1,chart::active,true,4));
}
void supply(){
    using namespace commerce;
    assert(startCampaign(42,START_FOUNDERS));
    auto& book=travel.bank.goodsBook;
    const int n=ground::index(ground::uid(0,0,1));
    auto& flow=book.flow[n];
    const auto p=travel.tradePort(n,42,0);
    assert(p.needs==PHYTOGEL && p.bid(p.needs)==331);
    auto& inventory=stores.cargo;
    for(int i=0;i<4;i++){
        inventory.items[0]=Cargo::shipment(i,PHYTOGEL,0,260);
        inventory.count=1;book.load=1;book.issued=i+1;
        assert(book.sell(p,0,inventory.read(0,SERIAL),travel.bank,inventory));
        book.dawn(i+1);
        assert(flow.fulfilled()==i+1);
    }
    assert(p.bid(p.needs)==228 && p.read(-1,FULL_BIDS)==0);
    book.dawn(resupply);
    assert(p.bid(p.needs)==331 && p.read(-1,FULL_BIDS)==4);
    assert(jobs::freight::required(0)==0 && jobs::freight::required(4)==3);
}
// A controlled calendar sample. Waiting incurs the normal bills. These
// runs measure patrol formation, not the solvency of an idle account.
void sample(){
    constexpr int days[]={1,35,125};
    int masks[3]{},hits[3]{},opponents[3]{},dangerous[3]{},miss[3]{};
    for(int seed=1;seed<=32;++seed){
        assert(startCampaign(seed,START_FOUNDERS));
        assert(act(SELECT,0,0,0));
        while(orbit::moving(orbit::state))assert(act(ADVANCE,3600,0,0));
        for(int k=0;k<3;++k){
            while(read(WORLD_DAY)<days[k]){
                assert(act(CAMP,0,0,0));
                while(read(CAMP_TICKS))assert(act(ADVANCE,3600,0,0));
            }
            const auto prior=bytes();
            for(int i=0;i<7;++i)masks[k]+=__builtin_popcount(travel.cluster.fleet().band[i].mask);
            for(int i=1;i<chart::portCount;i++){
                const int risk=int(readGame(FORECAST,i,ROUTE_RISK));
                dangerous[k]+=risk==3;
                assert(act(SELECT,i,0,0));
                while(orbit::moving(orbit::state) && travel.pending()<0){
                    if(orbit::state.paused)assert(act(PAUSE_FLIGHT,0,0,0));
                    assert(act(ADVANCE,3600,0,0));
                }
                if(travel.pending()>=0){
                    ++hits[k];miss[k]+=risk==1;
                    opponents[k]+=__builtin_popcount(travel.cluster.fleet().mask());
                }
                std::memcpy(savePtr(),prior.data(),prior.size());
                assert(restore(int(prior.size())) && bytes()==prior);
            }
        }
    }
    for(int k=0;k<3;++k)
        std::printf("Day %d · 224 crews %d members · 256 legs · grade III %d contacts %d opponents %d grade I contacts %d\n",
            days[k],masks[k],dangerous[k],hits[k],opponents[k],miss[k]);
    assert(masks[2]>masks[1] && masks[1]>masks[0] && opponents[2]>opponents[0]);
}
}
int main(int argc,char** argv){
    trace=std::fopen("build/pressure18.trace","w");assert(trace);
    for(int i=0;i<3;i++)flight(i);
    std::fclose(trace);
    readiness();patrols();supply();
    if(argc>1 && !std::strcmp(argv[1],"--survey"))sample();
    std::puts("Pressure18 native: demand, roster, lanes, supply, contracts, snapshots");
}

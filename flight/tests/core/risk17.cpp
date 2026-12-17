#include "api.h"
#include <cassert>
#include <cstdio>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <vector>

// Measure real flights through the same command interface as the page.
// ADVANCE stops at the scanner warning. Continue on the plotted course.
// All cohorts count a pending encounter, never a sighting, as a hit.
namespace {
using Bytes=std::vector<unsigned char>;
int game(int key){return int(readGame(GAME,0,key));}
int ship(int key){return int(readGame(SHIP,0,key));}
int job(int key,int i=-1){return int(readGame(JOB,i,key));}
int pending(){return int(readGame(FLEET,-1,FLEET_PENDING));}
void send(int command,int a=0,int b=0){assert(act(command,a,b,0));}
Bytes save(){
    const auto* p=savePtr();
    return {p,p+saveSize()};
}
void load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    assert(restore(int(data.size())) && save()==data);
}
struct Flight {
    bool hit=false,warn=false;
    int group=-1,size=0;
};
Flight fly(int stop){
    send(SELECT,stop);
    Flight f{};
    for(int guard=0;guard<200000;++guard){
        if(ship(PAUSED))send(PAUSE_FLIGHT);
        // Keep the old campaign's free-running clock from idling at ports.
        send(ADVANCE,1);
        if(pending()>=0){
            f.hit=true;
            f.group=pending();
            f.size=int(readGame(FLEET,f.group,FLEET_SIZE));
            assert(f.size>=1 && f.size<=12);
            return f;
        }
        if(game(DOCKED)==stop)return f;
        if(ship(PAUSED))f.warn=true;
    }
    std::abort();
}
#if __has_include("pace.h") && !defined(ASTERA_16)
void parity(){
    FILE* out=std::fopen("build/risk17.snapshots","wb");
    assert(out);
    auto point=[&](){
        const auto data=save();
        assert(std::fwrite(data.data(),1,data.size(),out)==data.size());
        load(data);
    };
    for(int key:{5,42,43}){
        assert(startCampaign(key,START_SETTLERS));
        assert(!fly(0).hit);
        send(PORT,1);
        const auto before=save();
        const int id=job(JOB_ID,JOB_DELIVERY);
        const int target=job(JOB_TARGET,JOB_DELIVERY)&255;
        const int risk=key==42 ? 1 : 3;
        assert(job(JOB_RATING,JOB_DELIVERY)==risk);
        assert(readGame(FORECAST,target,ROUTE_RISK)==risk && before==save());
        send(JOB_ORDER,JOB_ACCEPT,id);
        send(PORT,0);
        point();
        send(SELECT,target);
        while(ship(UNDERWAY) && pending()<0){
            if(ship(PAUSED))send(PAUSE_FLIGHT);
            send(ADVANCE,3600);
            if(ship(PAUSED))point();
        }
        assert(job(JOB_RATING)==risk);
        if(key==42){
            assert(pending()<0 && game(DOCKED)==target);
            continue;
        }
        assert(pending()==5 && readGame(FLEET,5,FLEET_SIZE)==(key==5 ? 2 : 6));
        send(INTERCEPT);
        assert(voyageAuto() && game(OUTCOME)==VICTORY);
        send(RETURN_CREW);
        point();
    }
    std::fclose(out);
}
#endif
// Alter course once on the first visible pirate report. Pick the side
// opposite that pirate and resume the original destination afterwards.
bool detour(){
    send(PORT,1);
    const int target=job(JOB_TARGET,JOB_DELIVERY)&255;
    send(JOB_ORDER,JOB_ACCEPT,job(JOB_ID,JOB_DELIVERY));
    const auto signedTotal=job(JOB_TOTAL),risk=job(JOB_RATING),before=game(REWARDS)-job(JOB_ADVANCE);
    send(PORT,0);
    send(SELECT,target);
    if(ship(PAUSED))send(PAUSE_FLIGHT);
    while(!ship(PAUSED) && ship(UNDERWAY))send(ADVANCE,1);
    if(pending()>=0 || !ship(UNDERWAY))return false;
    const auto read=[](int key){return readGame(SHIP,0,key);};
    const double x=read(SHIP_X),z=read(SHIP_Z);
    double ux=read(GOAL_X)-x,uz=read(GOAL_Z)-z;
    const double d=std::hypot(ux,uz);
    ux/=d;uz/=d;
    for(int i=0;i<game(GROUPS);++i)if(readGame(FLEET,i,FLEET_VISIBLE)==1){
        const double px=readGame(FLEET,i,FLEET_X)-x,pz=readGame(FLEET,i,FLEET_Z)-z;
        const double side=ux*pz-uz*px>0 ? -12 : 12;
        send(COURSE,int(std::round((x-side*uz)*1000)),int(std::round((z+side*ux)*1000)));
        break;
    }
    while(ship(UNDERWAY)){
        if(ship(PAUSED))send(PAUSE_FLIGHT);
        send(ADVANCE,1);
        if(pending()>=0)return false;
    }
    if(fly(target).hit)return false;
    send(PORT,1);
    assert(job(JOB_RATING)==risk && job(JOB_TOTAL)==signedTotal);
    send(JOB_ORDER,JOB_CLAIM,job(JOB_ID));
    assert(game(REWARDS)==before+signedTotal);
    return true;
}
struct Stats {
    int n=0,hits=0,warnings=0,warnedHits=0;
    int groups[12]{};
    void add(Flight f){
        if(f.hit)++groups[f.size-1];
        ++n;hits+=f.hit;warnings+=f.warn;warnedHits+=f.hit && f.warn;
    }
    void dump(const char* label) const {
        std::printf("%-16s %4d / %4d  (%5.1f%%) · warnings %d, before hits %d · 1..12:",
                    label,hits,n,n ? hits*100./n : 0,warnings,warnedHits);
        for(int size:groups)std::printf(" %d",size);
        std::puts("");
    }
};
struct Ratings {
    Stats all{},by[3]{};
    void add(int risk,Flight f){
        assert(risk>=1 && risk<=3);
        by[risk-1].add(f);
        all.add(f);
    }
    void dump(const char* name) const {
        all.dump(name);
        for(int i=0;i<3;i++)by[i].dump(i==0 ? "  I" : i==1 ? "  II" : "  III");
    }
};
Stats first,ordinary;
Ratings orbit,initial,surface;
int seed;
void delivery(int source,bool ground){
    send(PORT,1);
    const int risk=job(JOB_RATING,JOB_DELIVERY);
    const int id=job(JOB_ID,JOB_DELIVERY);
    const int uid=job(JOB_TARGET,JOB_DELIVERY),local=uid&255;
    const int target=ground ? (local<64 ? local%4 : 4+(local-64)%5) : local;
    const int total=job(JOB_TOTAL,JOB_DELIVERY);
    const int payroll=game(REWARDS);
    send(JOB_ORDER,JOB_ACCEPT,id);
    assert(job(JOB_RATING)==risk && job(JOB_TOTAL)==total && job(JOB_GOAL)==uid);
    send(PORT,0);
    const auto f=fly(target);
    assert(job(JOB_RATING)==risk && job(JOB_TOTAL)==total);
    if(!ground && !source)initial.add(risk,f);
    (ground ? surface : orbit).add(risk,f);
    if(!f.hit){
        send(PORT,1);
        send(JOB_ORDER,JOB_CLAIM,id);
        assert(game(REWARDS)==payroll+total);
    }
    if(seed<=12 || seed==42 || (f.hit && !ground && (!source || f.size>=4 || !f.warn)))
        std::printf("%3d %s %d -> %d risk %d · %d cr · group %d · tick %d · size %d · warn %d\n",
                    seed,ground ? "town" : "port",source,target,risk,total,f.group,game(WORLD_TICKS),f.size,f.warn);
}
}
int main(int argc,char** argv){
    const int runs=argc>1 ? std::atoi(argv[1]) : 32;
#if __has_include("pace.h") && !defined(ASTERA_16)
    parity();
    if(argc>2){
        const int approaches=std::atoi(argv[2]);
        for(int i=0;i<approaches;i++){
            start(unsigned(i),GALAXY);
            const auto trial=fly(0);
            assert(!trial.hit && !trial.warn);
        }
        std::printf("Uninterrupted approaches to first port %d\n",approaches);
    }
#endif
    int victories[START_COUNT]{},routed[START_COUNT]{},unresolved[START_COUNT]{},detours=0;
    for(seed=1;seed<=runs;++seed){
        start(seed,GALAXY);
        auto intro=fly(0);
        first.add(intro);
        if(intro.hit)continue;
        auto arrival=save();
        delivery(0,false);
        if(pending()>=0){
            for(int origin=0;origin<START_COUNT;++origin){
                if(origin!=START_FOUNDERS){
                    assert(startCampaign(seed,origin));
                    assert(!fly(0).hit);
                    send(PORT,1);
                    const int target=job(JOB_TARGET,JOB_DELIVERY)&255;
                    send(JOB_ORDER,JOB_ACCEPT,job(JOB_ID,JOB_DELIVERY));
                    send(PORT,0);
                    assert(fly(target).hit);
                }
                send(INTERCEPT);
                if(!voyageAuto()){
                    std::printf("  unresolved %d origin %d\n",seed,origin);
                    ++unresolved[origin];
                    continue;
                }
                victories[origin]+=game(OUTCOME)==VICTORY;
                send(RETURN_CREW);
                routed[origin]+=!game(ROSTER_COUNT);
            }
            load(arrival);
            detours+=detour();
        }
        for(int next=1;next<9;next++){
            load(arrival);
            auto plain=fly(next);
            ordinary.add(plain);
            if(!plain.hit)delivery(next,false);
        }
        load(arrival);
        send(DESCEND);
        auto capital=save();
        const int towns=game(TOWNS);
        for(int i=1;i<towns;++i){
            load(capital);
            auto local=fly(i);
            while(local.hit || ship(UNDERWAY)){
                if(local.hit)send(AVOID);
                if(ship(PAUSED))send(PAUSE_FLIGHT);
                send(ADVANCE,3600);
                local.hit=pending()>=0;
            }
            assert(game(DOCKED)==i);
            delivery(i,true);
        }
    }
    first.dump("entry -> 0");
    ordinary.dump("0 -> 1..8");
    initial.dump("first contract");
    for(int origin=0;origin<START_COUNT;++origin)
        std::printf("  origin %d: wins %d / %d · all lost %d · unresolved %d\n",origin,victories[origin],initial.all.hits,routed[origin],unresolved[origin]);
    std::printf("  arrival without contact using detour %d / %d\n",detours,initial.all.hits);
    orbit.dump("all orbital");
    surface.dump("all local");
#if __has_include("pace.h") && !defined(ASTERA_16)
    if(runs>=32){
        assert(!first.hits && ordinary.hits>ordinary.n/8 && ordinary.hits<ordinary.n/2);
        assert(initial.all.hits>0 && initial.all.hits<runs/2 && detours*2>=initial.all.hits);
        assert(orbit.all.hits==orbit.all.warnedHits && surface.all.hits==surface.all.warnedHits);
        for(auto* sample:{&orbit,&surface}){
            const auto* grades=sample->by;
            assert(grades[0].n>sample->all.n/3 && grades[0].hits*10<grades[0].n);
            assert(grades[2].hits*2>grades[2].n && grades[2].n>0);
            assert(grades[1].hits*grades[2].n<grades[2].hits*grades[1].n);
        }
        assert(orbit.by[2].groups[5] && victories[START_COURIERS] && victories[START_SETTLERS]);
    }
#endif
}

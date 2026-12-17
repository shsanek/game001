// The release model. Each accepted flight tick runs separately here.
// clock17.mjs replays these same commands in full batches in the packed game.
#include "api.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <vector>

namespace {
constexpr int day=6300;
int game(int key){return int(readGame(GAME,0,key));}
int ship(int key){return int(readGame(SHIP,0,key));}
int next(int key,int id=-1){return int(readGame(FORECAST,id,key));}
int group(int key){return int(readGame(FLEET,-1,key));}
std::vector<unsigned char> save(){
    const auto *p=savePtr();
    return {p,p+saveSize()};
}
std::FILE* logFile;
int events=0;
void send(int command,int a=0,int b=0,int ok=1){
    const auto prior=save();
    const int start=game(WORLD_TICKS);
    int result=0;
    if(command==-2)result=startCampaign(a,b);
    else if(command==-1)result=voyageAuto();
    else if(command==ADVANCE && ok){
        for(int i=0;i<a;++i){
            if(!act(command,1,0,0))break;
            result=1;
        }
    }else result=act(command,a,b,0);
    if(result!=ok)std::fprintf(stderr,"clock step %d: %d %d %d at %d\n",events,command,a,b,start);
    assert(result==ok);
    if(!ok)assert(prior==save());
    auto data=save();
    const int ticks=game(WORLD_TICKS);
    assert(game(WORLD_DAY)==1+ticks/day && game(WORLD_HOUR)==(ticks%day)*24/day &&
           game(WORLD_MINUTE)==(ticks%day)*1440/day%60);
    std::fprintf(logFile,"%d %d %d %d %zu\n",command,a,b,ok,data.size());
    assert(std::fwrite(data.data(),1,data.size(),logFile)==data.size());
    ++events;
}
void resume(){if(ship(PAUSED))send(PAUSE_FLIGHT);}
void finish(){
    for(int i=0;ship(UNDERWAY)&&i<50;++i){
        if(group(FLEET_PENDING)>=0)send(AVOID);
        resume();
        send(ADVANCE,3600);
    }
    assert(!ship(UNDERWAY)&&ship(PAUSED));
}
void route(int target,int expected=0){
    const auto before=save();
    const int t=game(WORLD_TICKS),due=next(DURATION,target);
    const int food=next(FOOD_USED,target),pay=next(PAYROLL,target);
    const int stock=game(PROVISIONS),money=game(CREDITS),rate=game(DAILY_PAY);
    assert(!expected || due==expected);
    assert(due>0 && food>=0 && pay==rate*((t+due+day/2)/day-(t+day/2)/day));
    assert(next(WORLD_DAY,target)==1+(t+due)/day);
    assert(next(WORLD_HOUR,target)==((t+due)%day)*24/day);
    assert(next(WORLD_MINUTE,target)==((t+due)%day)*1440/day%60);
    assert(save()==before);
    if(target>=100)send(TRANSFER,target-100);
    else send(SELECT,target);
    assert(next(DURATION)==due && next(FOOD_USED)==food && next(PAYROLL)==pay);
    resume();
    send(ADVANCE,47);
    assert(next(DURATION)==due-47);
    finish();
    assert(game(WORLD_TICKS)==t+due && next(DURATION)==0);
    assert(stock-game(PROVISIONS)==food && money-game(CREDITS)==pay);
    assert(!game(HUNGER)&&!game(UNPAID));
    if(target>=100)assert(game(SYSTEM_ID)==target-100);
    else assert(game(DOCKED)==target);
    send(ADVANCE,3600,0,0);
}
void beginnings(){
    const int wages[]={45,17,95},stock[]={47,73,87};
    for(int i=0;i<START_COUNT;++i){
        send(-2,42,i);
        assert(next(DAY_TICKS)==day && next(CLOCK_RATE)==12);
        assert(next(DURATION,-2)==-1 && next(DURATION,107)==-1);
        assert(game(DAILY_PAY)==wages[i]);
        route(0,3615);
        assert(game(PROVISIONS)==stock[i] && game(CREDITS)==game(INITIAL_FUNDS)-wages[i]);
        assert(readGame(FORECAST,-1,RATION_DAYS)>3);
        const double reserve=game(CREDITS)/wages[i]+(day+day/2-game(WORLD_TICKS))/double(day);
        assert(std::fabs(readGame(FORECAST,-1,PAY_DAYS)-reserve)<1e-8);
        std::printf("Origin %d, first port %d ticks, day %d %02d:%02d, %d credits, %d rations\n",
            i,game(WORLD_TICKS),game(WORLD_DAY),game(WORLD_HOUR),game(WORLD_MINUTE),game(CREDITS),game(PROVISIONS));
        send(DESCEND);
        assert(game(WORLD_TICKS)==3615 && next(CAN_ASCEND));
        route(1,718);
        assert(!next(CAN_ASCEND));
        send(ASCEND,0,0,0);
        route(4,1028);
        route(0);
        const int time=game(WORLD_TICKS);
        send(ASCEND);
        assert(game(WORLD_TICKS)==time && game(DOCKED)==0);
        route(2,6208);
    }
}
void maintenance(){
    send(-2,42);
    send(CRAFT,CRAFT_CELL,-1);
    send(STUDY,0,STUDY_METHOD);
    send(SELECT);
    send(ADVANCE,90);
    send(PAUSE_FLIGHT,1);
    send(ADVANCE,3500,0,0);
    send(PAUSE_FLIGHT);
    send(DIALOGUE,1);
    send(ADVANCE,3500,0,0);
    send(DIALOGUE);
    assert(readGame(WORKSHOP,0,CRAFT_PROGRESS)==90 && readGame(STUDIES,0,STUDY_WORK_0)==90);
    send(ADVANCE,90);
    assert(readGame(WORKSHOP,-1,CRAFT_COUNT)==0 && readGame(STUDIES,0,STUDY_KNOWN)==1);
    send(ADVANCE,2969);
    assert(game(PAYROLL)==0 && game(WORLD_HOUR)==11 && next(PAYROLL)==45);
    send(ADVANCE,1);
    assert(game(PAYROLL)==45 && game(WORLD_HOUR)==12 && next(PAYROLL)==0);
    finish();
    send(PORT,1);
    send(ADVANCE,3500,0,0);
    const int contract=int(readGame(JOB,JOB_DELIVERY,JOB_ID));
    send(HIRE);
    send(PORT);
    const int started=game(WORLD_TICKS),food=game(PROVISIONS),cost=game(DAILY_PAY),cash=game(CREDITS);
    send(STUDY,0,STUDY_ASSEMBLY);
    send(CRAFT,CRAFT_CELL,-1);
    send(CAMP);
    send(ADVANCE,3600);
    send(ADVANCE,3600);
    assert(ship(PAUSED)&&!game(CAMP_TICKS)&&game(WORLD_TICKS)==started+day);
    assert(game(PROVISIONS)==food-8 && game(CREDITS)==cash-cost);
    assert(readGame(WORKSHOP,0,CRAFT_PROGRESS)==0 && readGame(STUDIES,0,STUDY_WORK_1)==0);
    send(PORT,1);
    assert(contract>0 && int(readGame(JOB,JOB_DELIVERY,JOB_ID))!=contract);
    assert(readGame(APPLICANT,0,CAN_BUY)==1);
    send(PORT);
    route(101,22020);
    assert(readGame(WORKSHOP,-1,CRAFT_COUNT)==0 && readGame(STUDIES,0,STUDY_KNOWN)==3);
    // The defender in the new starting kit takes both kinds of damage here.
    send(-2,4);
    send(SELECT);finish();send(DESCEND);send(PURSUE,1);
    resume();send(ADVANCE,3600);
    assert(group(FLEET_PENDING)>=0 && ship(PAUSED));
    const auto met=game(WORLD_TICKS);
    send(INTERCEPT);
    send(ADVANCE,10,0,0);
    send(-1);
    send(RETURN_CREW);
    assert(game(WORLD_TICKS)==met);
    const auto hp=[](){return int(readGame(PERSON,0,HP));};
    const auto suit=[](){return int(readGame(PERSON,0,BODY_ARMOR));};
    const int hurt=hp(),damaged=suit();
    assert(hurt+6<readGame(PERSON,0,MAX_HP) && damaged+18<personItem(0,SUIT,MAX_CONDITION));
    route(0);
    const int hours=game(WORLD_TICKS)*24/day-met*24/day;
    assert(hours>0 && hp()==hurt+hours && suit()==damaged+3*hours);
    send(CAMP);
    send(ADVANCE,263);
    assert(game(WORLD_TICKS)*24/day==met*24/day+hours+1);
    assert(hp()==hurt+hours+2 && suit()==damaged+3*hours+6);
}
}
int main(){
    logFile=std::fopen("build/clock17.trace","wb");
    assert(logFile);
    beginnings();
    maintenance();
    std::fclose(logFile);
    std::printf("Clock 17 C++: %d single-tick checkpoints, calendar, payroll, hiring, pause, care, camp, workshop, combat\n",events);
}

#include "api.h"
#include <cassert>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <vector>

// Optional long survey. Every sample is a fresh, unequipped-by-the-test
// crew. Count the requested patrol only when reached on a direct course.
namespace {
int game(int key){return int(readGame(GAME,0,key));}
int ship(int key){return int(readGame(SHIP,0,key));}
double fleet(int id,int key){return readGame(FLEET,id,key);}
int pending(){return int(fleet(-1,FLEET_PENDING));}
void checkpoint(){
    const auto* p=savePtr();
    std::vector<unsigned char> data(p,p+saveSize());
    assert(restoreCampaign(int(data.size()),GALAXY)==data[4]);
    assert(!std::memcmp(data.data(),savePtr(),data.size()));
}
void send(int command,int a=0,int b=0){assert(act(command,a,b,0));}
bool approach(bool ground,int t){
    if(ground){
        send(SELECT);send(ADVANCE,3600);
        if(ship(UNDERWAY))send(ADVANCE,3600);
        if(game(DOCKED)!=0)return false;
        send(DESCEND);send(PURSUE,t);
    }else{
        send(COURSE,std::lround(1000*fleet(t,FLEET_BEACON_X)),std::lround(1000*fleet(t,FLEET_BEACON_Z)));
    }
    for(int n=0;n<40&&pending()<0;++n){
        if(fleet(t,FLEET_VISIBLE)==1 && fleet(-1,FLEET_TRACK)!=t)send(PURSUE,t);
        if(ship(PAUSED))send(PAUSE_FLIGHT);
        send(ADVANCE,3600);
        if(pending()>=0&&pending()!=t&&ground)send(AVOID);
    }
    return pending()==t;
}
}
int main(int argc,char** argv){
    int hits[10]{},won[10]{},skills[ACTION_COUNT]{};
    const int maps=argc>1 ? std::atoi(argv[1]) : 48;
    for(int seed=1;seed<=maps;++seed)for(int id=5;id<=9;++id){
        assert(startCampaign(seed,START_SETTLERS));
        const bool ground=id<=6;
        const int t=ground?id+1:id;
        if(!approach(ground,t))continue;
        ++hits[id];
        std::printf("seed %d %s %d n%d ticks %d ",seed,ground?"ground":"beacon",t,
                    int(fleet(t,FLEET_SIZE)),game(WORLD_TICKS));
        checkpoint();send(INTERCEPT);checkpoint();
        assert(voyageAuto());
        checkpoint();
        int xp=0;
        for(int p=0;p<12;++p)xp+=int(readGame(PERSON,p,BATTLE_XP));
        for(int n=0;n<game(ATTEMPTS);++n)if(readGame(ACTION,n,ACTOR)>=12){
            const int type=int(readGame(ACTION,n,ACTION_TYPE));
            assert(type>=0 && type<ACTION_COUNT);
            ++skills[type];
        }
        if(game(OUTCOME)==VICTORY){++won[id];std::printf("win ");}else std::printf("loss ");
        std::printf("rounds %d XP %d ",game(ROUND),xp);
        send(RETURN_CREW);checkpoint();
        std::printf("crew %d\n",game(ROSTER_COUNT));
        std::fflush(stdout);
    }
    for(int i=5;i<=9;++i)std::printf("%s %d wins %d/%d\n",i<7?"ground":"beacon",i<7?i+1:i,won[i],hits[i]);
    for(int i=0;i<ACTION_COUNT;++i)std::printf("skill %d used %d\n",i,skills[i]);
}

#include "economy.h"
#include "jobs.h"
#include "studies.h"
#include "hull.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <set>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* trace;
int steps=0;
Bytes snapshot(){
    const auto* p=savePtr();
    return {p,p+saveSize()};
}
unsigned hash(const Bytes& data,int skip=0){
    unsigned h=2166136261u;
    for(int i=0;i<int(data.size())-skip;++i)h=(h^data[i])*16777619u;
    return h;
}
bool load(const Bytes& data){
    std::memcpy(savePtr(),data.data(),data.size());
    return restore(int(data.size()));
}
int game(int key){return int(readGame(GAME,0,key));}
int offer(int i,int key){return int(readGame(APPLICANT,i,key));}
int member(int i,int key){return int(readGame(PERSON,i,key));}
void step(int command,int a=0,int b=0,int expected=1){
    const auto before=snapshot();
    int ok=command==-2 ? startCampaign(a,b) : act(command,a,b,0);
    assert(ok==expected);
    const auto after=snapshot();
    if(!ok)assert(after==before);
    std::fprintf(trace,"%d %d %d %d %u\n",command,a,b,ok,hash(after));
    const bool docked=game(PORT_OPEN);
    start(7,DRILL);
    assert(load(after) && snapshot()==after);
    if(docked)assert(act(PORT,1,0,0));
    ++steps;
}
void rejected(int cmd,int i,int id=0){step(cmd,i,id,0);}
void corrupt(int position,int value){
    auto before=snapshot(),edited=before;
    constexpr int chart=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    constexpr int offset=1+chart+hull::wireWords+studies::School::words+workshop::Queue::words+
        jobs::Board::words+economy::Account::words+roster::storageCapacity+2;
    std::memcpy(edited.data()+edited.size()-4*(offset-position),&value,4);
    unsigned h=hash(edited,4);
    std::memcpy(edited.data()+edited.size()-4,&h,4);
    assert(!load(edited) && snapshot()==before);
    assert(act(PORT,1,0,0)==0);
}
void open(int origin=START_FOUNDERS){
    step(-2,42,origin);
    step(SELECT);step(ADVANCE,250);step(PORT,1);
}
void offers(){
    open();
    const int first=offer(0,PROFILE_ID),rate=offer(0,WAGE);
    assert(first==3 && rate==8 && offer(0,BUY_PRICE)==120 && offer(0,TRYOUT_PRICE)==37);
    assert(offer(0,TRAIT_MASK)==-1 && offer(0,STARS)==-1 && offer(0,XP)==-1);
    assert(applicantItem(-1,MODULE,KIND)==-1 && applicantItem(0,SLOT_COUNT,KIND)==-1);
    rejected(TRYOUT,-1);rejected(TRYOUT,7);rejected(TRYOUT,0,first+1);rejected(HIRE,0,first+1);
    step(TRYOUT,0,first);
    assert(snapshot()[4]==35 && game(CREDITS)==2363 && game(HIRING)==37 && game(TRYOUT_SPENT)==37);
    assert(offer(0,TRIED) && !offer(0,CAN_TRY) && offer(0,STOCK));
    const int traits=offer(0,TRAIT_MASK);
    assert(traits==((1<<RESISTANT)|(1<<FRAGILE)) && offer(0,STARS)==-1 && offer(0,XP)==-1);
    rejected(TRYOUT,0);step(PORT);rejected(TRYOUT,1);step(PORT,1);
    assert(offer(0,TRAIT_MASK)==traits && offer(1,TRAIT_MASK)==-1);
    step(TRYOUT,3);assert(offer(3,TRAIT_MASK)==0);
    // Sign a different offer first. The quote, person and entire outfit remain fixed.
    step(HIRE,4);assert(member(3,PROFILE_ID)==7 && personItem(3,MODULE,KIND)==COIL);
    assert(offer(0,PROFILE_ID)==first && offer(0,WAGE)==rate);
    const int prior=game(DAILY_PAY),food=offer(0,AFTER_FOOD);
    step(HIRE,0,first);
    assert(member(4,PERSON_ID)==4 && member(4,PROFILE_ID)==first && member(4,WAGE)==rate);
    assert(offer(0,HIRED_SLOT)==4 && member(4,TRAIT_MASK)==traits);
    assert(game(DAILY_PAY)==prior+rate && game(FOOD_RATE)==food && game(CREDITS)==2097);
    assert(game(HIRING)==303 && game(TRYOUT_SPENT)==73);
    assert(attributeInfo(4,HEALTH,TRAIT_BONUS)==-10);
    assert(member(4,HP)==attributeInfo(4,HEALTH,BASE_VALUE)-10);
    for(int s=0;s<SLOT_COUNT;++s)for(int k:{KIND,CONDITION,MAX_CONDITION,BURDEN})
        assert(applicantItem(0,s,k)==personItem(4,s,k));
    rejected(TRYOUT,0);rejected(HIRE,0);rejected(TRYOUT,4);
    corrupt(1,0);corrupt(2,777);corrupt(5,-1);corrupt(6,7);corrupt(7,3);
    step(PORT);step(REORDER,4,0);step(DESCEND);step(PORT,1);
    assert(snapshot()[4]==37 && offer(0,HIRED_SLOT)==0 && offer(3,TRIED));
    step(PORT);step(SELECT,1);step(PAUSE_FLIGHT);step(ADVANCE,3600);step(PORT,1);
    assert(offer(0,PROFILE_ID)!=first && !offer(3,TRIED));
    rejected(TRYOUT,0,first);rejected(HIRE,0,first);
    assert(offer(1,RANK)==2 && offer(1,LEVEL_COST)==500);
    step(TRYOUT,1);step(HIRE,1);
    assert(member(5,RANK)==2 && member(5,XP)==200 && member(5,UNSPENT_RANKS)==1 && member(5,PERK_POINTS)==1);
    step(PORT);step(SELECT,0);step(PAUSE_FLIGHT);step(ADVANCE,3600);step(PORT,1);
    assert(offer(0,HIRED_SLOT)==0 && offer(3,TRIED));
    const int cash=game(CREDITS),pay=game(DAILY_PAY),spent=game(TRYOUT_SPENT);
    step(PORT);step(CAMP);step(ADVANCE,3600);step(ADVANCE,2700);step(PORT,1);
    assert(game(CREDITS)==cash-pay && game(TRYOUT_SPENT)==spent);
    assert(offer(0,STOCK) && offer(0,PROFILE_ID)!=first && !offer(0,TRIED) && offer(0,TRAIT_MASK)==-1);
    rejected(TRYOUT,0,first);rejected(HIRE,0,first);
    for(int origin:{START_COURIERS,START_SETTLERS}){
        open(origin);
        const int n=game(ROSTER_COUNT);
        step(TRYOUT,2);step(HIRE,2);
        assert(game(CAMPAIGN_ORIGIN)==origin && offer(2,HIRED_SLOT)==n);
        if(n==12)assert(game(ROSTER_COUNT)==13 && game(CREW_COUNT)==12);
    }
}
void variations(){
    using namespace economy;
    static_assert(tryoutFee(50)==25 && tryoutFee(60)==31 && tryoutFee(120)==37);
    const int expected[]={10,10,10,5,0,0,5,10,-5,-10,-10,-10,-5};
    const int attr[]={WILL,SPEED,STAMINA,CLOSE_DEFENSE,-1,-1,CLOSE_SKILL,HEALTH,CLOSE_SKILL,HEALTH,WILL,SPEED,WILL};
    for(int i=0;i<TRAIT_COUNT;++i){
        assert(traitInfo(i,KIND)==attr[i] && traitInfo(i,TRAIT_BONUS)==expected[i]);
        if(attr[i]>=0)assert(roster::traitBonus(1<<i,attr[i])==expected[i]);
    }
    int seen=0,ranks=0,counts=0;
    std::set<int> profiles;
    for(int p=0;p<townCount+ground::extraTowns;++p)for(unsigned d:{0u,1u,generations-1}){
        const Port port{p,42,d,50};
        for(int i=0;i<applicants;++i){
            auto a=port.candidate(i,3);
            assert(profiles.insert(a.profile).second);
            const int traits=a.traits(),n=__builtin_popcount(traits);
            assert(n<=2 && character::compatible(traits));
            assert(a.rankFee()==(a.level==1?0:a.level==2?500:1414));
            seen|=traits;ranks|=1<<a.level;counts|=1<<n;
        }
    }
    assert(seen==(1<<TRAIT_COUNT)-1 && ranks==14 && counts==7);
    Account bank{};
    Port start{0,42,0,50};
    Company crew{};
    crew.reset(FOUNDERS,[](int){return 1;},false);
    bank.credits=36;
    assert(!bank.tryout(start,0,0) && !bank.hire(start,0,crew) && bank.credits==36);
    bank.credits=37;
    assert(bank.tryout(start,0,0) && !bank.credits && !bank.hire(start,0,crew));
    bank.credits=120;
    assert(bank.hire(start,0,crew) && !bank.credits && bank.hiring==157);
    std::printf("Hire: %zu distinct profiles, all %d traits, 3 levels, 0-2 traits per candidate\n",profiles.size(),TRAIT_COUNT);
}
}
int main(){
    trace=std::fopen("build/hire.txt","w");assert(trace);
    variations();offers();
    std::fclose(trace);
    std::printf("Hire: %d native checkpoints, 5 forged extensions refused\n",steps);
}

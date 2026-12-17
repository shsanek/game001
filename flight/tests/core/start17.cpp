#include "hull.h"
#include "jobs.h"
#include "studies.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

// The three campaigns use real commands. Wasm replays the same trace.
// Catalogue and yard boundary checks run directly on new accounts below.
namespace {
using Bytes=std::vector<unsigned char>;
FILE* logFile;
int states=0;
int game(int key){return int(readGame(GAME,0,key));}
int applicant(int id,int key){return int(readGame(APPLICANT,id,key));}
int market(int id,int key){return int(readGame(MARKET,SUPPLY_COUNT+id,key));}
Bytes save(){const auto p=savePtr();return {p,p+saveSize()};}
unsigned checksum(const Bytes& data){
    unsigned hash=2166136261u;
    for(auto byte:data)hash=(hash^byte)*16777619u;
    return hash;
}
void step(int command,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=command==-1 ? startCampaign(a,b) : act(command,a,b,c);
    const auto after=save();
    assert(ok==expected && (ok || before==after));
    std::fprintf(logFile,"%d %d %d %d %d %u\n",command,a,b,c,ok,checksum(after));
    const bool port=game(PORT_OPEN);
    start(17,DRILL);
    std::memcpy(savePtr(),after.data(),after.size());
    assert(restoreCampaign(int(after.size()),GALAXY)==after[4] && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++states;
}
void refuse(int command,int a,int b=0,int c=0){step(command,a,b,c,0);}
void checkFlag(bool hiring){
    // v31 starts and v35 hires put the origin in different locations.
    // Even a re-signed snapshot cannot reinterpret this ledger as legacy.
    const auto original=save();
    assert(original[4]==(hiring ? 35 : 31));
    constexpr int chart=4+32+6*(intercept::Fleet::words+chart::Survey::words+2);
    constexpr int hire=hull::wireWords+studies::School::words+workshop::Queue::words+
        jobs::Board::words+economy::Account::words+roster::storageCapacity+1;
    auto forged=original;
    const auto offset=forged.size()-4*(chart+2+(hiring?hire:0));
    unsigned header=0;
    std::memcpy(&header,forged.data()+offset,4);
    assert(header==(economy::Account::modernFlag|economy::Account::pressureFlag|unsigned(game(CAMPAIGN_ORIGIN))));
    forged[offset+3]^=128;
    forged.resize(forged.size()-4);
    const auto hash=checksum(forged);
    forged.resize(original.size());
    std::memcpy(forged.data()+forged.size()-4,&hash,4);
    std::memcpy(savePtr(),forged.data(),forged.size());
    assert(!restoreCampaign(int(forged.size()),GALAXY) && original==save());
}
void departures(){
    const int budgets[]={800,700,900},wages[]={45,17,95},crew[]={3,2,12};
    for(int id=0;id<START_COUNT;++id){
        step(-1,42,id);
        checkFlag(false);
        assert(game(CREDITS)==budgets[id] && game(INITIAL_FUNDS)==budgets[id]);
        assert(game(ROSTER_COUNT)==crew[id] && game(DAILY_PAY)==wages[id]);
        for(int i=0;i<crew[id];++i){
            assert(personItem(i,HELMET,CONDITION)<=70 && personItem(i,SUIT,CONDITION)<=60);
            assert(personItem(i,MODULE,KIND)>=MOD_TICK);
        }
        step(SELECT);step(ADVANCE,3600);step(ADVANCE,15);step(PORT,1);
        assert(game(CREDITS)==budgets[id]-wages[id]);
        assert(readGame(HULL,QUARTERS,MODULE_BLOCK)==MODULE_FUNDS);
        refuse(INSTALL,QUARTERS);
        if(id!=START_SETTLERS){
            assert(readGame(YARD,ARGOS,YARD_BLOCK)==YARD_FUNDS);
            refuse(BUY_HULL,ARGOS);
        }
        for(int k=0;k<EMPTY_GEAR;++k){
            const auto v=market(k,BASE_PRICE);
            assert(v==readGame(CATALOG,k,BASE_PRICE) && market(k,BUY_PRICE)>=v);
        }
        const int before=game(CREDITS);
        int total=0;
        for(int i=0;i<game(APPLICANTS);++i){
            const int price=applicant(i,BUY_PRICE);
            int items=0;
            for(int s=0;s<SLOT_COUNT;++s){
                const int kind=applicantItem(i,s,KIND);
                if(kind!=EMPTY_GEAR)items+=int(readGame(CATALOG,kind,BASE_PRICE));
            }
            assert(applicant(i,OUTFIT_COST)==items*5/4);
            assert(applicant(i,PROFESSION_COST)+applicant(i,LEVEL_COST)+items*5/4==price);
            total+=price;
        }
        assert(total==2216 && total>before);
        const int person=applicant(0,PROFILE_ID);
        step(TRYOUT,0,person);refuse(TRYOUT,0,person);refuse(HIRE,0,person+1);
        step(HIRE,0,person);refuse(HIRE,0,person);
        checkFlag(true);
        assert(game(CREDITS)==before-58-337);
        for(int s=0;s<SLOT_COUNT;++s)for(int key:{KIND,CONDITION,MAX_CONDITION,BURDEN})
            assert(applicantItem(0,s,key)==personItem(crew[id],s,key));
        step(HIRE,4);refuse(HIRE,2);
        assert(game(CREDITS)==before-647 && game(HIRING)==647);
        const int serial=personItem(crew[id],HELMET,SERIAL);
        step(STOW_ITEM,crew[id],HELMET,serial);
        assert(readGame(CARGO,0,SELL_PRICE)<readGame(CARGO,0,BASE_PRICE));
        step(FIT_CARGO,crew[id],HELMET,serial);
        step(PORT);step(DESCEND);
    }
}
void prices(){
    int versions=0,purchases=0;
    int minimum[3]={100000,100000,100000},maximum[3]{};
    bool roles[3][5]{};
    // Even the best buyer in the largest hub pays less than the cheapest
    // worn stock. Include all relationships at both price extrema.
    const int best=economy::marketRate(2,8,100,false);
    for(unsigned seed=1;seed<=256;++seed)for(int town=0;town<12;++town){
        const economy::Port port{town,seed,seed%9,100,true};
        for(int i=0;i<economy::applicants;++i){
            const auto candidate=port.candidate(i,3);
            int price=candidate.price(),bracket=candidate.level-1;
            assert(i || (price<500 && !bracket));
            roles[bracket][candidate.background()-INTERN]=true;
            minimum[bracket]=economy::minimum(minimum[bracket],price);
            if(price>maximum[bracket])maximum[bracket]=price;
            int proceeds=0;
            for(auto item:candidate.outfit().items)if(gear::known(item.kind)){
                const auto spec=gear::spec(item.kind);
                const int resale=spec.value*best*15/400000;
                proceeds+=resale ? resale : 1;
            }
            assert(price>proceeds && !candidate.canIssue(debrief::Cargo::expandedLimit));
            roster::Company team{};
            team.capacity=roster::ordinaryCapacity;
            int next=0;
            assert(candidate.enlist(team,next));
            const auto& hire=team.at(0);
            assert(hire.level==candidate.level && hire.valid(false,true,true));
            assert(debrief::Cargo{}.validTraded(team,next));
            assert(hire.head==hire.kit.maximum(HELMET) && hire.body==hire.kit.maximum(SUIT));
            const auto grant=candidate.outfit();
            for(int s=0;s<SLOT_COUNT;++s)assert(hire.kit.items[s].kind==grant.items[s].kind);
            ++versions;
        }
        for(int kind=0;kind<ITEM_KIND_COUNT;++kind)if(port.carries(SUPPLY_COUNT+kind)){
            const auto item=gear::spec(kind);
            const int resale=item.value*best*15/400000;
            assert(port.price(SUPPLY_COUNT+kind)>(resale ? resale : 1));
            ++purchases;
        }
    }
    for(int i=0;i<3;++i){
        for(bool seen:roles[i])assert(seen);
        if(i)assert(minimum[i]>maximum[i-1]);
        std::printf("Level %d offers %d..%d\n",i+1,minimum[i],maximum[i]);
    }
    std::printf("%d kits and %d shop prices checked against best resale\n",versions,purchases);
}
void ship(){
    // Unit test an earned balance exactly at the 28-berth threshold.
    economy::Account bank;
    assert(bank.modern && bank.credits==800);
    roster::Company crew{};
    crew.count=3;crew.capacity=roster::ordinaryCapacity;
    hull::Vessel hull;
    assert(hull.valid(crew,bank));
    assert(!hull.buy(ARGOS,0,crew,bank,true,false));
    assert(bank.reward(2899));
    assert(hull.buy(ARGOS,0,crew,bank,true,false) && bank.credits==1399);
    assert(!hull.install(QUARTERS,crew,bank,true,false));
    assert(bank.reward(1) && hull.install(QUARTERS,crew,bank,true,false));
    assert(crew.capacity==28 && bank.credits==0 && hull.valid(crew,bank));
    assert(!hull.install(QUARTERS,crew,bank,true,false));
    assert(!hull.buy(SWIFT,0,crew,bank,true,false));
    assert(hull.buy(SWIFT,1,crew,bank,true,false) && !bank.credits);
    assert(!hull.buy(ARGOS,2,crew,bank,true,false) && hull.valid(crew,bank));
}
}
int main(){
    prices();ship();
    logFile=std::fopen("build/start17.trace","w");assert(logFile);
    departures();
    std::fclose(logFile);
    std::printf("Start17: %d C++ checkpoints, refusals, ledger, hiring and progression\n",states);
}

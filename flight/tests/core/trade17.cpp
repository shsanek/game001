#include "economy.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
using Bytes=std::vector<unsigned char>;
FILE* logFile;
int states=0;
int game(int key){return int(readGame(GAME,0,key));}
int market(int id,int key){return int(readGame(MARKET,id,key));}
int cargo(int id,int key){return int(readGame(CARGO,id,key));}
int quote(int id,int key,int kind=-1){return int(readGame(TRADE,id+16*(kind+1),key));}
int pending(){return int(readGame(FLEET,-1,FLEET_PENDING));}
int forecast(int id,int key){return int(readGame(FORECAST,id,key));}
Bytes save(){auto bytes=savePtr();return {bytes,bytes+saveSize()};}
unsigned checksum(const Bytes& data,int trim=0){
    unsigned hash=2166136261u;
    for(int i=0;i<int(data.size())-trim;++i)hash=(hash^data[i])*16777619u;
    return hash;
}
void corrupt(const Bytes& good,int offset,unsigned value){
    auto bad=good;
    std::memcpy(&bad[offset],&value,4);
    value=checksum(bad,4);
    std::memcpy(bad.data()+bad.size()-4,&value,4);
    std::memcpy(savePtr(),bad.data(),bad.size());
    assert(!restoreCampaign(int(bad.size()),GALAXY) && good==save());
}
void step(int cmd,int a=0,int b=0,int c=0,int expected=1){
    const auto before=save();
    const int ok=cmd==-2 ? startCampaign(a,b) : cmd==-1 ? voyageAuto() : act(cmd,a,b,c);
    if(ok!=expected)std::fprintf(stderr,"trade17 command %d: %d %d %d %d, tick %d\n",states,cmd,a,b,c,game(WORLD_TICKS));
    assert(ok==expected);
    const auto after=save();
    if(!ok)assert(before==after);
    std::fprintf(logFile,"%d %d %d %d %d %u\n",cmd,a,b,c,ok,checksum(after));
    const bool port=game(PORT_OPEN);
    start(17,DRILL);
    std::memcpy(savePtr(),after.data(),after.size());
    const int version=restoreCampaign(int(after.size()),GALAXY);
    if(version!=after[4] || save()!=after)std::fprintf(stderr,"restore %d at step %d: %d %d %d %d, v%d\n",version,states,cmd,a,b,c,int(after[4]));
    assert(version==after[4] && save()==after);
    if(port)assert(act(PORT,1,0,0));
    ++states;
}
void refuse(int cmd,int a=0,int b=0,int c=0){step(cmd,a,b,c,0);}
void travel(){
    for(int i=0;i<80 && (readGame(SHIP,0,UNDERWAY)||game(CAMP_TICKS));++i){
        if(pending()>=0){assert(game(GROUND_PLANET)>=0);step(AVOID);}
        if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,3600);
    }
    assert(!readGame(SHIP,0,UNDERWAY) && !game(CAMP_TICKS));
}
void arrive(int id){
    if(game(PORT_OPEN))step(PORT);
    step(SELECT,id);travel();
    assert(game(DOCKED)==id);
    step(PORT,1);
}
int buy(int kind){
    int i=game(CARGO_COUNT),offer=commerce::firstOffer+kind;
    int count=market(offer,STOCK),price=market(offer,BUY_PRICE);
    int balance=game(CREDITS),outlay=game(OUTLAY);
    assert(market(offer,CAN_BUY)==1 && price>0 && count>0);
    assert(quote(game(DOCKED),BUY_PRICE,kind)==price);
    step(BUY_CARGO,offer,price,count);
    assert(game(CREDITS)==balance-price && game(OUTLAY)==outlay+price && game(CARGO_COUNT)==i+1);
    assert(market(offer,STOCK)==count-1 && cargo(i,TRADE_KIND)==kind && cargo(i,PAID_PRICE)==price);
    assert(cargo(i,KIND)<0 && cargo(i,IN_WORKSHOP)==0 && cargo(i,IN_REPAIR)==0);
    return cargo(i,SERIAL);
}
void sell(int i){
    const int amount=cargo(i,SELL_PRICE),id=cargo(i,SERIAL);
    const int balance=game(CREDITS),sales=game(SALES),count=game(CARGO_COUNT),debt=game(UNPAID);
    assert(amount>0 && cargo(i,CAN_SELL));
    step(SELL_CARGO,i,id);
    assert(game(CREDITS)-game(UNPAID)==balance-debt+amount && game(SALES)==sales+amount && game(CARGO_COUNT)==count-1);
    refuse(SELL_CARGO,i,id);
}
void integrity(){
    step(-2,42,START_FOUNDERS);
    assert(quote(9,PRODUCES)==-1 && quote(-1,NEEDS)==-1);
    refuse(BUY_CARGO,64,304,3);
    arrive(0);
    assert(quote(0,PRODUCES)==PHYTOGEL && quote(257,NEEDS)==PHYTOGEL);
    assert(market(64,BUY_PRICE)==304 && market(64,STOCK)==3 && game(TRADE_SLOTS)==8);
    assert(market(64,BASE_PRICE)==260 && market(64,SELL_PRICE)==45);
    assert(market(SUPPLY_COUNT+MOD_TICK,BUY_PRICE)==107);
    refuse(BUY_CARGO,64,303,3);
    refuse(BUY_CARGO,64,304,4);
    refuse(BUY_CARGO,72,304,3);
    step(BUY_CARGO,SUPPLY_COUNT+ARC);
    const int gear=cargo(0,SERIAL);
    int serial=buy(PHYTOGEL);
    const auto data=save();
    const int at=int(data.size())-4*(commerce::Book::words+1);
    assert(data[4]==40 && cargo(1,SOURCE_PORT)==readGame(TILE,0,UID));
    corrupt(data,at-4,40); // nested wrapper
    corrupt(data,at,0); // bought none
    corrupt(data,at+4,2); // phantom cargo
    corrupt(data,at+8,302);
    corrupt(data,at+12,1);
    corrupt(data,at+16,4); // impossible local production
    corrupt(data,at+20,0xffffffffu);
    for(int i=0;i<at;i+=4){
        int value;
        std::memcpy(&value,data.data()+i,4);
        if(value==serial){corrupt(data,i+4,1);corrupt(data,i+4,0x7fffffffu);corrupt(data,i,serial+16);break;}
    }
    refuse(BUY_CARGO,64,304,3);
    refuse(SELL_CARGO,0,serial);
    refuse(REPAIR_CARGO,serial);
    refuse(FIT_CARGO,0,MODULE,serial);
    assert(fitInfo(CARGO,1,0,MODULE,LOAD_AFTER)<0 && fitInfo(MARKET,64,0,MODULE,LOAD_AFTER)<0);
    step(SELL_CARGO,0,gear);
    assert(cargo(0,SERIAL)==serial && cargo(0,PAID_PRICE)==304);
    assert(cargo(0,SELL_PRICE)==45);
    sell(0);
    assert(market(64,STOCK)==2 && !market(64,CAN_BUY));
    refuse(BUY_CARGO,64,304,2);

    // Pay for the third lot and the import with proceeds from a real
    // delivery. The opening balance buys two local lots, never all three.
    step(-2,42,START_FOUNDERS);
    arrive(0);buy(PHYTOGEL);buy(PHYTOGEL);
    assert(market(64,STOCK)==1 && !market(64,CAN_BUY));
    step(PORT);step(DESCEND);arrive(1);
    const int before=cargo(0,SELL_PRICE);
    sell(0);
    assert(cargo(0,SELL_PRICE)<before && cargo(0,DEMAND)==2);
    sell(0);
    arrive(0);
    step(PORT);step(ASCEND);step(PORT,1);
    buy(PHYTOGEL);
    assert(!market(64,CAN_BUY) && !market(64,STOCK));
    refuse(BUY_CARGO,64,304,0);
    const int imported=quote(0,IMPORTS);
    buy(imported);
    assert(cargo(1,SELL_PRICE)<cargo(1,PAID_PRICE));
    step(PORT);
    refuse(SELL_CARGO,0,cargo(0,SERIAL));
    step(CRAFT,CRAFT_CELL,-1);
    step(DESCEND);
    step(PORT,1);
    assert(quote(0,PRODUCES)==PHYTOGEL && !market(64,STOCK));
    arrive(1);
    assert(game(CARGO_COUNT)==3 && cargo(2,KIND)==POWER_CELL);
    sell(1);
    assert(quote(1,DEMAND,imported)==0);
    assert(cargo(0,DEMAND)==1);
    sell(0);
    assert(game(TRADE_LOAD)==0 && game(CARGO_COUNT)==1);
    arrive(0);
    for(int n=game(WORLD_DAY);n<=3;n++){
        step(PORT);step(CAMP);travel();step(PORT,1);
        assert(game(WORLD_DAY)==1+n && (market(64,STOCK)>0)==(n==3));
        assert(market(64,STOCK_REFRESH)==3-n%3);
    }
    buy(PHYTOGEL);
    step(PORT);step(ASCEND);step(TRANSFER,1);
    if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
    step(ADVANCE,123);
    assert(game(TRANSIT_TICKS)==123 && game(TRADE_LOAD)==1);
}
void orders(){
    step(-2,42,START_SETTLERS);
    arrive(0);buy(PHYTOGEL);
    step(PORT);step(DESCEND);step(PURSUE);
    for(int i=0;i<32 && pending()<0;++i){
        if(readGame(SHIP,0,PAUSED))step(PAUSE_FLIGHT);
        step(ADVANCE,100);
    }
    assert(pending()>=0);
    step(INTERCEPT);
    while(game(AUTOMATIC))step(AUTO_STEP,game(ACTIVE));
    step(PLAN_ORDER,game(ACTIVE),MOVE);
    assert(game(PLANNED_COMMAND)==MOVE && save()[4]==40);
    step(PLAN_ORDER,game(ACTIVE),-1);
    step(-1);step(RETURN_CREW);
    assert(game(TRADE_LOAD)==1 && cargo(0,PAID_PRICE)==304);
}
void route(int origin,int mode){
    step(-2,42,origin);arrive(0);
    const int cash=game(CREDITS),rations=game(FOOD_USED),pay=game(PAYROLL);
    const int rate=market(FOOD_PACK,BUY_PRICE);
    const bool ground=mode==2,delivery=mode==1;
    const int id=int(readGame(JOB,JOB_DELIVERY,JOB_ID));
    const int award=delivery ? int(readGame(JOB,JOB_DELIVERY,JOB_TOTAL)) : 0;
    if(delivery){
        assert(readGame(JOB,JOB_DELIVERY,JOB_GOAL)==readGame(TILE,2,UID));
        step(JOB_ORDER,JOB_ACCEPT,id);
    }
    buy(PHYTOGEL);buy(PHYTOGEL);
    if(ground){step(PORT);step(DESCEND);}
    const int target=ground ? 1 : 2;
    const int risk=forecast(target,ROUTE_RISK),food=forecast(target,FOOD_USED),wage=forecast(target,PAYROLL);
    const int eta=forecast(target,DURATION),date=game(WORLD_TICKS);
    assert(risk>=1 && risk<=3 && quote(target,NEEDS)==PHYTOGEL);
    arrive(target);
    assert(game(WORLD_TICKS)==date+eta && game(PAYROLL)-pay==wage && game(FOOD_USED)-rations==food);
    if(delivery)step(JOB_ORDER,JOB_CLAIM,id);
    const int bid=cargo(0,SELL_PRICE);
    assert(bid==(ground ? 331 : 346));
    sell(0);
    const int second=cargo(0,SELL_PRICE);
    assert(second==(ground ? 311 : 327));
    sell(0);
    const int gross=bid+second-608;
    assert(game(TRADE_OUTLAY)==608 && game(TRADE_SALES)==bid+second);
    assert(game(CREDITS)-cash==gross-wage+award);
    std::printf("42 origin %d route %d ticks %d risk %d sale %d+%d gross %+d delivery %d wage %d food %d net %+.2f\n",
                origin,mode,eta,risk,bid,second,gross,award,wage,food,game(CREDITS)-cash-rate*food/25.);
}
void limits(){
    economy::Account bank;
    commerce::Cargo cargo{};
    chart::Chart map{};
    const economy::Port port{0,42,0,50};
    auto& book=bank.goodsBook;
    const commerce::Market p(map,port,book.flow[0]);
    assert(p.makes==PHYTOGEL);
    const int price=p.ask(p.makes);
    bank.credits=price-1;
    assert(!book.allowed(p,p.makes,bank,cargo));
    bank.credits=10000;
    cargo.count=workshop::departureLimit;
    assert(!book.allowed(p,p.makes,bank,cargo));
    cargo.count=0;
    for(int i=0;i<commerce::capacity;i++){
        if(!p.stock(p.makes))book.dawn(3);
        assert(book.buy(p,p.makes,price,p.stock(p.makes),bank,cargo));
    }
    book.dawn(3);
    assert(cargo.count==8 && book.load==8 && !book.allowed(p,p.makes,bank,cargo));
    assert(!book.buy(p,p.makes,price,p.stock(p.makes),bank,cargo));
    const int receipt=cargo.read(0,PAID_PRICE);
    bank.credits=0;bank.unpaid=1000;
    const int amount=p.bid(p.makes);
    assert(book.sell(p,0,cargo.read(0,SERIAL),bank,cargo) && bank.credits==0 && bank.unpaid==1000-amount);
    assert(book.sell(p,0,cargo.read(0,SERIAL),bank,cargo) && !p.demand(p.makes));
    assert(!book.sell(p,0,cargo.read(0,SERIAL),bank,cargo) && cargo.read(0,PAID_PRICE)==receipt);
    book.dawn(4);
    assert(p.demand(p.makes)==2 && p.stock(p.makes)==p.batch());
}
void sweep(){
    unsigned count=0;
    for(unsigned seed=1;seed<=12;seed++){
        geography::Star stars[geography::stars]{};
        geography::generate(stars,seed);
        for(int i=0;i<commerce::ports;i++){
            const auto& map=stars[ground::identity(i)>>16].map;
            for(unsigned date:{0u,1u,2u,3u,99u})for(int relation:{0,25,50,75,100}){
                const economy::Port port{i,seed,date,double(relation)};
                commerce::Flow flow{};
                const commerce::Market p(map,port,flow);
                assert(p.makes!=p.needs && p.imported()!=p.makes);
                for(int kind:{p.makes,p.imported()}){
                    assert(p.ask(kind)>p.bid(kind) && p.ask(kind)<2048 && p.bid(kind)>=11);
                    assert(p.stock(kind)>0 && p.stock(kind)<=4);
                    ++count;
                }
            }
        }
    }
    std::printf("No immediate gain for %u offers\n",count);
}
}
int main(){
    limits();sweep();
    logFile=std::fopen("build/trade17.trace","w");assert(logFile);
    integrity();orders();
    for(int i=0;i<START_COUNT;i++)for(int j=0;j<3;j++)route(i,j);
    std::fclose(logFile);
    std::printf("Trade17 C++ saved and loaded %d states\n",states);
}

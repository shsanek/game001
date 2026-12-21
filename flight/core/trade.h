#pragma once
#include "recruits.h"
#include "war28.h"

// The same local rates apply to equipment, supplies and commercial goods.
// One unit is 1/40 of a percentage point. Round only the final quote.
namespace economy {
inline int marketRate(int size,int facilities,double relation,bool buy){
    constexpr int rates[]={95,102,110};
    const int reputation=int((relation-50)*4)*(relation<50 ? 6 : 3);
    return (rates[size]+facilities*3)*40+(buy ? -reputation : reputation);
}
}

namespace commerce {
using Cargo=debrief::Cargo;
constexpr int ports=ground::ports+ground::extraTowns;
constexpr int firstOffer=64, capacity=8, period=3;
// Schedules are zero-based, like Port::generation. Orbital freight can
// replenish an entire district ahead of its three-week supply ship.
constexpr int resupply=21, premiumLots=4;
static_assert(SUPPLY_COUNT+ITEM_KIND_COUNT<=firstOffer);
constexpr int base[COMMODITY_COUNT]={260,140,100,220,300,340,460,520};
constexpr bool known(int kind){return unsigned(kind)<COMMODITY_COUNT;}
constexpr bool offer(int id){return id>=firstOffer && id<firstOffer+COMMODITY_COUNT;}
constexpr int source(Cargo::Entry lot){return lot.condition/(2048*COMMODITY_COUNT);}

// Capitals depend on the climate. Each satellite specializes in a different
// industry, with the most common local resources near the capital. The
// order of remote producers varies from one body to another.
inline int product(const chart::Chart& map,int body,int town){
    if(chart::station(body))return body==2 ? PHOTOFIBER : body==6 ? HELIOCLUSTER : THERMOCLOTH;
    constexpr int resources[][COMMODITY_COUNT]={
        {PHYTOGEL,LUMINRESIN,THERMOCLOTH,TITANATE,FOAMSTONE,CRYOSALT,PHOTOFIBER,HELIOCLUSTER},
        {TITANATE,FOAMSTONE,PHOTOFIBER,CRYOSALT,HELIOCLUSTER,THERMOCLOTH,LUMINRESIN,PHYTOGEL},
        {FOAMSTONE,TITANATE,HELIOCLUSTER,THERMOCLOTH,CRYOSALT,LUMINRESIN,PHOTOFIBER,PHYTOGEL},
        {CRYOSALT,THERMOCLOTH,PHOTOFIBER,PHYTOGEL,TITANATE,FOAMSTONE,HELIOCLUSTER,LUMINRESIN},
        {HELIOCLUSTER,CRYOSALT,FOAMSTONE,TITANATE,PHOTOFIBER,PHYTOGEL,LUMINRESIN,THERMOCLOTH},
        {LUMINRESIN,FOAMSTONE,PHOTOFIBER,HELIOCLUSTER,THERMOCLOTH,CRYOSALT,PHYTOGEL,TITANATE}
    };
    const auto& row=resources[ground::climate(map,body)];
    if(town<2)return row[town];
    const unsigned key=economy::mix(map.variant[body]);
    return row[town==8 ? 1+key%5 : 2+((town-2+key%6)%6)];
}
struct District {
    int makes,needs;
    District(const chart::Chart& map,int index) {
        const int uid=ground::identity(index),body=ground::parent(uid),town=ground::town(uid);
        makes=product(map,body,town);
        // Small surface markets process output from the preceding town.
        // Orbital industry forms local supply chains across the system.
        constexpr int suppliers[]={7,2,0,1,3,4,5,8,6};
        needs=town ? product(map,body,town-1) : product(map,suppliers[body],0);
        if(needs==makes)needs=(makes+1)%COMMODITY_COUNT;
    }
    // A second buyer. Preserve the ordinary supply chain and its daily
    // counters, including sales already made by an imported campaign.
    int relief(int state) const {
        constexpr int priority[][3]={
            {FOAMSTONE,TITANATE,PHOTOFIBER},   // rebuilding
            {THERMOCLOTH,FOAMSTONE,TITANATE},  // emergency shelter
            {PHYTOGEL,THERMOCLOTH,CRYOSALT}   // field hospitals
        };
        if(state>0 && state<=WAR_DEVASTATED)
            for(int kind:priority[state-1])if(kind!=makes && kind!=needs)return kind;
        return -1;
    }
};

// One packed counter per port. Purchases use 3+1 bits, deliveries use
// three per commodity. This is separate from the daily recruitment board.
struct Flow {
    unsigned used=0;
    int fulfilled() const {return int(used>>28);}
    void supply(){used&=0x0fffffffu;}
    int taken(bool local) const {return local ? used&7u : (used>>3)&1u;}
    int sold(int kind) const {return (used>>(4+3*kind))&7u;}
    void buy(bool local){used+=local ? 1u : 8u;}
    void sell(int kind){used+=1u<<(4+3*kind);}
};
struct Market:District {
    int index,size,facilities;
    unsigned day,cycle,daily;
    double relation;
    const Flow& flow;
    bool limited;
    int emergency;
    template<class P> Market(const chart::Chart& map,const P& p,const Flow& counters,bool pressure=false):
        District(map,p.index),index(p.index),size(p.size()),facilities(p.facilities()),
        day(p.generation),cycle(economy::mix(p.key()^((day/period+1)*0x9e3779b9u))),
        daily(p.stockKey(101)),relation(p.relation),flow(counters),limited(pressure),
        emergency(pressure ? relief(war28::port(map,ground::identity(index)).state) : -1){}
    bool wanted(int kind) const {return kind==needs || kind==emergency;}
    int imported() const {return (makes+1+int(cycle%7))%COMMODITY_COUNT;}
    int batch() const {return (makes>=PHOTOFIBER ? 1 : 2)+int((cycle>>8)%3);}
    int stock(int kind) const {
        if(kind==makes)return batch()-flow.taken(true);
        if(kind==imported())return 1-flow.taken(false);
        return -1;
    }
    int quota(int kind) const {
        return kind==emergency ? 3 : kind==needs ? 2+int(daily%3) : kind==makes ? 2 : 1;
    }
    int demand(int kind) const {return quota(kind)-flow.sold(kind);}
    int ask(int kind) const {
        if(stock(kind)<0)return -1;
        const int factor=kind==makes ? 100 : 150;
        return base[kind]*economy::marketRate(size,facilities,relation,true)*factor/400000;
    }
    int bid(int kind) const {
        if(!demand(kind))return -1;
        // Producers buy back at the ordinary salvage rate. A local need
        // attracts the full import bid, with a possible temporary shortage.
        // The next delivery has less value. Other markets are saturated.
        const int factor=kind==makes ? 15 : wanted(kind) ? 110 : 88;
        int premium=100;
        if(wanted(kind))premium+=int((daily>>6)%3)*5-flow.sold(kind)*6;
        int value=int(1LL*base[kind]*economy::marketRate(size,facilities,relation,false)*factor*premium/40000000);
        // Saturated buyers still take consignments. The wholesale bid is
        // below the cheapest possible source (89%), even at full goodwill.
        if(limited && flow.fulfilled()>=premiumLots && value>base[kind]*88/100)
            value=base[kind]*88/100;
        const int buy=ask(kind);
        return buy>0 && value>=buy ? buy-1 : value;
    }
    int resale(const Cargo& cargo,int i,int quarters=4) const {
        const int value=bid(cargo.read(i,TRADE_KIND)),paid=cargo.read(i,PAID_PRICE);
        // Selling back to the source can never profit, even after a
        // change of day, relations or import line.
        if(value<=0)return value;
        const int full=source(cargo.items[i])==index && value>=paid ? paid-1 : value;
        return full*quarters/4;
    }
    int read(int kind,int key) const {
        switch(key){
            case PRODUCES:return makes;
            case NEEDS:return needs;
            case RELIEF_PRODUCT:return emergency;
            case IMPORTS:return imported();
            case SETTLEMENT:return size+1;
            case FACILITIES:return facilities;
            case STOCK_REFRESH:return period-day%period;
            case FULL_BIDS:return limited ? premiumLots-flow.fulfilled() : -1;
        }
        if(!known(kind))return -1;
        switch(key){
            case TRADE_KIND:return kind;
            case STOCK:return stock(kind);
            case BUY_PRICE:return ask(kind);
            case BASE_PRICE:return base[kind];
            case SELL_PRICE:return bid(kind);
            case DEMAND:return demand(kind);
        }
        return -1;
    }
};

struct Book {
    Flow flow[ports]{};
    int issued=0,load=0,spent=0,earned=0;
    static constexpr int words=4+ports;
    template<class Visit> void fields(Visit v){
        v(issued);v(load);v(spent);v(earned);
        for(auto& f:flow)v(f.used);
    }
    void dawn(unsigned day){
        if(!issued)return;
        for(auto& f:flow)f.used&=(day%period ? 15u : 0u)|(day%resupply ? 0xf0000000u : 0u);
    }
    template<class Account>
    bool allowed(const Market& p,int kind,const Account& bank,const Cargo& cargo) const {
        return p.stock(kind)>0 && load<capacity && issued<Cargo::expandedLimit &&
            bank.credits>=p.ask(kind) && bank.canStow(cargo);
    }
    template<class Account>
    bool buy(const Market& p,int kind,int price,int remaining,Account& bank,Cargo& cargo){
        if(!known(kind) || price!=p.ask(kind) || remaining!=p.stock(kind) || !allowed(p,kind,bank,cargo))return false;
        flow[p.index].buy(kind==p.makes);
        cargo.items[cargo.count++]=Cargo::shipment(issued++,kind,p.index,price);
        ++load;spent+=price;
        bank.credits-=price;bank.outlay+=price;
        return true;
    }
    template<class Account>
    bool sell(const Market& p,int i,int serial,Account& bank,Cargo& cargo,int quarters=4){
        if(cargo.read(i,SERIAL)!=serial || !Cargo::crate(serial))return false;
        const int price=p.resale(cargo,i,quarters);
        if(!bank.deposit(price,bank.sales))return false;
        earned+=price;
        if(p.limited && price>cargo.read(i,PAID_PRICE) && p.flow.fulfilled()<premiumLots)
            flow[p.index].used+=1u<<28;
        flow[p.index].sell(cargo.read(i,TRADE_KIND));
        --load;
        bank.remove(i,cargo);
        return true;
    }
    bool valid(const Cargo& cargo,int outlay,int sales) const {
        if(issued<0 || issued>Cargo::expandedLimit || load<0 || load>capacity || load>issued ||
           spent<0 || spent>outlay || earned<0 || earned>sales)return false;
        int n=0,value=0;
        for(int i=0;i<cargo.count;++i)if(Cargo::crate(cargo.items[i].source)){
            int kind=cargo.read(i,TRADE_KIND),paid=cargo.read(i,PAID_PRICE);
            if(!known(kind) || unsigned(source(cargo.items[i]))>=ports ||
               paid<base[kind]*89/100 || paid>base[kind]*246/100)return false;
            ++n;value+=paid;
        }
        const int sold=issued-load;
        return n==load && spent>=value+sold*89 && spent<=value+1LL*sold*1279 &&
            earned>=sold*11 && earned<=1LL*sold*940;
    }
    template<class Clock>
    bool validReceipts(const Clock& clock,const Cargo& cargo,unsigned seed) const {
        // Called only after cargo and receipt field bounds have been checked.
        for(int i=0;i<cargo.count;++i)if(Cargo::crate(cargo.items[i].source)){
            const int index=source(cargo.items[i]),uid=ground::identity(index),system=uid>>16;
            if(!(clock.cluster.visited&(1u<<system)) ||
               (ground::satellite(uid) && !clock.ground.visited(uid)))return false;
            const auto port=clock.tradePort(index,seed,0);
            const int kind=cargo.read(i,TRADE_KIND),paid=cargo.read(i,PAID_PRICE);
            const int factor=port.makes==kind ? 100 : 150;
            const auto limit=[&](int standing){
                return base[kind]*economy::marketRate(port.size,port.facilities,standing,true)*factor/400000;
            };
            if(paid<limit(100) || paid>limit(0))return false;
        }
        return true;
    }
    template<class Clock>
    bool validMarkets(const Clock& clock,unsigned seed,unsigned day) const {
        int bought=0,sold=0,fulfilled=0;
        for(int i=0;i<ports;++i)if(flow[i].used){
            const int uid=ground::identity(i),system=uid>>16;
            if(!(clock.cluster.visited&(1u<<system)) ||
               (ground::satellite(uid) && !clock.ground.visited(uid)))return false;
            const auto port=clock.tradePort(i,seed,day);
            if(flow[i].fulfilled()>(port.limited ? premiumLots : 0) || port.stock(port.makes)<0)return false;
            fulfilled+=flow[i].fulfilled();
            bought+=flow[i].taken(true)+flow[i].taken(false);
            for(int k=0;k<COMMODITY_COUNT;++k){
                if(port.demand(k)<0)return false;
                sold+=flow[i].sold(k);
            }
        }
        return bought<=issued && sold<=1LL*issued-load && fulfilled<=issued-load;
    }
};
}

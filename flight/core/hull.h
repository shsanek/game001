#pragma once
#include "economy.h"
#include "hull_api.h"
#include "armory31.h"
#include "breaches31.h"

namespace hull {
// Prototype data only. Fixed prices are independent of the cargo market,
// wages, battle scaling and deployment cap. Every hull carries the same
// hold and beds. Cabins and medical modules transfer, combat equipment stays with the hull.
struct Profile { int seats; unsigned compatible; };
struct Upgrade { int seats; };
constexpr unsigned fullKit=(1u<<HULL_MODULES)-1;
constexpr Profile profiles[]={{roster::ordinaryCapacity,fullKit},{12,fullKit},{24,fullKit}};
constexpr Upgrade upgrades[]={{4},{0}};
// Choose the same invoice schedule for quotes, settlement and the
// cumulative ledger. A loaded campaign never reprices previous trades.
struct Prices {
    int price[HULL_COUNT],value[HULL_COUNT],module[HULL_MODULES];
};
constexpr Prices oldPrices={{2000,800,3000},{1000,400,1500},{120,300}};
constexpr Prices newPrices={{2600,1800,3600},{1300,900,1800},{1400,600}};
constexpr const Prices& prices(const economy::Account& bank){
    return bank.modern ? newPrices : oldPrices;
}
static_assert(sizeof(profiles)/sizeof(*profiles)==HULL_COUNT);
static_assert(sizeof(upgrades)/sizeof(*upgrades)==HULL_MODULES);
constexpr bool validProfiles(const Prices& rates){
    for(int id=0;id<HULL_COUNT;++id){
        const int seats=profiles[id].seats;
        if(rates.price[id]<=0 || rates.value[id]<0 || rates.value[id]>=rates.price[id] ||
           seats<field::crew || seats+upgrades[QUARTERS].seats>roster::storageCapacity)return false;
    }
    return true;
}
static_assert(validProfiles(oldPrices) && validProfiles(newPrices));
constexpr int extraWords=roster::Company::extraWords+ward::Ward::words;
constexpr bool module(int id){return unsigned(id)<HULL_MODULES;}

struct Quote {
    int capacity,credit,debt,cost;
    long long balance;
    int block;
};

// Each purchase trades in the predecessor. The initial vessel was free,
// and the current hull is the only one not yet sold. Saving one counter
// per type gives both ledger entries and a replay guard without a journal.
struct Trades {
    int bought[HULL_COUNT]{};
    long long count() const {
        long long n=0;
        for(int x:bought)n+=x;
        return n;
    }
    long long spent(const Prices& rates) const {
        long long n=0;
        for(int i=0;i<HULL_COUNT;++i)n+=1LL*bought[i]*rates.price[i];
        return n;
    }
    long long sold(int id,int kind,int first) const {return 1LL*bought[id]+(id==first)-(id==kind);}
    long long earned(int kind,int first,const Prices& rates) const {
        long long n=0;
        for(int i=0;i<HULL_COUNT;++i)n+=sold(i,kind,first)*rates.value[i];
        return n;
    }
    bool valid(int kind,int modules,const economy::Account& bank,int repairs,int discount,const Armory& armory) const {
        const auto n=count();
        for(int i=0;i<HULL_COUNT;++i){
            // A hull cannot be bought and sold in the same transaction.
            const auto sent=sold(i,kind,bank.initial().hull);
            if(bought[i]<0 || sent<0 || sent+bought[i]>n)return false;
        }
        const auto credit=earned(kind,bank.initial().hull,prices(bank))-discount;
        return armory.valid(kind,n,credit) &&
            spent(prices(bank))+modules+repairs+armory.paid+armory.spent+bank.goodsBook.spent<=bank.outlay &&
            credit+armory.adjustment+armory.earned+bank.goodsBook.earned<=bank.sales;
    }
};

// Only changed hulls and active defences add a trailer. The original hull
// and module bits stay intact, so a failed bunk never evicts a crew member.
struct Damage {
    int integrity=100;
    unsigned faults=0;
    int defending=0, paid=0, discount=0;
    static constexpr int words=5;
    template<class V> void damageFields(V v){
        v(integrity);v(faults);v(defending);v(paid);v(discount);
    }
    bool recorded() const {return integrity!=100 || faults || defending || paid || discount;}
    bool broken(int id) const {return module(id) && (faults&(1u<<id));}
    int service() const {return integrity==100 ? 3 : integrity>50 ? 2 : integrity ? 1 : 0;}
    int repairPrice(int id) const {
        if(id==-1)return integrity ? 2*(100-integrity) : 0;
        if(!module(id))return -1;
        return integrity && broken(id) ? (id==QUARTERS ? 90 : 60) : 0;
    }
    int surrender() const {return integrity>50 ? integrity-50 : 0;}
};

struct Vessel : Damage {
    int kind=VESPER;
    unsigned installed=0;
    unsigned salvaged=0; // fitted from a wreck, recorded in the salvage trailer
    int spent=0; // cumulative share of Account::outlay, never charged twice
    Trades trades{};
    Armory armory{};
    naval31::Breaches breaches{};
    int rigOrder(int code,int cost,int token,economy::Account& bank,bool port,bool busy){
        if(!armory.order(code,cost,token,bank,port,busy || !integrity || defending))return 0;
        const int id=code%PW_SLOTS;
        auto& mark=breaches.part[id];
        if(code/PW_SLOTS==RIG_SWAP){
            auto& peer=breaches.part[Armory::opposite(id)];
            unsigned old=peer;
            peer=mark;
            mark=old;
        }else mark=0;
        return 1;
    }
    double readRig(int code,int key,const economy::Account& bank,bool port,bool busy) const {
        if(code==-1 && key==RIG_ADJUSTMENT){
            const int base=prices(bank).value[kind]-repairPrice(-1);
            return armory.allowance(base)-base;
        }
        return armory.read(code,key,bank,port,busy || !integrity || defending);
    }
    static constexpr int legacyWords=3, words=legacyWords+HULL_COUNT;
    template<class V> void fields(V v,bool yard=true){
        v(kind);v(installed);v(spent);
        if(yard)for(auto& x:trades.bought)v(x);
    }
    bool has(int id) const {return module(id) && (installed&(1u<<id));}
    bool working(int id) const {return has(id) && !broken(id);}
    // No rerolls or incremental writes. A successful defence always keeps
    // a flyable ship. A retreat or defeat has a fixed, preannounced cost,
    // independent of how long the automatic withdrawal takes.
    Damage after(int round,int result) const {
        Damage next=*this;
        if(!defending || !round)return next;
        const bool lost=result==DEFEAT || result==RETREATED;
        const int breach=round>=4 ? 20 : 4+4*round;
        next.integrity=lost ? surrender() : integrity>breach ? integrity-breach : 1;
        if(lost || round>=5)next.faults=installed;
        else if(round>=3){
            const unsigned active=installed&~faults;
            next.faults|=active&-active;
        }
        next.defending=0;
        return next;
    }
    bool repair(int id,int price,int receipt,economy::Account& bank){
        if(!integrity || receipt!=paid || price<=0 || price!=repairPrice(id) || price>bank.credits)return false;
        if(id==-1){integrity=100;for(auto& x:breaches.side)x=0;}
        else faults&=~(1u<<id);
        bank.credits-=price;
        bank.outlay+=price;
        paid+=price;
        return true;
    }
    int capacity() const {
        if(unsigned(kind)>=HULL_COUNT || (installed&~profiles[kind].compatible))return -1;
        int n=profiles[kind].seats;
        for(int i=0;i<HULL_MODULES;++i)if(has(i))n+=upgrades[i].seats;
        return n;
    }
    bool fits(const roster::Company& crew) const {
        const int n=capacity();
        return crew.count>=0 && n>=crew.count && n<=roster::storageCapacity;
    }
    bool valid(const roster::Company& crew,const economy::Account& bank) const {
        int equipment=0;
        for(int i=0;i<HULL_MODULES;++i)if(has(i) && !(salvaged&(1u<<i)))equipment+=prices(bank).module[i];
        return !(salvaged&~installed) && unsigned(integrity)<=100 && unsigned(defending)<=1 && !(faults&~installed) &&
            paid>=0 && !(paid%2) && discount>=0 && !(discount%2) && discount<=198*trades.count() &&
            fits(crew) && crew.capacity==capacity() && spent==equipment && trades.valid(kind,spent,bank,paid,discount,armory);
    }
    int block(int id,const roster::Company& crew,const economy::Account& bank,bool port,bool busy) const {
        if(!integrity || !module(id) || busy || !crew.count || !valid(crew,bank))return MODULE_LOCKED;
        if(has(id))return MODULE_FITTED;
        auto next=*this;
        next.installed|=1u<<id;
        if(!next.fits(crew))return MODULE_LOCKED;
        if(!port)return MODULE_PORT;
        return bank.credits<prices(bank).module[id] ? MODULE_FUNDS : MODULE_READY;
    }
    int install(int id,roster::Company& crew,economy::Account& bank,bool port,bool busy,bool salvage=false){
        const int reason=block(id,crew,bank,port,busy);
        if(reason!=MODULE_READY && !(salvage && reason==MODULE_FUNDS))return 0;
        const int cost=salvage ? 0 : prices(bank).module[id];
        if(salvage)salvaged|=1u<<id;
        installed|=1u<<id;
        spent+=cost;
        bank.credits-=cost;
        bank.outlay+=cost;
        crew.capacity=capacity();
        return 1;
    }
    Quote quote(int id,const roster::Company& crew,const economy::Account& bank,bool port,bool busy) const {
        if(unsigned(id)>=HULL_COUNT || unsigned(kind)>=HULL_COUNT)return {-1,0,0,0,0,YARD_LOCKED};
        auto next=*this;
        next.kind=id;
        const int credit=armory.allowance(prices(bank).value[kind]-repairPrice(-1)),cost=prices(bank).price[id]-credit;
        const int debt=economy::minimum(credit,bank.unpaid);
        const long long balance=1LL*bank.credits-cost-debt;
        int reason=YARD_READY;
        if(id==kind)reason=YARD_OWNED;
        else if(!integrity || busy || !crew.count || !valid(crew,bank) || next.capacity()<0 || !bank.canDeposit(credit))
            reason=YARD_LOCKED;
        else if(!next.fits(crew))reason=YARD_SPACE;
        else if(!port)reason=YARD_PORT;
        else if(balance<0)reason=YARD_FUNDS;
        return {next.capacity(),credit,debt,cost,balance,reason};
    }
    int buy(int id,int serial,roster::Company& crew,economy::Account& bank,bool port,bool busy){
        if(unsigned(id)>=HULL_COUNT || serial!=trades.count())return 0;
        const auto q=quote(id,crew,bank,port,busy);
        // All checks precede the first mutation. Deposit also settles wage
        // arrears. Crew records, cargo, reservations and the clock stay put.
        if(q.block!=YARD_READY || !bank.deposit(q.credit,bank.sales))return 0;
        bank.credits-=prices(bank).price[id];
        bank.outlay+=prices(bank).price[id];
        // The yard retains the cost of patching the surrendered hull.
        // Transferred equipment keeps its condition and its original cost.
        discount+=repairPrice(-1);
        armory.adjustment+=q.credit-(prices(bank).value[kind]-repairPrice(-1));
        armory.rig=Rig::standard(id);
        integrity=100;
        breaches={};
        ++trades.bought[id];
        kind=id;
        crew.capacity=q.capacity;
        return 1;
    }
    double compare(int id,int key,const roster::Company& crew,const economy::Account& bank,bool port,bool busy) const {
        if(id!=-1 && unsigned(id)>=HULL_COUNT)return -1;
        switch(key){
            case YARD_SERIAL:return trades.count();
            case YARD_SPENT:return trades.spent(prices(bank));
            case YARD_EARNED:return trades.earned(kind,bank.initial().hull,prices(bank))-discount+armory.adjustment;
        }
        if(id==-1)return -1;
        if(key>=YARD_STOCK && key<YARD_STOCK+PW_SLOTS){
            const auto part=Rig::standard(id).part[key-YARD_STOCK];
            return 4*part.model+part.grade;
        }
        const auto q=quote(id,crew,bank,port,busy);
        switch(key){
            case YARD_PRICE:return prices(bank).price[id];
            case YARD_VALUE:return id==kind ? q.credit : prices(bank).value[id];
            case YARD_CREDIT:return q.credit;
            case YARD_COST:return q.cost;
            case YARD_BALANCE:return q.balance;
            case YARD_DEBT:return q.debt;
            case YARD_BASE:return profiles[id].seats;
            case YARD_CAPACITY:return q.capacity;
            case YARD_FREE:return q.capacity-crew.count;
            case YARD_BLOCK:return q.block;
        }
        return -1;
    }
    int read(int id,int key,const roster::Company& crew,const economy::Account& bank,bool port,bool busy,
             int round=0,int result=ONGOING) const {
        const auto next=after(round,result);
        if(key==HULL_REPAIR)return next.repairPrice(id);
        if(id==-1)switch(key){
            case HULL_HP:return integrity;
            case HULL_DEFENDING:return defending;
            case HULL_AFTER:return next.integrity;
            case HULL_SURRENDER:return surrender();
            case HULL_SERVICE:return next.service();
            case HULL_RECEIPT:return paid;
            case HULL_BILL:return (next.integrity ? armory.bill() : 0)+next.repairPrice(-1)+next.repairPrice(QUARTERS)+next.repairPrice(INFIRMARY);
            case HULL_ID:return kind;
            case HULL_BASE:return profiles[kind].seats;
            case HULL_FREE:return capacity()-crew.count;
            case HULL_SPENT:return spent;
        }
        if(!module(id))return -1;
        const auto& item=upgrades[id];
        switch(key){
            case MODULE_INSTALLED:return has(id);
            case MODULE_BROKEN:return next.broken(id);
            case MODULE_PRICE:return prices(bank).module[id];
            case MODULE_SEATS:return item.seats;
            case MODULE_BLOCK:return block(id,crew,bank,port,busy);
            case MODULE_CAPACITY:return capacity()+(has(id) ? 0 : item.seats);
            case MODULE_BALANCE:return bank.credits-(has(id) ? 0 : prices(bank).module[id]);
        }
        return -1;
    }
};
constexpr int wireWords=Vessel::words+extraWords;
}

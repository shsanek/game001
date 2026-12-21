#pragma once
#include "economy.h"
#include "hull_api.h"
#include "ship_power31.h"

namespace hull {
using ship_power31::Fitting;
using ship_power31::Rig;

// Full reserves at the start of an encounter, as in naval31::begin.
// While following a patrol the cloak has priority. Check the continuous
// output available for the final six seconds, including battery limits.
// Both map scanners and the docking check use this one projection.
struct Cloak {
    double supply=0,signature=1;
    int chance=0;
    explicit Cloak(const Rig& rig){
        using namespace ship_power31;
        Plant plant;
        if(!plant.start(rig))return;
        const double need=plant.limit(PW_CLOAK);
        supply=plant.limit(PW_REACTOR)+less(plant.limit(PW_BATTERY),plant.battery/6);
        if(!need || supply+1.e-9<need)return;
        // A small margin suffices to activate the field. Up to 10 MW
        // of spare power absorb thrust fluctuations during approach.
        const auto& part=rig.part[PW_CLOAK];
        const double strength=(.50+.25*part.grade)*part.condition*.01*
            (.75+.25*less(1,(supply-need)/10));
        signature=1-.76*strength;
        chance=1+int(67*strength);
    }
    double read(int key) const {
        switch(key){
            case CLOAK_CHANCE:return chance;
            case CLOAK_SIGNATURE:return signature;
            case CLOAK_SUPPLY:return supply;
        }
        return -1;
    }
};

struct Refit {
    Rig next;
    int block=RIG_SAME,price=0,credit=0,debt=0;
    long long balance=0;
};

struct Armory {
    Rig rig=Rig::standard(VESPER);
    // Each total is a separate share of the account. Adjustment belongs
    // to hull trades only. A free gun swap also consumes the serial.
    int spent=0,earned=0,paid=0,adjustment=0,serial=0;
    void reset(int kind){*this=Armory{};rig=Rig::standard(kind);}
    static constexpr int words=5+PW_SLOTS;
    static unsigned pack(const Fitting& f){
        return unsigned(f.model)|(unsigned(f.grade)<<4)|(unsigned(f.condition*1000+.5)<<6);
    }
    template<class V> void fields(V v,bool legacy=false){
        v(spent);v(earned);v(paid);v(adjustment);v(serial);
        for(int i=0;i<(legacy ? PW_MANEUVER : PW_SLOTS);++i){
            auto& f=rig.part[i];
            unsigned bits=pack(f);
            v(bits);
            if(bits!=pack(f))f={int(bits&15),int((bits>>4)&3),(bits>>6)/1000.};
        }
    }
    bool recorded() const {
        if(spent || earned || paid || adjustment || serial)return true;
        const auto stock=Rig::standard(rig.kind);
        for(int i=0;i<PW_SLOTS;++i)if(pack(rig.part[i])!=pack(stock.part[i]))return true;
        return false;
    }
    static int opposite(int id){return PW_GUN_BOW+((id-PW_GUN_BOW+2)%NAV_GROUPS);}
    bool valid(int kind,long long trades,long long oldCredit) const {
        // Only a removed stock cloak can produce net income. Each
        // previous hull supplied at most one, worth up to 240 credits.
        const bool removed=!rig.part[PW_CLOAK].grade;
        if(rig.kind!=kind || !rig.valid() || spent<0 || earned<0 || paid<0 || serial<0 ||
           1LL*spent+paid>900LL*serial || earned>360LL*serial ||
           earned>spent+240LL*(trades+removed) || (removed && !serial) || adjustment < -oldCredit ||
           adjustment>1LL*spent || (!trades && adjustment))return false;
        // Find a lower bound on invoices even if every matching pair was
        // swapped for free. A forged upgrade cannot be paid for by a swap.
        const auto stock=Rig::standard(kind);
        auto invoice=[&](int i,int from){
            const auto& f=rig.part[i];
            const auto& prior=stock.part[from];
            return f.grade==prior.grade && f.model==prior.model ? 0 : f.price(i);
        };
        int minimum=invoice(PW_MANEUVER,PW_MANEUVER);
        for(int i=0;i<PW_GUN_BOW;++i)minimum+=invoice(i,i);
        for(int i=PW_GUN_BOW;i<=PW_GUN_RIGHT;++i){
            const int j=opposite(i);
            const int direct=invoice(i,i)+invoice(j,j);
            minimum+=serial ? economy::minimum(direct,invoice(i,j)+invoice(j,i)) : direct;
        }
        return minimum<=spent;
    }
    int bill() const {
        int n=0;
        for(int i=0;i<PW_SLOTS;++i)n+=rig.part[i].repair(i);
        return n;
    }
    // A standard kit is already included in every hull valuation.
    // Charge only the difference and never demand cash to take a wreck.
    int allowance(int base) const {
        const auto stock=Rig::standard(rig.kind);
        int value=base;
        for(int i=0;i<PW_SLOTS;++i)value+=rig.part[i].tradeIn(i)-stock.part[i].tradeIn(i);
        return value>0 ? value : 0;
    }
    int token(int code,const economy::Account& bank) const {
        unsigned n=unsigned(serial);
        auto add=[&](unsigned x){n=(n^x)*16777619u;};
        add(code);add(rig.kind);add(bank.credits);add(bank.unpaid);
        add(bank.outlay);add(bank.sales);
        for(const auto& f:rig.part)add(pack(f));
        return int(n&0x7fffffffu);
    }
    Refit quote(int code,const economy::Account& bank,bool port,bool busy) const {
        const int id=code%PW_SLOTS,choice=code/PW_SLOTS;
        Refit q{rig};
        q.balance=bank.credits;
        if(!choice)return q;
        auto& next=q.next.part[id];
        const auto& old=rig.part[id];
        if(choice==RIG_REMOVE){
            if(id!=PW_CLOAK){q.block=RIG_INCOMPATIBLE;return q;}
            if(!old.grade)return q;
            next={PW_MT2,0,0};
            q.credit=old.tradeIn(id);
            q.debt=economy::minimum(q.credit,bank.unpaid);
        }else if(choice==RIG_REPAIR){
            q.price=old.repair(id);
            if(!q.price)return q;
            next.condition=100;
        }else if(choice==RIG_SWAP){
            if(!ship_power31::gun(id)){q.block=RIG_INCOMPATIBLE;return q;}
            auto& peer=q.next.part[opposite(id)];
            if(pack(old)==pack(peer))return q;
            next=peer;
            peer=old;
        }else{
            const int model=choice>=RIG_ENERGY_I ? int(PW_KB2) :
                id==PW_MANEUVER ? int(PW_FM2) : ship_power31::gun(id) ? int(PW_BK1) : id;
            const Fitting f{model,1+(choice-RIG_I)%3,100};
            if(!q.next.replace(id,f)){q.block=RIG_INCOMPATIBLE;return q;}
            if(pack(old)==pack(f))return q;
            q.price=f.price(id);
            q.credit=old.tradeIn(id);
            q.debt=economy::minimum(q.credit,bank.unpaid);
        }
        q.balance+=q.credit-q.price-q.debt;
        q.block=busy || serial==economy::maxCash || !bank.canDeposit(q.credit) ? RIG_LOCKED :
            !port ? RIG_PORT : q.balance<0 ? RIG_FUNDS : RIG_READY;
        return q;
    }
    int order(int code,int cost,int receipt,economy::Account& bank,bool port,bool busy){
        if(unsigned(code)>=PW_SLOTS*RIG_CHOICES || receipt!=token(code,bank))return 0;
        const auto q=quote(code,bank,port,busy);
        if(q.block!=RIG_READY || cost!=q.price || !bank.deposit(q.credit,bank.sales))return 0;
        bank.credits-=q.price;
        bank.outlay+=q.price;
        if(code/PW_SLOTS==RIG_REPAIR)paid+=q.price;
        else spent+=q.price;
        earned+=q.credit;
        ++serial;
        rig=q.next;
        return 1;
    }
    double read(int code,int key,const economy::Account& bank,bool port,bool busy) const {
        if(code==-1)switch(key){
            case RIG_SPENT:return spent;
            case RIG_EARNED:return earned;
            case RIG_PAID:return paid;
            case RIG_BILL:return bill();
        }
        if(unsigned(code)>=PW_SLOTS*RIG_CHOICES)return -1;
        const auto q=quote(code,bank,port,busy);
        if(key==RIG_BLOCK)return q.block;
        if(q.block==RIG_INCOMPATIBLE)return -1;
        switch(key){
            case RIG_TOKEN:return token(code,bank);
            case RIG_PRICE:return q.price;
            case RIG_CREDIT:return q.credit;
            case RIG_DEBT:return q.debt;
            case RIG_BALANCE:return q.balance;
        }
        const int id=code%PW_SLOTS,g=id-PW_GUN_BOW;
        ship_power31::Plant plant;
        if(!plant.start(q.next))return -1;
        switch(key){
            case RIG_DRIVE_MW:return plant.limit(PW_DRIVE);
            case RIG_CELL_MW:return plant.limit(PW_BATTERY);
            case RIG_CELL_MJ:return plant.battery;
            case RIG_CAP_MW:return plant.chargeRate(PW_CAPACITOR);
            case RIG_FIELD_MW:return plant.limit(PW_SHIELD);
            case RIG_CLOAK_MW:return plant.limit(PW_CLOAK);
            case RIG_PULSE_MJ:return ship_power31::less(plant.capacitor,plant.availablePeak()*ship_power31::pulseTime);
            case RIG_RANGE:return ship_power31::group(g) ? plant.range(g) : -1;
            case RIG_GUN_WARNINGS:
            case RIG_MAX_SALVO:{
                double maximum=0;
                int mask=0;
                for(int i=0;i<NAV_GROUPS;++i){
                    maximum=ship_power31::more(maximum,plant.cost(i));
                    if(plant.ready(i))mask|=1<<i;
                }
                return key==RIG_GUN_WARNINGS ? mask : maximum;
            }
        }
        if(key<RIG_POWER)return -1;
        const int k=key-RIG_POWER;
        const bool sector=k>=PW_FIELD && k<=PW_FIRE_REASON;
        return plant.read(sector ? (ship_power31::group(g) ? g : 0) : id,k);
    }
};
}

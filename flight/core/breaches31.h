#pragma once
#include "ship_rig31.h"

namespace naval31 {
// Millionths of a full hull per quarter and thousandths of condition
// per component. Only lost HP at the instant of impact is recorded.
// In particular, spending condition on a boost cannot open a breach.
struct Breaches {
    unsigned side[NAV_GROUPS]{},part[PW_SLOTS]{};
    static constexpr int words=NAV_GROUPS+PW_SLOTS;
    template<class V> void fields(V v){
        for(auto& x:side)v(x);
        for(auto& x:part)v(x);
    }
    bool any()const{
        for(auto x:side)if(x)return true;
        for(auto x:part)if(x)return true;
        return false;
    }
    static unsigned loss(double amount){
        return amount>0 ? unsigned(amount*1000+.5) : 0;
    }
    static unsigned add(unsigned a,unsigned b,unsigned bound){
        return a+b>bound ? bound : a+b;
    }
    void merge(const Breaches& hits){
        for(int i=0;i<NAV_GROUPS;++i)side[i]=add(side[i],hits.side[i],1000000);
        for(int i=0;i<PW_SLOTS;++i)part[i]=add(part[i],hits.part[i],100000);
    }
    void hit(int group,double fraction,const ship_power31::Rig& before,const ship_power31::Rig& after){
        unsigned amount=loss(1000*fraction);
        side[group]=add(side[group],amount ? amount : 1,1000000);
        for(int i=0;i<PW_SLOTS;++i){
            unsigned delta=loss(before.part[i].condition-after.part[i].condition);
            part[i]=add(part[i],delta,100000);
        }
    }
    // During one engagement a component cannot be hit behind an
    // intact shield. This check is intentionally separate from service
    // history, where the hull and each weapon can be repaired or moved.
    bool plausible()const{
        for(int i=0;i<NAV_GROUPS;++i)if(!side[i] && part[PW_GUN_BOW+i])return false;
        if(!side[NAV_BOW] && !side[NAV_STERN] && part[PW_MANEUVER])return false;
        if(!side[NAV_RIGHT] && (part[PW_BATTERY] || part[PW_CAPACITOR]))return false;
        if(!side[NAV_STERN] && part[PW_DRIVE])return false;
        if(!side[NAV_BOW] && part[PW_CLOAK])return false;
        if(!side[NAV_LEFT] && ((part[PW_REACTOR] && !side[NAV_STERN]) ||
                                (part[PW_SHIELD] && !side[NAV_BOW])))return false;
        return true;
    }
    // A ship surviving on its last point can take fractional hits over
    // several sorties. Allow per-hit rounding within the hull budget.
    bool valid(double lost,const ship_power31::Rig* rig=nullptr)const{
        unsigned total=0;
        for(auto x:side){
            if(x>1000000)return false;
            total+=x;
        }
        if(total && (lost<=0 || total>lost*1000000+256))return false;
        for(int i=0;i<PW_SLOTS;++i){
            if(part[i]>100000)return false;
            if(rig && part[i] && (!rig->part[i].grade || part[i]>loss(100-rig->part[i].condition)+256))return false;
        }
        return true;
    }
};
}

#pragma once
#include "factions31.h"
#include "reputation_api.h"

namespace reputation31 {
// A reason has a single face value. Projections, committed deltas and
// snapshot validation all go through this table, including saturation.
constexpr int value[]={
    0,10,-20,-12,-32,12,
    16,8,6,12,-24,-10,
    18,10,16,-14,18,-20,
    16,-20,12,8,18,16,-20,
    -12,10,-6
};
static_assert(sizeof(value)/sizeof(*value)==REP_REASON_COUNT);
constexpr int threshold=20;
constexpr int capped(int x){return x< -100 ? -100 : x>100 ? 100 : x;}
constexpr int trade(int score){return score<=-50 ? -20 : score<=-threshold ? -10 :
                                      score>=50 ? 20 : score>=threshold ? 10 : 0;}
struct Record {
    int score=0,reason=0,delta=0,day=0;
    bool valid(int id,int today) const {
        if(!reason)return !day && !score && !delta;
        if(unsigned(reason)>=REP_REASON_COUNT || day<1 || day>today || !delta ||
           score!=capped(score) || delta< -32 || delta>18)return false;
        int previous=score-delta;
        if(capped(previous)!=previous || capped(previous+value[reason])!=score)return false;
        if((id==FCT_RAIDERS)!=(reason==REP_RAID))return false;
        if(id==FCT_RAIDERS && (previous>0 || score%10))return false;
        if(reason==REP_RESTOCK && previous>=0)return false;
        if(reason==REP_PARLEY || reason==REP_ATTACK)return id==FCT_CHOIR;
        if(reason==REP_UNCOVER || reason==REP_FORGERY)return id==FCT_YARDS;
        if((reason>=REP_SURVIVORS && reason<=REP_GARDEN) ||
           (reason>=REP_RETURN && reason<=REP_RESERVE))return id==FCT_SUPPLY;
        return true;
    }
};
struct Ledger {
    Record row[FCT_COUNT]{};
    static constexpr int words=4*FCT_COUNT;
    template<class V> void fields(V visit){
        for(auto& r:row){visit(r.score);visit(r.reason);visit(r.delta);visit(r.day);}
    }
    bool used() const {
        for(auto& r:row)if(r.reason)return true;
        return false;
    }
    bool valid(int today) const {
        for(int i=0;i<FCT_COUNT;++i)if(!row[i].valid(i,today))return false;
        return true;
    }
    int score(int id) const {return unsigned(id)<FCT_COUNT ? row[id].score : 0;}
    int change(int id,int reason) const {return capped(score(id)+value[reason])-score(id);}
    void add(int id,int reason,int day){
        if(unsigned(id)>=FCT_COUNT)return;
        const int delta=change(id,reason);
        if(delta)row[id]={score(id)+delta,reason,delta,day};
    }
    // A trade concession contributes to the same bounded tariff as
    // goodwill. It never writes to the port account or changes its cap.
    double standing(int id,double local) const {
        const double n=local+trade(score(id));
        return n<0 ? 0 : n>100 ? 100 : n;
    }
    int pursuit() const {return score(FCT_RAIDERS)<=-threshold ? 12 : 0;}
    int passage() const {
        const auto n=score(FCT_CHOIR);
        return (n>=threshold)-(n<=-threshold);
    }
    int shipment(const commerce::Market& port,const commerce::Cargo& cargo,int i,int owner) const {
        if(unsigned(i)>=unsigned(cargo.count) || !commerce::Cargo::crate(cargo.items[i].source) ||
           commerce::source(cargo.items[i])==port.index)return REP_NONE;
        const int kind=cargo.read(i,TRADE_KIND);
        // Only the first delivery of a needed commodity here today.
        // No award for surplus stock or for returning local goods.
        if(!port.wanted(kind) || port.flow.sold(kind))return REP_NONE;
        if(kind==port.emergency)return REP_AID;
        return score(owner)<0 ? REP_RESTOCK : REP_NONE;
    }
};

template<class Clock> int port(const Clock& clock,int uid){
    if(uid<0 || !clock.cluster.index(uid>>16))return -1;
    return factions::port(clock.cluster.atlas[uid>>16].map,uid);
}
template<class Clock> int client(const Clock& clock,int uid,int kind){
    if(uid<0 || !clock.cluster.index(uid>>16))return -1;
    return factions::client(clock.cluster.atlas[uid>>16].map,uid,kind);
}
template<class Clock> int score(const Clock& clock,int uid,int kind){
    return clock.jobs.reputation.score(client(clock,uid,kind));
}
template<class Clock> bool access(const Clock& clock,int uid,int kind){
    if(kind!=JOB_ARCHIVE && kind!=JOB_HUNT && kind!=JOB_DOWNLOAD && kind!=JOB_SALVAGE && kind!=JOB_RAID)return true;
    if(kind==JOB_RAID && clock.jobs.standing(ground::index(uid))<40)return false;
    return score(clock,uid,kind)>-threshold;
}

struct Effects {
    int reason[FCT_COUNT]{};
    void set(int id,int why){if(unsigned(id)<FCT_COUNT && !reason[id])reason[id]=why;}
    void apply(Ledger& ledger,int day) const {
        for(int id=0;id<FCT_COUNT;++id)if(reason[id])ledger.add(id,reason[id],day);
    }
};
}

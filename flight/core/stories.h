#pragma once
#include "jobs_api.h"

namespace debrief { struct Cargo; }
namespace world { struct Clock; }

namespace jobs {
// Independent of the rolling event log. Even after hundreds of other
// commissions each ending has one receipt and one persistent port rumour.
struct Story {
    int phase=STORY_NEW,issuer=-1,started=0,finished=0,change=0,sale=0;
    static constexpr int words=6;
    template<class V> void fields(V v){
        v(phase);v(issuer);v(started);v(finished);v(change);v(sale);
    }
    bool running() const {return phase>STORY_NEW && phase<STORY_END_A;}
};
struct Lead {
    int source=0,day=0,result=0; // source==0 for pre-existing stories
    template<class V> void fields(V v){v(source);v(day);v(result);}
};
struct Stories {
    Lead lead[STORY_COUNT]{};
    static constexpr int leadWords=3*STORY_COUNT;
    template<class V> void leads(V v){for(auto& it:lead)it.fields(v);}
    bool linked() const {
        for(const auto& it:lead)if(it.source)return true;
        return false;
    }
    void completed(const world::Clock&);
    int stage(int id) const;
    Story row[STORY_COUNT]{};
    int band=-1; // local index in the issuing system, held until settlement
    int villageChange=0; // quarter points, after clipping at the local limit
    static constexpr int classicCount=STORY_WARDS;
    static constexpr int words=classicCount*Story::words+1;
    static constexpr int expandedWords=STORY_COUNT*Story::words+2;
    bool expanded() const {
        return linked() || row[STORY_WARDS].phase!=STORY_NEW || row[STORY_DEBT].phase!=STORY_NEW;
    }
    template<class V> void fields(V v,bool full){
        for(int i=0;i<classicCount;i++)row[i].fields(v);
        v(band);
        if(full){
            for(int i=classicCount;i<STORY_COUNT;i++)row[i].fields(v);
            v(villageChange);
        }
    }
    int saltLoad(int serial) const;
    bool reserved(int serial) const;
    int clinicBeds(const world::Clock&) const;
    int active() const {
        for(int i=0;i<STORY_COUNT;i++)if(row[i].running())return i;
        return -1;
    }
    bool used() const {
        if(linked())return true;
        for(const auto& story:row)if(story.phase!=STORY_NEW)return true;
        return false;
    }
    bool valid(const world::Clock&) const;
    void scan(const world::Clock&);
    void resolve(world::Clock&,int group,int outcome,bool survived);
    int command(world::Clock&,debrief::Cargo&,int id,int phase,int action);
    double read(const world::Clock&,const debrief::Cargo&,int id,int key) const;
    double waypoint(const world::Clock&,const debrief::Cargo&,int key) const;
};
}

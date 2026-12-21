#pragma once
#include "world.h"
#include "shuttle.h"

// A tactical continuation occupies the story slot throughout. Its map,
// mission and adversaries are derived from the accepted scene. Never sign
// a second job, roll another advance or reserve a travelling patrol.
namespace story_stage {
struct Stage {
    int story=-1,phase=STORY_NEW,kind=STORY_NO_STAGE;
    int mission=-1,goal=-1,token=0,risk=0;
    explicit Stage(const world::Clock& clock){
        const auto& stories=clock.jobs.stories;
        story=stories.active();
        kind=stories.stage(story);
        if(!kind)return;
        const auto& row=stories.row[story];
        phase=row.phase;
        token=stories.lead[story].source;
        const jobs::narrative::Route route(clock,story,row.issuer);
        switch(kind){
            case STORY_STAGE_CRASH:case STORY_STAGE_FILTERS:
            case STORY_STAGE_MINE:case STORY_STAGE_PROOF:
                mission=kind==STORY_STAGE_MINE ? JOB_SHIFT : JOB_SHUTTLE;
                goal=route.branch(phase==STORY_RIGHT,stories.band);
                risk=kind==STORY_STAGE_CRASH ? 2 : 1;
                break;
            case STORY_STAGE_COLD:case STORY_STAGE_BEDS:case STORY_STAGE_RESERVE:
                mission=JOB_SHUTTLE;
                goal=kind==STORY_STAGE_RESERVE ? route.station() : route.fork();
                risk=kind==STORY_STAGE_RESERVE ? 2 : 1;
                break;
            case STORY_STAGE_TAPE:case STORY_STAGE_PAPERS:
                mission=JOB_SHUTTLE;
                goal=story==STORY_DEBT ? jobs::narrative::debt::archive(route.map,row.issuer) : route.fork();
                risk=1;
                break;
            case STORY_STAGE_AIR:
                mission=JOB_DOWNLOAD;
                goal=route.branch(false,stories.band);
                risk=jobs::narrative::echo::risk;
                break;
            case STORY_STAGE_ECHO:
                mission=JOB_DOWNLOAD;
                goal=route.fork();
                risk=jobs::narrative::echo::risk;
                break;
        }
    }
    bool ready(const world::Clock& clock,const orbit::Flight& ship) const {
        if(!kind || mission<0 || goal<0 || token<=0 || clock.jobs.active.id>=0 ||
           clock.cluster.flying() || jobs::systemOf(goal)!=clock.cluster.here)return false;
        if(kind==STORY_STAGE_FILTERS)return jobs::narrative::convoy::filters(clock);
        const int dock=clock.dock(ship);
        if(dock<0 || clock.pending()>=0)return false;
        return goal==(clock.ground.active() ? clock.ground.map.id(dock) :
            clock.cluster.atlas[clock.cluster.here].map.uid(TILE,dock));
    }
    world::Meeting meeting(const world::Clock& clock) const {
        auto m=clock.contact();
        m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^
            unsigned(token)^geography::mix(0x73696700u+unsigned(kind)));
        m.location=jobs::localOf(goal);
        if(kind==STORY_STAGE_FILTERS)return jobs::narrative::convoy::deck(clock);
        if(jobs::narrative::convoy::field(kind)){
            m.site=kind==STORY_STAGE_MINE ? ASTEROID : SURFACE;
            m.location=kind==STORY_STAGE_MINE ? 5+int(m.seed&1) : ground::parent(goal);
            m.mask=(1u<<risk)-1;
        }
        if(jobs::narrative::relief::field(kind)){
            m.site=kind==STORY_STAGE_RESERVE ? DECK : SURFACE;
            m.location=ground::parent(goal);
            m.mask=(1u<<risk)-1;
        }
        if(jobs::narrative::echo31::shuttle(kind)){
            m.site=chart::station(m.location) ? DECK : SURFACE;
            m.mask=(1u<<risk)-1;
        }
        if(kind==STORY_STAGE_AIR)m.location=ground::parent(goal);
        if(mission==JOB_DOWNLOAD){
            const auto t=terms();
            m.site=t.site;
            m.mask=(1u<<t.count)-1;
        }
        return m;
    }
    jobs::DownloadTerms terms() const {
        return {kind!=STORY_STAGE_AIR && chart::station(jobs::localOf(goal)) ? DECK : SURFACE,risk};
    }
    // Called after casualties have been removed from the company. Recording
    // the capture opens the choice at the desk. A withdrawal or defeat
    // closes this dispatch once, even when some crew survived elsewhere.
    void settle(world::Clock& clock,int outcome,bool survived,int progress,int round,const debrief::Cargo& cargo) const {
        if(!kind)return;
        auto& stories=clock.jobs.stories;
        const bool won=outcome==VICTORY && survived;
        if(jobs::narrative::relief::field(kind))
            jobs::narrative::relief::settle(stories,story,kind,won,round,cargo);
        if(jobs::narrative::echo31::handles(story))
            jobs::narrative::echo31::settle(clock,story,kind,won,progress,round);
        if(jobs::narrative::convoy::field(kind)){
            const bool second=phase==STORY_RIGHT;
            stories.lead[story].result=won ? (second ? 10 : 0)+progress : second ? -2 : -1;
            if(won && story==STORY_CONVOY)stories.row[story].phase=second ? STORY_HOME_B : STORY_HOME_A;
        }
        if(!won){
            jobs::narrative::release(clock,stories);
            auto& row=stories.row[story];
            jobs::narrative::storyResult(clock,story,STORY_LOST);
            row.phase=STORY_LOST;
            row.finished=jobs::today(clock)+1;
        }
    }
};
inline void layout(shuttle::Sortie& ride,field::Board& b,const world::Clock& clock){
    const auto& stories=clock.jobs.stories;
    const int kind=stories.stage(stories.active());
    if(jobs::narrative::convoy::field(kind))ride.deadline=jobs::narrative::convoy::deadline(kind);
    else if(jobs::narrative::relief::field(kind)){
        ride.deadline=kind==STORY_STAGE_RESERVE ? 9 : 12;
        ride.spare=shuttle::Sortie::locker(b,shuttle::Sortie::locker(b));
        ride.packed=jobs::narrative::relief::extra(stories.lead[stories.active()].result);
        ride.cooling=kind==STORY_STAGE_COLD;
    }else if(jobs::narrative::echo31::shuttle(kind)){
        ride.deadline=jobs::narrative::echo31::limit;
        if(kind==STORY_STAGE_PAPERS){
            ride.volume=shuttle::Sortie::locker(b);
            ride.index=shuttle::Sortie::locker(b,ride.volume);
        }
    }else ride.layout(b,clock.jobs.active);
}
inline jobs::DownloadTerms terms(const world::Clock& clock){
    if(clock.jobs.active.id>0)return clock.jobs.active;
    return Stage(clock).terms();
}
inline int token(const world::Clock& clock){
    return clock.jobs.active.id>0 ? clock.jobs.active.id : Stage(clock).token;
}
}

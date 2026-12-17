#pragma once
#include "world.h"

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
            case STORY_STAGE_ECHO:
                mission=JOB_DOWNLOAD;
                goal=route.fork();
                risk=jobs::narrative::echo::risk;
                break;
        }
    }
    bool ready(const world::Clock& clock,const orbit::Flight& ship) const {
        return kind && mission>=0 && goal>=0 && token>0 && clock.jobs.active.id<0 &&
            !clock.cluster.flying() && !clock.ground.active() && clock.pending()<0 &&
            jobs::systemOf(goal)==clock.cluster.here && jobs::localOf(goal)==world::docked(ship);
    }
    world::Meeting meeting(const world::Clock& clock) const {
        auto m=clock.contact();
        m.seed=geography::mix(clock.cluster.atlas[clock.cluster.here].map.key^
            unsigned(token)^geography::mix(0x73696700u+unsigned(kind)));
        m.location=jobs::localOf(goal);
        if(mission==JOB_DOWNLOAD){
            const auto t=terms();
            m.site=t.site;
            m.mask=(1u<<t.count)-1;
        }
        return m;
    }
    jobs::DownloadTerms terms() const {
        return {chart::station(jobs::localOf(goal)) ? DECK : SURFACE,risk};
    }
    // Called after casualties have been removed from the company. Recording
    // the capture opens the choice at the desk. A withdrawal or defeat
    // closes this dispatch once, even when some crew survived elsewhere.
    void settle(world::Clock& clock,int outcome,bool survived,int progress) const {
        if(!kind)return;
        auto& stories=clock.jobs.stories;
        const bool won=outcome==VICTORY && survived;
        if(kind==STORY_STAGE_ECHO)stories.lead[story].result=won ? progress : -1-progress;
        if(!won){
            jobs::narrative::release(clock,stories);
            auto& row=stories.row[story];
            row.phase=STORY_LOST;
            row.finished=jobs::today(clock)+1;
        }
    }
};
inline jobs::DownloadTerms terms(const world::Clock& clock){
    if(clock.jobs.active.id>0)return clock.jobs.active;
    return Stage(clock).terms();
}
inline int token(const world::Clock& clock){
    return clock.jobs.active.id>0 ? clock.jobs.active.id : Stage(clock).token;
}
}

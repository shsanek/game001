// Included inside jobs after the local relief and story predicates.
// An employer can also operate the recipient port. Credit that faction
// once, with the primary consequence, never two conflicting changes.
static reputation31::Effects jobEffects(const Clock& clock,const Order& o,int event){
    reputation31::Effects effects{};
    const int employer=reputation31::client(clock,o.client(),o.kind());
    if(event==JOB_CANCELED)effects.set(employer,REP_CANCELED);
    if(event==JOB_FAILED)effects.set(employer,REP_FAILED);
    if(event==JOB_DONATED && o.kind()==JOB_ARCHIVE){
        effects.set(employer,REP_DIVERTED);
        effects.set(reputation31::port(clock,o.target),REP_GIFT);
    }
    if(event==JOB_COMPLETED){
        const bool relief=freight::relief(clock,o);
        effects.set(employer,relief ? REP_RELIEF : REP_COMMISSION);
        if(relief)effects.set(reputation31::port(clock,o.target),REP_AID);
    }
    return effects;
}

int Board::readReputation(const Clock& clock,const roster::Company& crew,const debrief::Cargo& cargo,int id,int key) const{
    const auto& board=clock.jobs;
    const auto& ledger=board.reputation;
    if(key>=REP_SCORE && key<=REP_DAY){
        if(unsigned(id)>=FCT_COUNT)return -1;
        const auto& row=ledger.row[id];
        switch(key){
            case REP_SCORE:return row.score;
            case REP_REASON:return row.reason;
            case REP_CHANGE:return row.delta;
            case REP_DAY:return row.day;
        }
    }
    if(key>=REP_FINISH && key<=REP_DONATE){
        if(id<0 || id>=(JOB_RAID+2)*FCT_COUNT)return -1;
        const int faction=id%FCT_COUNT,kind=id/FCT_COUNT-1;
        const auto o=kind<0 ? board.active : board.offer(clock,crew,kind);
        if(o.id<0)return -1;
        constexpr int events[]={JOB_COMPLETED,JOB_CANCELED,JOB_FAILED,JOB_DONATED};
        const auto effects=jobEffects(clock,o,events[key-REP_FINISH]);
        return ledger.change(faction,effects.reason[faction]);
    }
    if(key>=REP_STORY_A && key<=REP_STORY_FAIL){
        if(unsigned(id)>=STORY_COUNT*FCT_COUNT)return -1;
        const int faction=id%FCT_COUNT,story=id/FCT_COUNT;
        if(board.stories.row[story].issuer<0 || (key==REP_STORY_C && story!=STORY_WARDS))return -1;
        constexpr int endings[]={STORY_END_A,STORY_END_B,STORY_END_C,STORY_CANCELLED,STORY_LOST};
        const auto effects=narrative::storyEffects(clock,story,endings[key-REP_STORY_A]);
        return ledger.change(faction,effects.reason[faction]);
    }
    if(key==REP_CLIENT || key==REP_ACCESS){
        if(!clock.port || unsigned(id)>JOB_RAID)return -1;
        const int uid=clock.dockUID();
        return key==REP_CLIENT ? reputation31::client(clock,uid,id) : int(reputation31::access(clock,uid,id));
    }
    if(key==REP_SHOP)return reputation31::port(clock,clock.dockUID());
    if(key==REP_TRADE)return unsigned(id)<FCT_COUNT ? reputation31::trade(ledger.score(id)) : -1;
    if(key==REP_SHIPMENT){
        if(!clock.port || unsigned(id)>=unsigned(cargo.count))return -1;
        const int owner=reputation31::port(clock,clock.dockUID());
        return ledger.change(owner,ledger.shipment(clock.tradePort(),cargo,id,owner));
    }
    if(key==REP_PEACE)return ledger.change(FCT_CHOIR,REP_PARLEY);
    if(key==REP_CLASH)return ledger.change(FCT_CHOIR,REP_ATTACK);
    if(key==REP_DEFEAT)return ledger.change(FCT_RAIDERS,REP_RAID);
    if(key==REP_PURSUIT)return ledger.pursuit();
    if(key==REP_PASSAGE)return ledger.passage();
    if(key==REP_WRONG_SIGNAL){
        const int issuer=board.stories.row[STORY_SHAFT].issuer;
        if(issuer<0)return -1;
        const int owner=factions::story(clock.cluster.atlas[issuer>>16].map,issuer,STORY_SHAFT);
        return ledger.change(owner,REP_WRONG);
    }
    if(key==REP_THRESHOLD)return reputation31::threshold;
    return -1;
}

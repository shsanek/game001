// Included in jobs::narrative. Keep the v61 word. Zero means the route
// was already signed before the distress call included a tactical sortie.
// The contract phase distinguishes a field manifest from a final receipt.
namespace convoy {
constexpr int signedCall=31,decoded=32,opened=40;
constexpr int crashLimit=12,filterLimit=12,proofLimit=8;
constexpr bool handles(int id){return id==STORY_CONVOY || id==STORY_SHAFT;}
constexpr bool loaded(int n){return n==opened+3 || n==opened+6 || n==opened+9;}
constexpr int stage(int id,int p,int result){
    if(id==STORY_CONVOY && p==STORY_LEFT && (result==signedCall || loaded(result)))return STORY_STAGE_CRASH;
    if(id==STORY_CONVOY && p==STORY_RIGHT && result==signedCall)return STORY_STAGE_FILTERS;
    if(id==STORY_SHAFT && p==STORY_LEFT && result==decoded)return STORY_STAGE_MINE;
    if(id==STORY_SHAFT && p==STORY_RIGHT && result==signedCall)return STORY_STAGE_PROOF;
    return STORY_NO_STAGE;
}
constexpr bool field(int kind){
    return kind==STORY_STAGE_CRASH || kind==STORY_STAGE_FILTERS || kind==STORY_STAGE_MINE || kind==STORY_STAGE_PROOF;
}
constexpr int maximum(int id,bool second){
    return id==STORY_CONVOY ? (second ? 5 : 9) : (second ? 1 : 6);
}
constexpr int deadline(int kind){
    return kind==STORY_STAGE_CRASH ? crashLimit : kind==STORY_STAGE_FILTERS ? filterLimit : proofLimit;
}
// Negative values remember which rescue or shipment was lost. Positive
// counts in the second branch start at 11 so the journal survives a loss
// on the way home, even when the branch phase is no longer available.
static bool valid(int id,const Story& row,const Lead& lead){
    const int p=row.phase,n=lead.result;
    if(!n)return true;
    if(!lead.source || p==STORY_NEW)return false;
    const bool closed=p==STORY_CANCELLED || p==STORY_LOST;
    if(n==signedCall)return closed || p==STORY_FORK || p==STORY_LEFT || p==STORY_RIGHT ||
        (id==STORY_SHAFT && p==STORY_WRONG);
    if(n==decoded)return id==STORY_SHAFT && (p==STORY_LEFT || closed);
    if(loaded(n))return id==STORY_CONVOY && p==STORY_LEFT;
    if(n<0)return p==STORY_LOST && (n==-1 || n==-2);
    const bool second=n>10;
    const int count=n-(second ? 10 : 0);
    if(count<=0 || count>maximum(id,second) || (id==STORY_CONVOY && !second && count%3))return false;
    if(closed)return true;
    if(right(p)!=second)return false;
    return paid(p) || (id==STORY_CONVOY ? p==STORY_HOME_A || p==STORY_HOME_B :
                                             p==STORY_LEFT || p==STORY_RIGHT);
}
static OutcomeTerms payment(int id,int p,int result){
    auto fee=prize(id,p);
    if(!handles(id) || result<=0 || result>=signedCall || !fee.credits)return fee;
    const int n=result%10,full=maximum(id,right(p));
    fee.credits=fee.credits*n/full;
    fee.relation=fee.relation*n/full;
    fee.fame=fee.fame*n/full;
    return fee;
}
static bool filters(const Clock& clock){
    const auto& s=clock.jobs.stories;
    return !clock.ground.active() && s.band>=0 && s.band==clock.pending() &&
        s.stage(STORY_CONVOY)==STORY_STAGE_FILTERS && systemOf(s.row[STORY_CONVOY].issuer)==clock.cluster.here;
}
static world::Meeting deck(const Clock& clock){
    auto m=clock.contact();
    m.site=DECK;
    m.location=101+m.group+100*clock.cluster.here;
    return m;
}
}

// These markers live in the optional v61 lead word. In particular 0 and
// 3 still belong to contracts signed before the second studio sortie.
namespace echo31 {
constexpr int signedOrder=31,master=32,broadcast=33,exported=34;
constexpr int silence=-4,tapeLost=-7;
constexpr int indexed=41,original=42,copy=43,missing=-8;
constexpr int limit=11;
constexpr bool handles(int id){return id==STORY_ECHO || id==STORY_DEBT;}
constexpr bool shuttle(int kind){return kind==STORY_STAGE_TAPE || kind==STORY_STAGE_PAPERS;}
constexpr int stage(int id,int p,int result){
    if(id==STORY_DEBT && p==STORY_SCAN && (result==signedOrder || result==indexed))return STORY_STAGE_PAPERS;
    if(id==STORY_ECHO){
        if(p==STORY_FORK && result==signedOrder)return STORY_STAGE_ECHO;
        if(p==STORY_LEFT && result==master)return STORY_STAGE_AIR;
        if(p==STORY_RIGHT && result==master)return STORY_STAGE_TAPE;
    }
    return STORY_NO_STAGE;
}
constexpr bool interrupted(int n){return n<=silence && n>tapeLost;}
constexpr int percent(int n){
    return interrupted(n) ? (silence-n)*100/echo::rounds : n==broadcast ? 100 :
           n==master || n==signedOrder ? 0 : -1;
}
constexpr int fame(int n){return interrupted(n) ? (silence-n)*4 : 0;}
// A traded ship requires the yard's transfer receipt as well. The original
// buyer follows the serial history even after returning to the same model.
static int deadline(const Clock& clock){return clock.hull.trades.count() ? 5 : 6;}
constexpr int proof(int n){
    return n==original ? 2 : n==copy ? 1 : n==indexed ? 0 : n==signedOrder ? -1 : -2;
}
static bool valid(int id,const Story& scene,const Lead& lead){
    const int n=lead.result,p=scene.phase;
    if(!n || (id==STORY_ECHO && n>=-echo::rounds && n<=echo::rounds))
        return id==STORY_DEBT ? !n : echo::valid(scene,lead);
    if(!lead.source || p==STORY_NEW)return false;
    const bool ended=p==STORY_LOST || p==STORY_CANCELLED;
    if(n==signedOrder)return ended || p==STORY_SCAN || (id==STORY_ECHO && p==STORY_FORK);
    if(id==STORY_DEBT){
        if(n==indexed)return p==STORY_SCAN;
        if(n==missing)return p==STORY_LOST;
        if(n==original || n==copy)return ended || p==STORY_FORK || p==STORY_RIGHT ||
            p==STORY_END_B || (n==original && (p==STORY_LEFT || p==STORY_END_A));
        return false;
    }
    if(interrupted(n) || n==tapeLost)return p==STORY_LOST;
    if(n==master)return ended || p==STORY_FORK || p==STORY_LEFT || p==STORY_RIGHT;
    if(n==broadcast)return ended || p==STORY_LEFT || p==STORY_END_A;
    if(n==exported)return ended || p==STORY_RIGHT || p==STORY_END_B;
    return false;
}
static void settle(Clock& clock,int id,int kind,bool won,int progress,int round){
    auto& result=clock.jobs.stories.lead[id].result;
    if(kind==STORY_STAGE_ECHO){
        if(!won)result=-1-progress;
        else result=result==signedOrder ? master : progress;
    }else if(kind==STORY_STAGE_AIR){
        result=won ? broadcast : silence-progress;
        clock.jobs.renown+=fame(result);
    }else if(kind==STORY_STAGE_TAPE)result=won ? exported : tapeLost;
    else if(kind==STORY_STAGE_PAPERS){
        result=won ? (round<=deadline(clock) ? original : copy) : missing;
        if(won)clock.jobs.stories.row[id].phase=STORY_FORK;
    }
}
}

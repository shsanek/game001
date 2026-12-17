// Included in jobs::narrative. A previously signed v41/v54 agreement
// keeps its original objective. A new customer requires the master tape.
namespace echo {
constexpr int risk=1,rounds=2+risk;
static bool required(const Story& scene,const Lead& lead){
    return scene.phase==STORY_FORK && lead.source && !lead.result;
}
static bool valid(const Story& scene,const Lead& lead){
    if(!lead.source)return lead.result==0;
    if(lead.result<0)return scene.phase==STORY_LOST && lead.result>=-rounds;
    if(lead.result==0)return scene.phase<=STORY_FORK || scene.phase==STORY_LOST || scene.phase==STORY_CANCELLED;
    return lead.result==rounds && scene.phase>=STORY_FORK;
}
}

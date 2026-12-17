// One dispatch may reveal a single follow-up. The same predicate drives
// the field report, the return to the desk, and the actual receipt. No new
// offer exists until the signed commission has been paid in full.
namespace followup {
static bool matches(const Clock& clock,int kind,int id){
    switch(kind){
        case JOB_HUNT:return id==STORY_CONVOY;
        case JOB_DOWNLOAD:return id==STORY_ECHO;
        case JOB_SHUTTLE:return id==STORY_WARDS;
        case JOB_SHIFT:return id==STORY_SHAFT;
        case JOB_SALVAGE:return id==STORY_DEBT;
        case JOB_URBAN:return id==STORY_SHAFT && clock.jobs.rescued;
        // Pre-pressure campaigns have no local tactical postings. After
        // the first lead a subsequent shipment or archive can provide a
        // different clue. Keep their original job and economy rules.
        case JOB_DELIVERY:return id==STORY_SALT || (!clock.bank.pressure && id==STORY_WARDS);
        // Old rescues also exhaust the one-use factory job. A later
        // archive can still reveal the mine dispatch in those campaigns.
        case JOB_ARCHIVE:return id==STORY_DEBT || (id==STORY_ECHO && !clock.bank.pressure) ||
            (id==STORY_SHAFT && (!clock.bank.pressure || clock.jobs.rescued));
        default:return false;
    }
}
static int candidate(const Clock& clock){
    const auto& board=clock.jobs;
    const auto& o=board.active;
    if(o.id<=0)return -1;
    // The clinic needs an operating ward and a second settlement.
    const int issuer=o.goal();
    constexpr int priority[]={STORY_CONVOY,STORY_SALT,STORY_DEBT,STORY_ECHO,STORY_SHAFT,STORY_WARDS};
    for(int id:priority){
        if(!matches(clock,o.kind(),id) || board.stories.row[id].phase!=STORY_NEW ||
           board.stories.lead[id].source)continue;
        if(id==STORY_WARDS && clock.bank.pressure &&
           war28::port(clock.cluster.atlas[systemOf(issuer)].map,issuer).state==WAR_DEVASTATED)continue;
        return id;
    }
    return -1;
}
static bool offered(const Clock& clock,int id){
    const auto& board=clock.jobs;
    const auto& scene=board.stories.row[id];
    return scene.phase==STORY_NEW && board.stories.lead[id].source && scene.issuer==clock.dockUID() &&
        board.active.id<0 && board.stories.active()<0 && clock.port && !clock.dialogue && clock.pending()<0;
}
static bool valid(const Clock& clock,int id){
    const auto& board=clock.jobs;
    const auto& s=board.stories.row[id];
    const auto& lead=board.stories.lead[id];
    if(!lead.source)return !lead.day && !lead.result;
    if(lead.source<1 || lead.day<=date(lead.source) || lead.day>today(clock)+1 ||
       (s.started && s.started<lead.day) || board.active.id==lead.source)return false;
    const int kind=category(lead.source),from=ground::identity(source(lead.source));
    if(!matches(clock,kind,id) || (sortie(kind) && !clock.bank.pressure) ||
       (kind==JOB_SHIFT && lead.source!=board.rescued))return false;
    if(kind==JOB_DELIVERY){
        if(systemOf(from)!=systemOf(s.issuer) || from==s.issuer ||
           ground::satellite(from)!=ground::satellite(s.issuer) ||
           (ground::satellite(from) && (ground::parent(from)!=ground::parent(s.issuer) ||
                                      !clock.ground.visited(from))))return false;
    }else if(from!=s.issuer)return false;
    for(int j=0;j<id;j++)if(board.stories.lead[j].source==lead.source)return false;
    // An old receipt outlives the circular log. Check it against the most
    // recent event of this order for as long as that event is retained.
    for(int j=0;j<board.count;j++)if(board.log[j].id==lead.source)
        return board.log[j].event==JOB_COMPLETED && board.log[j].day==lead.day;
    return board.count==history && board.log[board.count-1].day>=lead.day;
}
}

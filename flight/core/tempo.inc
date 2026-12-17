// Look ahead on a private copy, using only the currently surveyed area.
// Never generate a new discovery, roll or morale check while hovering.
struct Footfall {
    int left = -1;
    TurnOption next{-1,-1};
    int reactor = -1;
};
Footfall arrival{};
Footfall projectArrival(int actor) {
    Footfall result{};
    if (actor<0 || actor>=field::crew || automatic() || !preview.affordable) return result;
    auto seen = board;
    if (seen.wide()) seen.conceal();
    auto turn = schedule;
    const int alarm = exposureStep(preview);
    for (int step=1;step<=preview.steps;++step) {
        const auto cost = preview.costs[step];
        if (!turn.spend(actor,cost.ap,cost.fatigue)) return {};
        const int from=seen.positions[actor], to=preview.cells[step];
        if (cost.threats && result.reactor<0) {
            int ids[field::maxContacts];
            if (movement::controllers(seen,actor,from,movement::dockControl,ids)) result.reactor=ids[0];
        }
        seen.tiles[from].occupant=-1;
        seen.positions[actor]=to;
        seen.tiles[to].occupant=actor;
        if (alarm==step) break;
    }
    result.left=turn.people[actor].ap;
    // Misses can exhaust the mover. A hit can stop or incapacitate them.
    // In either case give the conditional budget, never promise an action.
    if (result.reactor>=0) return result;
    for (int id=field::crew;id<seen.extent;++id) {
        const int to=seen.positions[id];
        if (to>=0) seen.tiles[to].visible=seen.visibleTo(CREW,to);
    }
    for (int to:seen.panel)
        if (to>=0 && seen.tiles[to].visible) seen.tiles[to].visible=seen.visibleTo(CREW,to);
    for (int to:seen.fixtureCell)
        if (to>=0 && seen.tiles[to].visible) seen.tiles[to].visible=seen.visibleTo(CREW,to);
    if(game.rescue.active() && !withdrawing){
        auto projection=game.rescue;
        projection.follow(seen,preview,seen.positions[actor],game.sequence+1);
        const int action=projection.action(seen,turn);
        if(action!=JOB_NONE){
            result.next={JOB_ORDER,action};
            return result;
        }
    }
    result.next=suggestOption(seen,turn,true);
    return result;
}

// One voluntary rally, one round. The leader's ordinary MOVE sets the
// destination. A follower can approach only through visible cells on the
// same floor, using an ordinary route the player could order by hand.
int gatherCell(int goal) {
    const int actor=schedule.active();
    if (!estateBattle() || chartPreview || !game.watch.quiet(board) || actor<0 ||
        automatic() || !board.validCell(goal) || !board.tiles[goal].visible ||
        unsigned(board.tiles[goal].occupant)>=field::crew) return -1;
    for (int id=field::crew;id<board.extent;++id)
        if (board.positions[id]>=0 && !board.hidden(id)) return -1;
    const int from=board.positions[actor];
    if (board.storey(from)!=board.storey(goal)) return -1;

    // Breadth first from the rally point, ignoring the squad for this
    // distance only. This avoids converging through walls or a closed gate.
    int depth[field::capacity]{}, queue[field::capacity], count=1;
    queue[0]=goal;
    depth[goal]=1;
    for (int i=0;i<count;++i) {
        const int id=queue[i];
        for (int d=0;d<6;++d) {
            const int to=board.adjacent(id,d);
            if (to<0 || depth[to] || !board.tiles[to].visible || board.tiles[to].cover!=OPEN ||
                !board.inContact(id,to)) continue;
            depth[to]=depth[id]+1;
            queue[count++]=to;
        }
    }
    if (depth[from]<=2) return -1;
    auto seen=board;
    seen.conceal();
    const movement::detail::Routes routes(seen,actor);
    movement::Path path{};
    int best=-1;
    movement::Cost cost{};
    for (int i=1;i<count;++i) {
        const int to=queue[i];
        if (depth[to]>=depth[from] || (best>=0 && depth[to]>depth[best])) break;
        if (2*seen.distance(from,to)>schedule.people[actor].ap ||
            !crewPath(path,seen,actor,to,&routes) || path.costs[0].threats) continue;
        bool clear=true;
        for (int j=1;j<=path.steps;++j) if (!depth[path.cells[j]]) clear=false;
        if (clear && (best<0 || movement::detail::cheaper(path.costs[0],cost))) {
            best=to;
            cost=path.costs[0];
        }
    }
    return best;
}

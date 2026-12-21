// The two rescue teams share the shuttle and gallery mechanics, but the
// size of each party depends on decisions made on the actual field.
namespace convoy31 {
namespace dispatch=jobs::narrative::convoy;
int stage(){
    return (game.pickup.active() || game.rescue.active()) ?
        travel.jobs.stories.stage(travel.jobs.stories.active()) : STORY_NO_STAGE;
}
int load(int kind){
    if(kind==STORY_STAGE_PROOF)return 1;
    const auto fit=[](int id){
        return unsigned(id)<field::crew && board.positions[id]>=0 &&
            board.spirit[id]!=FLEEING && !schedule.people[id].stunned;
    };
    if(kind==STORY_STAGE_CRASH){
        // Three sealed pods. One rescuer can open one of them before
        // the fires spread. The beacon can change hands after that.
        const int result=travel.jobs.stories.lead[STORY_CONVOY].result;
        int pods=0;
        if(dispatch::loaded(result)){
            pods=(result-dispatch::opened)/3;
            const int present=__builtin_popcount(shuttle::Sortie::manifest(board,false));
            if(pods>present)pods=present;
        }
        else for(int i=0;i<field::crew && pods<3;i++)
            if(fit(i) && board.distance(board.positions[i],game.pickup.crate)<=1)++pods;
        return 3*pods;
    }
    if(kind==STORY_STAGE_FILTERS){
        // The pierced housing leaks while the crew returns to the lock.
        // A working cartridge remains in the core until the ship leaves.
        return schedule.round<=4 ? 5 : schedule.round<=6 ? 4 :
            schedule.round<=8 ? 3 : schedule.round<=10 ? 2 : 1;
    }
    if(kind==STORY_STAGE_MINE){
        // While one escort walks the gallery a second crew member can
        // keep the ventilator on by holding the original switch below.
        const bool fan=fit(board.tiles[game.rescue.lower(board)].occupant);
        const int exposure=(schedule.round>6)+(schedule.round>9)+(schedule.round>12);
        return (fan ? 6 : 4)-exposure;
    }
    return game.raid.progress;
}
void openPods(){
    if(stage()!=STORY_STAGE_CRASH)return;
    auto& count=travel.jobs.stories.lead[STORY_CONVOY].result;
    if(count==dispatch::signedCall)count=dispatch::opened+load(STORY_STAGE_CRASH);
}
}

// One report survives the return to orbit and a later refit. It never
// issues a second reward, and the active board remains the sole owner
// of the manifest if the ships dock.
struct Engagement {
    int result=0,day=0,enemy=-1,before=0,after=0,worn=0,loot=-1,lost=0,repair=0;
    static constexpr int words=9;
    template<class V> void fields(V v){
        v(result);v(day);v(enemy);v(before);v(after);v(worn);v(loot);v(lost);v(repair);
    }
    bool valid(unsigned days) const {
        return result>=NAV_VICTORY && result<=NAV_DRAW && day>0 && unsigned(day)<=days &&
            unsigned(enemy)<NAV_HULLS && before>0 && before<=100 && unsigned(after)<=unsigned(before) &&
            (result==NAV_DRAW || (result==NAV_DEFEAT)==!after) && unsigned(worn)<=PW_SLOTS &&
            (loot==-1 || (result==NAV_VICTORY && gear::known(loot) && loot!=EMPTY_GEAR)) &&
            unsigned(lost)<=2 && !(lost && result==NAV_BOARDED) && unsigned(repair)<=10000;
    }
};
Engagement recent{};
bool engaged(){return worldActive && mode==COMPANY && travel.cluster.enabled && naval31::result()!=NAV_IDLE;}
naval31::Contact meetingAt(const world::Clock& clock){
    const auto& hull=clock.hull;
    return {clock.contact().seed,unsigned(hull.trades.count()),clock.opponentHull(),
            hull.defending,hull.integrity,hull.armory.rig};
}
bool orbitalContact(const world::Clock& clock,const orbit::Flight& ship){
    if(!clock.cluster.enabled || clock.ground.active() || clock.cluster.flying() ||
       clock.pending()<0 || !clock.hull.integrity || world::docked(ship)>=0 || approach::meeting(clock).site!=DECK)return false;
    return !clock.irtContact() || clock.cluster.local[clock.cluster.here].fleet.boarding();
}
bool canEngage(){return canDepart() && !travel.held() && !engaged() && orbitalContact(travel,orbit::state);}
bool underAttack(){return travel.hull.defending && !travel.irtContact() && canEngage();}
int objectiveAtContact(){
    if(travel.ground.active() || travel.pending()<0)return 0;
    const int id=travel.cluster.fleet().band[travel.pending()].contract;
    return id<0 ? 0 : id ? 1 : 2; // hunt beacon, convoy filters
}
double readEngagement(int key){
    switch(key){
        case EN_CAN_FIGHT:return canEngage();
        case EN_RESULT:return engaged() ? naval31::result() : NAV_IDLE;
        case EN_RIVAL:return travel.opponentHull();
        case EN_OBJECTIVE:return objectiveAtContact();
        case EN_DISTANCE:return canEngage() ? naval31::range(travel.contact().seed) : -1;
        case EN_LAST_RESULT:return recent.result;
        case EN_LAST_DAY:return recent.day;
        case EN_LAST_ENEMY:return recent.enemy;
        case EN_LAST_BEFORE:return recent.before;
        case EN_LAST_AFTER:return recent.after;
        case EN_LAST_WORN:return recent.worn;
        case EN_LAST_LOOT:return recent.loot;
        case EN_LAST_LOST:return recent.lost;
        case EN_LAST_REPAIR:return recent.repair;
    }
    return -1;
}
int boardContact(){
    if(travel.held() || travel.pending()<0 || (travel.irtContact() && !travel.cluster.fleet().boarding()) || !canDepart())return 0;
    if(convoy31::dispatch::filters(travel)){
        const auto hold=convoy31::dispatch::deck(travel);
        return encounter(hold.seed,hold.site,hold.location,true,false,hold.mask,true,nullptr,
                         false,approach::STANDARD,JOB_HUNT,-1);
    }
    const auto group=approach::meeting(travel);
    return encounter(group.seed,group.site,group.location,true,false,group.mask,travel.cluster.enabled,
                     travel.ground.active() ? &travel.ground.packs : nullptr,false,approach::start(travel,group.site),-1,-1);
}
int interceptContact(){
    if(!orbitalContact(travel,orbit::state))return boardContact();
    // A hail has already revealed both ships. Intercept is only a
    // covert option against an unaware patrol, even after reformation.
    if(!canEngage() || travel.irtContact() || travel.hull.defending)return 0;
    const auto field=hull::Cloak(travel.hull.armory.rig);
    if(!field.chance)return 0;
    // The encounter seed already commits the world, ship and contact tick.
    // No mutable RNG stream, crew order or browser state can reroll it.
    if(int(intercept::mix(travel.contact().seed ^ 0x4d543200u)%100)<field.chance)return boardContact();
    return naval31::begin(meetingAt(travel));
}
int settleEngagement(int result){
    if(!engaged() || result<=NAV_LIVE || result!=naval31::result())return 0;
    const auto contact=travel.contact();
    const int hp=naval31::remaining(),objective=objectiveAtContact();
    auto& hull=travel.hull;
    Engagement log{result,1+int(travel.ticks/world::day),travel.opponentHull(),hull.integrity,hp};
    const auto rig=naval31::fittings();
    for(int i=0;i<PW_SLOTS;++i){
        if(rig.part[i].condition<hull.armory.rig.part[i].condition)++log.worn;
        log.repair+=rig.part[i].repair(i);
    }
    if(result==NAV_BOARDED){
        // No resolution of the fleet, commission, XP or loot until the
        // open tactical battle ends. The original initiator owns the breach.
        if(!boardContact())return 0;
    }else{
        const bool killed=result==NAV_VICTORY || (result==NAV_DRAW && !hp);
        const int outcome=killed ? VICTORY : hp ? RETREATED : DEFEAT;
        if(!travel.finish(outcome,killed ? 0 : contact.mask))return 0;
        hull.defending=0;
        log.lost=objective;
        // A beacon or the convoy's cargo goes down with its carrier.
        // Never synthesize a recovered objective or pay a claim in orbit.
        travel.jobs.resolve(travel,squad,contact.group,killed && (objective || !hp) ? DEFEAT : outcome);
        if(result==NAV_VICTORY){
            // A single damaged module from the first occupied berth.
            // Use the ordinary trade counter and capacity checks for loot.
            auto host=travel.companyAt(contact.group,contact.mask);
            const int item=host.member(field::crew+__builtin_ctz(contact.mask)).module;
            auto& cargo=stores.cargo;
            auto& serial=travel.bank.next;
            debrief::Cargo::Space space{debrief::Cargo::limit-cargo.count,serial};
            if(space.take(item,true)){
                cargo.items[cargo.count++]={debrief::Cargo::make(serial++,item,true),gear::spec(item).maximum/2};
                log.loot=item;
            }
        }
    }
    hull.breaches.merge(naval31::impacts(0));
    if(result==NAV_BOARDED)game.rival=naval31::impacts(1);
    hull.integrity=hp;
    hull.armory.rig=rig;
    if(!hp){hull.faults=hull.installed;log.repair=0;}
    log.repair+=hull.repairPrice(-1)+hull.repairPrice(QUARTERS)+hull.repairPrice(INFIRMARY);
    recent=log;
    travel.course=travel.preview={};
    naval31::clear();
    return 1;
}

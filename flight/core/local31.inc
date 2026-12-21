// Port pilots plot the same approach as "К базе" followed by "Догнать"
// on the first scanner alert. Neither reading an offer nor accepting it
// advances a live ship, reserves a route or exposes a hidden position.
namespace local31 {
constexpr double maxFlight=14;
constexpr unsigned maxTicks=world::day;
static Hunt estimate(const Clock& clock,const Order& order,double signature){
    const int id=localOf(order.target),port=localOf(order.client());
    const auto& map=chart::active;
    const auto& route=map.routes[id];
    auto fleet=clock.cluster.local[map.system].fleet;
    auto& target=fleet.band[id];
    auto ship=orbit::state;
    const Point home=position(map.ports[port]);
    const double radius=chart::dockingRadius(map,port)+8;
    const auto local=[&](Point p){return distance(home,p)<=radius;};
    if(target.result || !local(route.base) || !local(target.pos) ||
       !local({ship.x,ship.z}) || distance({ship.x,ship.z},target.pos)>maxFlight ||
       ship.revision>=0xfffffffeu)return {};
    if(target.contract!=order.id && !fleet.assign(id,order.id))return {};

    const auto plot=[&](Point point){
        ship.gx=orbit::milli(point.x)/1000.;
        ship.gz=orbit::milli(point.z)/1000.;
        ship.target=-1;
        if(!orbit::moving(ship))ship.speed=0;
    };
    if(fleet.tracking!=id){
        fleet.cancel();
        if(!target.visible)plot(route.base);
    }
    ship.paused=0;
    double path=0;
    for(unsigned n=1;n<=maxTicks && n<=~0u-clock.ticks;++n){
        if(target.visible && fleet.tracking!=id){
            if(!fleet.pursue(id,ship))return {};
            plot(target.pos);
        }
        const Point start{ship.x,ship.z};
        orbit::integrate(ship,pace::system);
        const Point pos{ship.x,ship.z};
        path+=distance(start,pos);
        if(path>maxFlight || !local(pos))return {};
        const auto now=clock.ticks+n;
        const int stage=clock.bank.pressure ? intercept::wave(1+now/world::day) : 0;
        if(!(now%world::day))fleet.restock(map,true,pos,stage);
        const bool closing=clock.orbitalPursuit(fleet.tracking,ship,fleet,order);
        const bool contact=fleet.tick(ship,now,-1,stage,closing ? signature : -1,
                                      clock.jobs.reputation.pursuit(),clock.jobs.reputation.passage());
        if(!local(target.pos))return {};
        if(contact)return fleet.pending()==id ? Hunt{path,int(n)} : Hunt{};
        // A lost track, an unannounced sighting or arrival at an empty
        // base would require a new decision not covered by the quote.
        if((!target.visible && !orbit::moving(ship)) ||
           (target.visible && fleet.tracking<0 && !ship.paused))return {};
        ship.paused=0;
    }
    return {};
}
}

Hunt Board::interception(const Clock& clock,const Order& o) const{
    if(o.kind()!=JOB_HUNT || o.returning || clock.pending()>=0 || clock.ground.active() ||
       clock.cluster.flying() || systemOf(o.target)!=clock.cluster.here || pace::historical)return {};
    const int id=localOf(o.target);
    const auto& ship=orbit::state;
    const double signature=hull::Cloak(clock.hull.armory.rig).signature;
    // Repeated fields on one card all use one forecast. This derived
    // table is not saved. A delay, course or refit invalidates it.
    const int pursuit=reputation.pursuit(),passage=reputation.passage();
    auto& memo=hunts[id];
    if(memo.order!=o.id || memo.revision!=ship.revision || memo.ticks!=clock.ticks ||
       memo.signature!=signature || memo.pursuit!=pursuit || memo.passage!=passage)
        memo={o.id,ship.revision,clock.ticks,signature,pursuit,passage,local31::estimate(clock,o,signature)};
    return memo.trip;
}

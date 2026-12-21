// Local interception desk. A port covers the nearest hideout on its
// perimeter. Its identity is fixed by the chart, even when the associated
// ship is out of sight, rearming or already destroyed during the flight.
namespace base31 {
static_assert(number(~0u/world::day,towns*kinds-1)<raidOffset);
static_assert((~0u/world::day+1)*towns<=50000000);
static int nearest(const Clock& clock,int client){
    const int s=systemOf(client),port=localOf(client);
    const auto& map=clock.cluster.atlas[s].map;
    const auto origin=position(map.ports[port]);
    const double ring=chart::dockingRadius(map,port);
    double best=ring+8;
    int group=-1;
    for(int i=0;i<clock.cluster.local[s].fleet.groups();++i){
        const double d=distance(origin,map.routes[i].base);
        if(d>ring+.5 && d<best){best=d;group=i;}
    }
    return group;
}
static int rating(const chart::Chart& map,int group){
    const int size=__builtin_popcount(map.routes[group].crew);
    return size==1 ? 1 : size<=3 ? 2 : 3;
}
static Order offer(const Clock& clock,const roster::Company& crew,int client,bool scout=false){
    if(!clock.bank.pressure || pace::historical || clock.ground.active() || ground::satellite(client) ||
       !reputation31::access(clock,client,JOB_RAID))return {};
    const auto& board=clock.jobs;
    const int index=portAt(client),talks=board.posted(JOB_RAID,index);
    if(talks<0)return {};
    const int i=nearest(clock,client),s=systemOf(client),port=localOf(client);
    if(i<0)return {};
    const auto& map=clock.cluster.atlas[s].map;
    const auto& g=clock.cluster.local[s].fleet.band[i];
    // Require our own reconnaissance and the same live disruption radius
    // as the port dispatch desk. No contract can resurrect a dead patrol.
    if((scout ? (g.known || g.visible) : !g.known) || g.result!=ONGOING || g.contract!=-1 ||
       distance(position(map.ports[port]),g.pos)>chart::dockingRadius(map,port)+14)return {};
    return {raidOffset+today(clock)*towns+index+1,map.uid(FLEET,i),strength(crew),
            board.renown,talks,0,rating(map,i),0,0,true};
}
// A bearing is not a survey. Stop just inside the normal scanner radius
// on the near side, then report the discovery at the nearest hiring port.
// Course setting, sightings and possible contacts use ordinary travel.
static double scan(const Clock& clock,const roster::Company& crew,const Order& hunt,int key){
    if(clock.jobs.active.id>=0 || clock.jobs.stories.active()>=0 ||
       offer(clock,crew,hunt.client(),true).target!=hunt.target)return -1;
    const auto& ship=orbit::state;
    const auto base=chart::active.routes[localOf(hunt.target)].base;
    const auto p=offset(base,toward(base,{ship.x,ship.z}),chart::baseRadius-.5);
    return key==JOB_SCOUT ? hunt.client() : key==JOB_SCOUT_X ? p.x : p.z;
}
static int desk(const Clock& clock,const roster::Company& crew){
    const auto& ship=orbit::state;
    if(clock.jobs.active.id>=0 || clock.jobs.stories.active()>=0 || clock.port ||
       clock.ground.active() || clock.cluster.flying() || clock.pending()>=0 ||
       ship.target>=0 || orbit::moving(ship))return -1;
    const auto& map=chart::active;
    double best=1.e6;
    int issuer=-1;
    for(int n=0;n<chart::portCount;n++){
        const int uid=map.uid(TILE,n);
        const auto o=offer(clock,crew,uid);
        if(o.id<0 || distance(map.routes[localOf(o.target)].base,{ship.x,ship.z})>chart::baseRadius)continue;
        const double d=distance(position(map.ports[n]),{ship.x,ship.z});
        if(d<best){best=d;issuer=uid;}
    }
    return issuer;
}
static bool valid(const Clock& clock,const Order& o){
    if(!o.assessed || o.grade || o.assigned || o.viaPad || pace::historical ||
       ground::satellite(o.client()) || (o.talks && o.talks!=1 && o.talks!=4))return false;
    const int s=systemOf(o.client()),i=nearest(clock,o.client());
    const auto& map=clock.cluster.atlas[s].map;
    if(i<0 || o.target!=map.uid(FLEET,i) || o.risk!=rating(map,i))return false;
    const auto& g=clock.cluster.local[s].fleet.band[i];
    return g.known && g.contract==-1 && g.disabled()==bool(o.returning);
}
// Verify the physical position again on battle import. A stationary ship
// in a port, in pursuit, on a planet, or just passing the base cannot land.
static bool ready(const Clock& clock,const orbit::Flight& ship){
    const auto& o=clock.jobs.active;
    if(o.id<=0 || o.kind()!=JOB_RAID || o.returning || clock.cluster.flying() ||
       clock.ground.active() || clock.pending()>=0 || systemOf(o.target)!=clock.cluster.here ||
       clock.cluster.local[clock.cluster.here].fleet.tracking>=0 || ship.target>=0 ||
       orbit::moving(ship) || !valid(clock,o))return false;
    const auto target=clock.cluster.atlas[clock.cluster.here].map.routes[localOf(o.target)].base;
    return distance({ship.x,ship.z},target)<=.15;
}
}

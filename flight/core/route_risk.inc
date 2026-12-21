// Included inside namespace jobs after world::Clock. Estimates describe
// the direct route at departure. The port gives only a broad grade, never
// a hidden craft's position, strength, identity or next waypoint.
static int laneRisk(const Clock& clock,int system,Point from,Point to){
    const auto& map=clock.cluster.atlas[system].map;
    const auto& fleet=clock.cluster.local[system].fleet;
    const double span=distance(from,to);
    if(span<.001)return 1;
    const auto axis=toward(from,to);
    // Forecast an unopposed crossing. Patrols are copied, not advanced in
    // the world. Once spotted, pursuit, course changes and terrain can all
    // change the outcome. Bound work for free courses outside the chart.
    const double start=span>160 ? span-160 : 0;
    intercept::Group traffic[chart::routeLimit];
    for(int i=0;i<fleet.groups();++i)traffic[i]=fleet.band[i];
    int risk=1;
    double seconds=.4;
    for(double d=start;d<span;d+=1.2){
        const auto p=offset(from,axis,d);
        const bool safe=intercept::protectedOrbit(p,map);
        for(int i=0;i<fleet.groups();++i){
            auto& g=traffic[i];
            if(g.result)continue;
            const auto terrain=chart::terrain[chart::mediumAt(g.pos.x,g.pos.z,map)];
            if(clock.bank.pressure){
                // Include pursuit at the same physical range as a live
                // patrol. Contact is still approximate on this coarse path.
                const double range=g.alert(map.routes[i],terrain,true);
                g.state=!safe && distance(g.pos,p)<=range &&
                    distance(map.routes[i].base,p)<intercept::reach(map.routes[i]) ? HUNTING : PATROLLING;
            }else if(g.state==HUNTING && (safe || distance(g.pos,p)>chart::baseRadius*terrain.sight))
                g.state=PATROLLING;
            g.move(map.routes[i],p,terrain,true,1/seconds,clock.jobs.reputation.pursuit());
            if(safe || distance(map.routes[i].base,p)>intercept::reach(map.routes[i]))continue;
            const double range=distance(g.pos,p);
            if(range<=(clock.bank.pressure ? 2 : 2.9))return 3;
            if(range<6 || g.state==HUNTING)risk=2;
        }
        seconds=1.2/(7.6*chart::terrain[chart::mediumAt(p.x,p.z,map)].speed);
    }
    return risk;
}

static int surfaceRisk(const fauna::Packs& packs,globe::Vec a,globe::Vec b){
    const double radius=packs.area.radius,span=distance(a,b,radius);
    const auto tangent=globe::tangent(a,b);
    int risk=1;
    for(int i=0;i<packs.groups();++i){
        const auto& pack=packs.band(i);
        if(!pack.mask)continue;
        const auto& home=packs.homes[i];
        const auto info=fauna::traits(pack.leader(home));
        if(pack.state==GOING_HOME && home.near(pack.pos.point(),a,info.alert+1))continue;
        const auto den=home.path[0];
        // Closest point on the *short arc*, independent of longitude.
        const double t=clamp(radius*globe::angle(dot(den,tangent),dot(den,a)),0,span);
        const double range=distance(den,offset(a,tangent,radius,t),radius);
        if(range<1.6+info.chase*.48)return 3;
        if(range<info.alert+2)risk=2;
    }
    return risk;
}

int routeRisk(const Clock& clock,int uid){
    if(!clock.cluster.enabled || clock.cluster.flying() ||
       uid<0 || systemOf(uid)!=clock.cluster.here)return -1;
    const int port=ground::parent(uid);
    if(clock.ground.active() && ground::validUID(uid) && port==clock.ground.map.planet){
        const int town=ground::town(uid);
        return town<clock.ground.map.size ? surfaceRisk(clock.ground.packs,clock.ground.ship.pos,clock.ground.map.towns[town].pos) : -1;
    }
    if(unsigned(port)>=chart::portCount || uid!=chart::active.uid(TILE,port))return -1;
    const auto& ship=orbit::state;
    Point target;
    if(ship.target==port)target={ship.gx,ship.gz};
    else orbit::approach(ship,port,target.x,target.z);
    return laneRisk(clock,clock.cluster.here,{ship.x,ship.z},target);
}

static int missionRisk(const Clock& clock,const Order& o){
    if(systemOf(o.target)==clock.cluster.here){
        int grade=routeRisk(clock,o.target);
        return grade<1 ? 1 : grade;
    }
    // A stellar archive has two local approaches after arrival. There is
    // no pirate roll during the transfer itself.
    const auto approach=[&](int uid){
        const int s=systemOf(uid),n=localOf(uid);
        const auto& map=clock.cluster.atlas[s].map;
        const auto port=position(map.ports[n]);
        return laneRisk(clock,s,map.entry,offset(port,toward(port,map.entry),chart::dockingRadius(map,n)));
    };
    const int outbound=approach(o.target),back=approach(o.client());
    return outbound>back ? outbound : back;
}

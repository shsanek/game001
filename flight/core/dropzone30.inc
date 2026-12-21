// Inside jobs. Capital districts are independent of trade towns and have
// no docking, market or ascent privileges. Keep their placements stable
// across both missions, dates and saves. Never consume a campaign die.
namespace dropzone {
static globe::Vec site(const ground::Map& area,int district){
    struct Sites {
        unsigned seed=0;
        int kind=-1,ready=0;
        globe::Vec points[9]{};
    };
    static Sites cache[ground::planets]{};
    auto& pads=cache[area.serial()];
    if(pads.seed!=area.seed || pads.kind!=area.kind)pads={area.seed,area.kind};
    const auto capital=area.towns[0].pos;
    while(pads.ready<=district){
        const int n=pads.ready++;
        Stream rng{mix(area.seed^mix(n+0x53495445u))};
        const auto axis=globe::east(capital);
        const bool remote=Order::outlying(n);
        const double range=remote ? rng.range(43,68) : rng.range(24,41);
        double best=-1e9;
        // Prefer flat dry ground well outside every harbour and every
        // earlier district. Widen the search for isolated island capitals.
        for(int k=0;k<64 || (k<768 && best<0);k++){
            const double arc=k<64 ? range+rng.range(-6,6) : rng.range(17,area.radius*1.6);
            const auto turn=globe::turn(rng.range(-globe::pi,globe::pi));
            const auto p=globe::offset(capital,axis,area.radius,arc*turn.c,arc*turn.s);
            double separation=area.radius;
            for(int i=1;i<area.size;i++)separation=minimum(separation,globe::norm(p-area.towns[i].pos)*area.radius);
            for(int i=0;i<n;i++)separation=minimum(separation,globe::norm(p-pads.points[i])*area.radius);
            if(separation<10)continue;
            const double h=area.height(p);
            if(h<.24)continue;
            double slope=0;
            const auto east=globe::east(p);
            for(int j=0;j<4;j++){
                auto q=globe::offset(p,east,area.radius,(j==0)-(j==1),(j==2)-(j==3));
                slope+=__builtin_fabs(area.height(q)-h);
            }
            const double fit=14-slope*2-__builtin_fabs(h-1)-__builtin_fabs(arc-range)*.13;
            if(fit>best){best=fit;pads.points[n]=p;}
        }
        // Last resort for an all-water belt. The renderer raises a quay.
        if(!globe::canonical(pads.points[n])){
            for(int k=0;k<256;k++){
                const auto p=ground::sample(rng);
                double gap=area.radius;
                for(int i=0;i<area.size;i++)gap=minimum(gap,globe::norm(p-area.towns[i].pos)*area.radius);
                for(int i=0;i<n;i++)gap=minimum(gap,globe::norm(p-pads.points[i])*area.radius);
                if(gap>best){best=gap;pads.points[n]=p;}
            }
        }
    }
    return pads.points[district];
}
static bool local(const Clock& clock,const Order& o){
    return clock.ground.active() && clock.ground.map.id(0)==o.client();
}
static bool arrived(const Clock& clock,const Order& o){
    const auto& g=clock.ground;
    return local(clock,o) && !g.ship.moving() && g.ship.target<0 && g.packs.tracking<0 &&
        clock.pending()<0 && globe::distance(g.ship.pos,site(g.map,o.district()),g.map.radius)<=.9;
}
// A battle save omits transient UI holds. Verify the same physical
// location on import as on launch, using the candidate orbital anchor.
static bool ready(const Clock& clock,const orbit::Flight& ship,int kind){
    const auto& o=clock.jobs.active;
    if(o.id<=0 || o.kind()!=kind || o.returning || clock.cluster.flying() || clock.pending()>=0 ||
       systemOf(o.client())!=clock.cluster.here || localOf(o.client())!=world::docked(ship))return false;
    return o.viaPad ? arrived(clock,o) : !clock.ground.active();
}
static double forecast(const Clock& clock,int client,int district,bool returning,int key){
    const auto& area=ground::generate(clock.cluster.atlas[systemOf(client)].map,localOf(client));
    auto pilot=clock.ground.ship;
    const bool here=clock.ground.active() && clock.ground.map.id(0)==client;
    if(!here)pilot.enter(area);
    const auto goal=returning ? area.towns[0].pos : site(area,district);
    if(key==JOB_PAD_RISK){
        if(here)return surfaceRisk(clock.ground.packs,pilot.pos,goal);
        auto packs=clock.ground.packs;
        packs.enter(area);
        return surfaceRisk(packs,pilot.pos,goal);
    }
    if(!returning && here && !pilot.moving() && pilot.target<0 && clock.ground.packs.tracking<0 &&
       clock.pending()<0 && globe::distance(pilot.pos,goal,area.radius)<=.9)return 0;
    if(key==JOB_PAD_DISTANCE)return globe::distance(pilot.pos,goal,area.radius);
    // Reproduce the public COURSE precision, starting at the capital on
    // descent or from the current heading and speed during local flight.
    auto round=[](double x){return int(__builtin_floor(x*1.e6+.5));};
    if(returning)pilot.plot(area,SELECT,0,0,0);
    else pilot.plot(area,COURSE,round(goal.x),round(goal.y),round(goal.z));
    int ticks=0;
    while(pilot.moving() && ticks<2*int(world::day)){pilot.tick();ticks++;}
    return pilot.moving() ? -1 : ticks;
}
static double forecast(const Clock& clock,const Order& o,int key){
    return o.viaPad ? forecast(clock,o.client(),o.district(),o.returning,key) : -1;
}
}
int padRisk(const Clock& clock){
    const auto& o=clock.jobs.active;
    const auto& g=clock.ground;
    if(o.returning || !dropzone::local(clock,o) || g.packs.tracking>=0 ||
       globe::distance(g.ship.goal,dropzone::site(g.map,o.district()),g.map.radius)>.9)return -1;
    return surfaceRisk(g.packs,g.ship.pos,g.ship.goal);
}

// Included in ground::Layer. Import the original compact chart without
// preserving a second simulation. Validate the old coordinates before
// projecting each territory onto its new den's tangent plane.
template<class V> bool migrate(V read,const galaxy::Cluster& cluster){
    using chart::Point;
    read(map.planet);
    if(map.planet!=-1 && !body(map.planet))return false;
    Point position{},goal{},heading{};
    auto unpackPoint=[&](Point& p){real(p.x,read);real(p.z,read);};
    unpackPoint(position);unpackPoint(goal);unpackPoint(heading);
    real(ship.speed,read);read(ship.target);
    auto inside=[](Point p){return __builtin_fabs(p.x)<=42 && __builtin_fabs(p.z)<=42;};
    if(!inside(position) || !inside(goal) ||
       !(__builtin_fabs(intercept::distance({},heading)-1)<1e-8) ||
       !(ship.speed>=0 && ship.speed<=Flight::cruise) || ship.target< -1 || ship.target>3)return false;
    const bool stopped=position.x==goal.x && position.z==goal.z;
    if((stopped && ship.speed) || (!active() &&
       (!stopped || position.x || position.z || heading.x!=1 || heading.z || ship.target!=-1)))return false;
    for(auto& mask:visits){read(mask);if(mask>>4)return false;}
    read(packs.contact);read(packs.tracking);read(packs.stamp);
    if(packs.contact< -1 || packs.contact>=fauna::count ||
       packs.tracking< -1 || packs.tracking>=fauna::count)return false;
    if(active()){
        map=generate(cluster.atlas[cluster.here].map,map.planet);
        if(!visits[map.serial()])return false;
    }
    for(int n=0;n<planets;++n){
        auto& bands=packs.local[n];
        if(!visits[n]){
            for(int i=0;i<fauna::count*5;++i){
                unsigned word=0;read(word);if(word)return false;
            }
            continue;
        }
        auto planet=generate(cluster.atlas[n/perSystem].map,bodies[n%perSystem]);
        const District old(planet,planet.towns[0].variant);
        const auto* homes=fauna::territories(planet);
        const bool current=active() && n==map.serial();
        auto project=[&](Point p,Point anchor,Vec origin){
            return offset(origin,globe::east(origin),planet.radius,p.x-anchor.x,p.z-anchor.z);
        };
        Vec base=planet.towns[0].pos;
        Point anchor=old.pos[0];
        if(current){
            for(int j=1;j<4;++j){
                if(intercept::distance(position,old.pos[j])<intercept::distance(position,anchor)){
                    anchor=old.pos[j];base=planet.towns[j].pos;
                }
            }
            if(ship.target>=0 && intercept::distance(old.pos[ship.target],goal)!=0)return false;
        }
        for(int i=0;i<fauna::count;++i){
            auto& b=bands[i];
            auto unpack=[&](){
                int x=0,z=0;read(x);read(z);
                return Point{x/100000.,z/100000.};
            };
            const auto p=unpack(),f=unpack();
            unsigned flags=0;read(flags);
            b.mask=flags&63;b.leg=(flags>>6)&3;b.state=(flags>>8)&3;b.result=int(flags>>10);
            const auto den=old.den(planet.seed,i);
            if(!inside(p) || !inside(f) || intercept::distance(p,f)>2 ||
               intercept::distance(p,den)>14)return false;
            b.pos.place(project(p,den,homes[i].path[0]));
            b.foot.place(project(f,den,homes[i].path[0]));
            if(!current)continue;
            if(packs.tracking==i && intercept::distance(goal,p)!=0)return false;
            if(packs.contact==i){
                if(intercept::distance(position,p)>fauna::bump)return false;
                for(int j=0;j<4;++j)
                    if(intercept::distance(position,old.pos[j])<=planet.towns[j].radius+1.6)return false;
                anchor=p;base=b.pos.point();
            }
        }
        if(!current)continue;
        // A pending encounter must remain at contact distance even after
        // quantization. Port-bound courses always end at the exact new pad.
        ship.pos=project(position,anchor,base);
        if(packs.contact>=0 && !homes[packs.contact].near(base,ship.pos,fauna::bump))
            ship.pos=offset(base,tangent(base,ship.pos),planet.radius,fauna::bump-1e-8);
        if(ship.target>=0)ship.goal=map.towns[ship.target].pos;
        else if(packs.tracking>=0)ship.goal=bands[packs.tracking].pos.point();
        else ship.goal=stopped ? ship.pos : project(goal,anchor,base);
        if(stopped && ship.target>=0)ship.pos=ship.goal;
        const Vec east=globe::east(base);
        const Vec h=east*heading.x+cross(base,east)*heading.z;
        ship.heading=normalized(h-(base+ship.pos)*(dot(h,ship.pos)/(1+dot(base,ship.pos))));
    }
    return true;
}

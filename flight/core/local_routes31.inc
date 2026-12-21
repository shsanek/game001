inline bool capitalWarehouse(const Chart& map){return !(map.variant[0]>>19&3);}

// The first scout watches a flank of the capital, well clear of the
// arrival corridor. A launch from the berth can cross the patrol in a
// few hours. Keep its hideout and the entire circuit on the same side.
inline void approaches(Chart& map){
    const auto port=position(map.ports[0]);
    const auto axis=toward(port,map.entry);
    const double r=chart::dockingRadius(map,0);
    const bool warehouse=capitalWarehouse(map);
    double best=-1.e6;
    for(int side=-1;side<=1;side+=2){
        const double height=warehouse ? r+.9 : r+2.6;
        const double flank=side*8;
        const auto base=offset(port,axis,__builtin_sqrt(height*height-flank*flank),flank);
        const auto watch=offset(port,axis,r+.65,side*8.5);
        const auto turn=offset(port,axis,r-.6,side*6.6);
        // Prefer a free orbital arc near an outgoing lane. Leave room
        // for independent traffic and the Irt radio beacons.
        double gap=distance({},watch)-starClearance;
        for(int p=1;p<chart::portCount;p++)
            gap=minimum(gap,clearance(position(map.ports[p]),base,watch)-chart::dockingRadius(map,p));
        for(int k=1;k<chart::vessels;k++){
            const auto& route=map.routes[k];
            gap=minimum(gap,clearance(route.base,base,watch)-6);
            gap=minimum(gap,clearance(route.watch,base,watch)-6);
            if(k>=chart::routeLimit)
                gap=minimum(gap,clearance(turn,map.entry,route.base)-5);
        }
        double lane=12;
        for(int k=0;k<map.laneCount;k++){
            auto edge=map.lanes[k];
            if(edge.a==0)lane=minimum(lane,clearance(watch,port,position(map.ports[edge.b])));
        }
        const double score=minimum(gap,3)-.2*lane;
        if(score>best){
            best=score;
            map.routes[0]={base,watch,turn,1,{},10};
        }
    }
    // The pair in the third planetary port watches the first stretch
    // of a local lane, instead of travelling out to the middle of it.
    auto& pair=map.routes[1];
    const auto centre=position(map.ports[3]);
    const auto dir=toward(centre,pair.base);
    double adjacent=1.e6;
    for(int k=0;k<map.laneCount;k++){
        const auto edge=map.lanes[k];
        if(edge.a!=3 && edge.b!=3)continue;
        const auto next=position(map.ports[edge.a==3 ? edge.b : edge.a]);
        const auto point=offset(centre,toward(centre,next),chart::dockingRadius(map,3)+4);
        const double d=distance(point,pair.base);
        if(d<adjacent && clearance(point,map.entry,port)>10){
            pair.watch=point;
            adjacent=d;
        }
    }
    pair.turn=offset(pair.base,dir,2,2);
    if(adjacent>8)pair.watch=offset(pair.base,dir,3,-2);
    pair.crossing=offset(pair.watch,dir,1.5);
    pair.leash=12;
}

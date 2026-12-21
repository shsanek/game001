// Details are bound to surveyed footprints. A full-size launch only
// appears once the entire cradle has been found. Zoom can simplify a
// fitting, but never invent hull equipment on an empty hex.
static Color deckPlate(const SiteCell& a){
    switch(a.zone){
        case BAY_HANGAR:return 0x4e5e68;
        case BAY_FREIGHT:return 0x77614e;
        case BAY_DRIVE:case BAY_CORE:return 0x42495b;
        case BAY_BATTERY:return 0x674246;
        case BAY_BRIDGE:return 0x406474;
        case BAY_CABINS:case BAY_BUNKS:return 0x705048;
        case BAY_SICKBAY:case BAY_MEDICAL:return 0x52847e;
        case BAY_KEEL:return 0x303d50;
        case BAY_HATCH:return 0x834c38;
        default:return 0x495567;
    }
}
static void gantry(int);
static void furniture(int,unsigned);
static void launch(int id){
    const SiteCell& a=map[id];
    // Two thruster bells and their common landing cradle. Positive X
    // faces inboard. The pilot sees the sleeve over the short prow.
    int n=1;
    auto same=[&](int i){return part(i,LOT_MACHINE)&&map[i].zone==a.zone;};
    if(same(a.to[3]))return;
    for(int p=a.to[0];same(p);p=map[p].to[0])++n;
    origin(a.p.x+.5f*pitch*(n-1),a.p.y,a.p.z);
    const bool cargo=model==DECK_ARGOS || model==DECK_STATION;
    if(n<3){
        if(lights)return;
        // The known length of rail and its tie-downs can be shown
        // before the survey resolves the rest of the launch.
        for(int d=-1;d<=1;d+=2){
            slab(0,d*.46f,.171f,pitch*n-.17f,.283f,.313f,steel);
            slab(0,d*.46f,.489f,pitch*n-.61f,.247f,.418f,seal);
        }
        slab(0,0,.62f,pitch*n-.26f,1.14f,.649f,cargo?0x87644a:0x5c6e7c);
        hazard(0,0,.952f,pitch*n-.41f,.194f);
        return;
    }
    const bool low=cut({a.p.x+pitch,a.p.y,0},{1,0,0},2.4f,.78f,2.1f,false);
    if(lights){
        if(room(1))for(int d=-1;d<=1;d+=2)halo(2.17f,.43f*d,.77f,.66f,amber,134);
        return;
    }
    const Color coat=model==DECK_VESPER?0x933e32:model==DECK_SWIFT?0xc18942:0x758890;
    const float h=low?.71f:1.04f;
    pavement(0,0,.001f,4.92f,1.52f,black);
    for(int d=-1;d<=1;d+=2){
        slab(0,d*.46f,.171f,4.55f,.283f,.313f,steel);
        hazard(0,d*.68f,.003f,4.83f,.18f);
        slab(d*1.12f,0,.318f,.608f,1.35f,.48f,iron);
    }
    // Chined fuselage with a brass ridge and long, raked canopy.
    int first=countV;
    for(int d=-1;d<=1;d+=2){
        const V p={-2.37f,0,.71f*h},l={-1.11f,d*.521f,.78f*h},r={1.61f,d*.657f,.79f*h};
        const V q={-.59f,0,1.53f*h},tail={1.53f,0,1.36f*h};
        tri(p,l,q,coat);
        quad(l,r,tail,q,coat);
        quad(p,l,r,{.3f,0,.31f*h},seal);
        tri(tail,r,{1.71f,0,.474f*h},black);
        const V edge={-1.08f,d*.357f,1.06f*h},tip={-.414f,0,1.72f*h};
        tri({-1.94f,0,1.001f*h},edge,tip,0x296481);
        tri(edge,{-.04f,d*.414f,1.29f*h},tip,0x68c6ca);
        rod(edge,tip,.042f,brass);
        rod({-1.94f,0,1.001f*h},tip,.043f,steel);
        if(!cargo)quad({.14f,d*.49f,h},{1.07f,d*.68f,h},{1.66f,d*.62f,1.89f*h},{1.29f,d*.48f,1.9f*h},coat);
    }
    finish(first);
    for(int d=-1;d<=1;d+=2){
        const float y=.426f*d,z=.76f*h;
        pipe({.701f,y,z},{2.09f,y,z},.307f,steel);
        pipe({1.77f,y,z},{2.17f,y,z},.338f,black);
        pipe({2.104f,y,z},{2.216f,y,z},.306f,copper);
        glass(2.23f,y,z,.082f,.335f,.31f,amber);
        glass(-1.306f,d*.423f,.853f*h,.233f,.097f,.089f,ice);
    }
    if(cargo){
        // A lashed flatbed replaces the courier's dorsal stabilisers.
        slab(.731f,0,1.375f*h,1.87f,1.37f,.32f*h,seal);
        slab(.731f,0,1.721f*h,1.71f,1.25f,.572f*h,0xb47c3e);
        for(int d=-1;d<=1;d+=2){
            slab(.731f+.53f*d,0,1.737f*h,.106f,1.32f,.624f*h,black);
            slab(.731f,d*.599f,1.74f*h,1.51f,.114f,.187f*h,copper);
        }
        return;
    }
    slab(.68f,0,1.415f*h,1.362f,.19f,.108f,brass);
    if(room(2))for(int i=0;i<5;i++)slab(.25f+i*.192f,0,1.492f*h,.074f,.484f,.09f,seal);
}
static void broadside(int id){
    const SiteCell& a=map[id];
    float h=cut(a.p,{1,0,0},.8f,.8f,1.92f,false)?1.f:1.54f;
    const int slot=a.p.y<gateY ? PW_GUN_LEFT : PW_GUN_RIGHT;
    const bool broken=breaches::live && breaches::loss[slot]>25;
    if(lights){
        if(!broken&&room(1))halo(0,0,h,.71f,coals,96);
        return;
    }
    drum(0,0,.281f,.768f,.542f,black);
    drum(0,0,.634f,.686f,.231f,brass);
    drum(0,0,h*.633f,.662f,h*.592f,iron,.522f);
    slab(0,0,h*.88f,1.126f,.717f,.419f,0x773b33);
    for(int d=-1;d<=1;d+=2){
        float x=d*.32f;
        if(broken && d>0){
            pipe({x,-.605f,h},{x,.087f,h},.182f,iron);
            pipe({x,.074f,h},{x+.12f,.39f,h-.27f},.163f,steel);
            glass(x+.13f,.39f,h-.27f,.229f,.08f,.123f,breaches::rim);
            continue;
        }
        pipe({x,-.605f,h},{x,.695f,h},.172f,steel);
        pipe({x,.452f,h},{x,.768f,h},.198f,black);
        if(!broken)glass(x,-.61f,h,.169f,.058f,.181f,coals);
    }
    if(room(2))ship::lockwheel(0,.614f,.469f,.222f,copper);
}
static void helm(int id){
    const SiteCell& a=map[id];
    // The central chart table alone carries the armillary instrument.
    const bool lead=id%int(readGame(GAME,0,COLUMNS))==32 && part(a.to[0],LOT_BENCH) && part(map[a.to[0]].to[0],LOT_HALL);
    if(lights){
        if(room(1))halo(0,0,.9f,.89f,ice,120);
        return;
    }
    slab(0,0,.241f,1.384f,.928f,.48f,seal);
    slab(0,0,.507f,1.581f,1.051f,.142f,copper);
    slab(0,0,.606f,1.449f,.941f,.112f,black);
    for(int i=-1;i<=1;i++){
        glass(.447f*i,-.107f,.679f,.381f,.343f,.047f,i==0?0x318e99:0x3c7581);
        for(int j=0;j<3;j++)slab(.447f*i-.115f+.105f*j,.259f,.701f,.066f,.211f,.051f,j==2?amber:edge);
    }
    if(!lead||!room(1))return;
    // The armillary instrument projects just above the chart table.
    int start=countV;
    for(int d=-1;d<=1;d+=2){
        float ang=d*.76f+time*.27f;
        V last={0,0,1.478f};
        for(int j=1;j<=16;++j){
            float phi=j*PI/8;
            V p={.372f*fsin(phi)*fcos(ang),.372f*fsin(phi)*fsin(ang),1.106f+.372f*fcos(phi)};
            rod(p,last,.017f,brass,4);
            last=p;
        }
    }
    finish(start);
    ball(0,0,1.106f,.183f,.183f,.185f,mint,10);
    ring(.43f,1.137f,ice,24,.021f,true);
}
static void vessel(int id,unsigned k){
    const SiteCell& a=map[id];
    if(a.part==LOT_WALL || coord(id,PIPE_END)>=0)return;
    const bool beds=a.zone==BAY_MEDICAL||a.zone==BAY_BUNKS||a.zone==BAY_SICKBAY||a.zone==BAY_CABINS;
    if(a.part==LOT_GATE){
        if(beds)return sickbay(id);
        return gantry(id);
    }
    if(a.part==LOT_BENCH){
        if(beds)return sickbay(id);
        if(a.zone==BAY_BRIDGE)return helm(id);
        return furniture(id,k);
    }
    if(a.part==LOT_MACHINE){
        if(a.zone==BAY_HANGAR)return launch(id);
        if(a.zone==BAY_BATTERY){
            if(a.p.y<gateY)rc=-1;
            return broadside(id);
        }
        return furniture(id,k);
    }
    if(a.part==LOT_CRATE){
        if(lights)return;
        // Strap each actual cell of a cargo pallet, with a second
        // consignment above. The middle of each aisle stays empty.
        parcel(0,1.462f,0x6a4934);
        origin(a.p.x,a.p.y,a.p.z+.656f);
        parcel(0,1.35f,a.zone==BAY_BATTERY?0x854335:0x9c6a37);
        return;
    }
    if(lights || a.part==LOT_DOCK)return;
    if(a.zone==BAY_KEEL || a.zone==BAY_HATCH || a.zone==BAY_FREIGHT){
        // Rolling tracks stop at stops, junctions and steps, never
        // feeding a berth or running under a bulkhead.
        const bool loading=a.zone==BAY_FREIGHT;
        for(int d=0;d<6;d+=3){
            const int v=a.to[d];
            if(!seen(v)||map[v].zone!=a.zone||map[v].p.z!=a.p.z||map[v].part==LOT_WALL)continue;
            bool line=!loading;
            for(int j=1;j<3;++j)line|=part(a.to[j],LOT_CRATE);
            if(!line)continue;
            float x=d?-.434f:.434f;
            for(int s=-1;s<=1;s+=2){
                pavement(x,s*.472f,.002f,.87f,.154f,black);
                panel(x,s*.472f,.009f,.87f,.049f,loading?brass:edge);
            }
        }
        if(a.zone==BAY_HATCH&&id%2==0)arrow(0,0,.006f,.65f,salt);
    }
    if(!room(1))return;
    if(a.zone==BAY_BRIDGE || beds || a.zone==BAY_HANGAR || a.zone==BAY_BATTERY){
        const Color paint=a.zone==BAY_MEDICAL||a.zone==BAY_SICKBAY?mint:a.zone==BAY_BRIDGE?ice:brass;
        for(int d=0;d<6;++d){
            int p=a.to[d];
            if(!seen(p)||map[p].zone==a.zone||map[p].part==LOT_VOID)continue;
            origin(a.p.x,a.p.y,a.p.z,d*PI/3);
            pavement(.706f,0,.002f,.089f,.834f,paint);
        }
    }
}

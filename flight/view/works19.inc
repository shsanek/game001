// Floors stay on the actual walk plane. Continuous world-aligned materials
// hide tessellation lines. Only real changes of level acquire a riser.
static void surface(int id){
    const SiteCell &a=map[id];
    const int kind=a.part;
    bool rock=(mine||wild)&&kind!=LOT_BRIDGE&&kind!=LOT_DOCK&&kind!=LOT_BENCH;
    Color paintFloor=town?kind==LOT_LANE?0x60534c:kind==LOT_HALL?0x756957:0x826d54:
                     mine?0x765844:kind==LOT_HALL?0x53626f:kind==LOT_LANE?0x384657:0x435361;
    if(model)paintFloor=deckPlate(a);
    if(alien)paintFloor=kind==LOT_LANE?0x2e4666:kind==LOT_HALL?0x314858:0x252940;
    if(rock)paintFloor=sites::bed.earth;
    int start=countV;
    V rim[6];
    for(int k=0;k<6;k++){
        V v=corner(k,1.005f,-.013f);
        int b=a.to[k],c=a.to[(k+5)%6];
        // Flatten the serrations where two lower hexes meet one raised
        // terrace. Both neighbours keep their centre at its true height.
        if(a.p.z>0&&seen(b)&&seen(c)&&map[b].p.z==0&&map[c].p.z==0){
            v.x*=.744f;v.y*=.744f;
        }
        rim[k]=v;
    }
    for(int k=0;k<6;k++){
        tri({0,0,-.013f},rim[k],rim[(k+1)%6],paintFloor);
    }
    if(rock)sites::material(start,201);
    else for(int i=start;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(242u<<24);
    for(int k=0;k<6;k++){
        int nb=a.to[k];
        bool hole=part(nb,LOT_VOID);
        if(!seen(nb)){
            // End the survey on a weathered apron, not an exposed cut
            // through the earth. Only LOT_VOID is a real precipice.
            V a0=rim[k],a1=rim[(k+1)%6];
            V b0=corner(k,2.025f,-.121f-a.p.z),b1=corner(k+1,2.025f,-.121f-a.p.z);
            int begin=countV;
            quad(a0,a1,b1,b0,paintFloor);
            if(rock)sites::material(begin,201);
            else for(int i=begin;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(242u<<24);
            continue;
        }
        float bottom=hole?-2.61f:map[nb].p.z-a.p.z;
        if(bottom>=-.01f)continue;
        V a0=rim[k],a1=rim[(k+1)%6];
        V b0=corner(k,1.016f,bottom-.054f),b1=corner(k+1,1.016f,bottom-.054f);
        int start=countV;
        // The chamfer produces a non-planar quad at a staggered step.
        // Tessellate that side explicitly, including the bottom return.
        tri(a0,a1,b0,rock?sites::bed.shale:steel);
        tri(a1,b1,b0,rock?sites::bed.shale:steel);
        if(!hole)quad(b0,b1,corner(k+1,1.047f,bottom-.011f),corner(k,1.047f,bottom-.011f),rock?sites::bed.shale:seal);
        if(rock){
            sites::material(start,211);
            if(hole&&room(2)){
                V mid=middle(a0,a1);
                start=countV;
                sites::block(mid.x,mid.y,-.33f,.54f,.41f,.384f,hash(seed+id+k),sites::bed.shale);
                sites::material(start,211);
            }
            continue;
        }
        finish(start);
        if(!a.open()||(!room(1)&&!hole))continue;
        // An open riser at a raised room, or a suspended inspection walk.
        auto band=[&](float l,float r,float u,float v,Color c){
            auto pt=[](V a,float r,float z){return V{a.x*r,a.y*r,z};};
            quad(pt(a0,l,u),pt(a1,l,u),pt(a1,r,v),pt(a0,r,v),c);
        };
        start=countV;
        band(1,.89f,.002f,.002f,hole?brass:edge);
        band(1,1,-.107f,.01f,steel);
        if(!hole&&seen(nb)&&map[nb].open()){
            band(1,1.15f,-.163f,-.163f,steel);
            band(1.15f,1.15f,-.163f,-.316f,seal);
        }
        finish(start);
    }
}
static void gantry(int id){
    const auto &a=map[id];
    V toward{};
    for(int next:a.to)if(part(next,LOT_HALL))toward=sumV(toward,offset(map[next].p,a.p));
    if(squared(toward.x,toward.y)<.05f)return;
    V normal=unitV(toward,1),t={normal.y,-normal.x,0};
    rc=t.x;rs=t.y;
    if(!lights){
        pavement(0,0,.001f,1.51f,.57f,deep);
        if(room(1)){
            hazard(0,.15f,.009f,1.296f,.155f,town?0xd4c290:brass);
            panel(0,-.076f,.011f,1.387f,.061f,steel);
            panel(0,-.22f,.011f,1.387f,.049f,edge);
        }else panel(0,.11f,.014f,1.319f,.082f,brass);
    }
    // A simple open sill needs no freestanding pillar. Cast uprights
    // only after the crew has surveyed support on both sides.
    int flanks=0;
    for(int next:a.to)if(part(next,LOT_WALL)){
        V q=offset(map[next].p,a.p);
        float side=q.x*t.x+q.y*t.y;
        if(side>.453f)flanks|=1;
        if(side<-.453f)flanks|=2;
    }
    if(flanks!=3)return;
    // A broad entrance may occupy two cells. Both leaves share the
    // casting on the adjacent wall and the light above the sill.
    for(int s=-1;s<=1;s+=2){
        float score=.453f;
        int wall=-1;
        for(int next:a.to)if(part(next,LOT_WALL)){
            V q=offset(map[next].p,a.p);
            float dot=(q.x*t.x+q.y*t.y)*s;
            if(dot>score){wall=next;score=dot;}
        }
        if(wall<0)continue;
        bool first=true;
        for(int next:map[wall].to)if(part(next,LOT_GATE)&&map[next].zone==a.zone&&next<id)first=false;
        if(!first)continue;
        V p=suits::blend(a.p,map[wall].p,.61f);
        origin(p.x,p.y,a.p.z);
        rc=t.x;rs=t.y;
        float h=2.57f;
        bool low=cut(p,t,.253f,.241f,h+.24f+a.p.z);
        if(low)h=.782f;
        if(lights){
            if(room(1))halo(0,0,h+.081f,.844f,ice,123);
            continue;
        }
        slab(0,0,h*.5f-.102f,.42f,.602f,h+.326f,deep);
        slab(0,0,h-.091f,.538f,.628f,.224f,steel);
        glass(0,0,h+.052f,.221f,.447f,.076f,ice);
        if(low||!room(1))continue;
        for(int j=-1;j<=1;j+=2){
            slab(0,j*.326f,h*.52f,.28f,.09f,1.984f,shell);
            glass(0,j*.391f,h*.577f,.138f,.074f,1.163f,ice);
            girder(0,1.858f,-.273f*s,h-.161f,j*.28f,.141f,.063f,steel);
        }
    }
}
static void stone(int id,unsigned k){
    const auto &a=map[id];
    bool low=coord(id,OTHER_FLOOR)>=0 || cut(a.p,{1,0,0},.831f,.851f,3.83f+a.p.z,false);
    float h=low?.819f:2.17f+1.49f*jitter(k)+1.2f*sites::noise(a.p.x*.21f,a.p.y*.19f);
    float w=.966f+.34f*jitter(k+24);
    int start=countV;
    Color material=mix(sites::bed.shale,sites::bed.cap,.22f+.39f*jitter(k+12));
    if(!room(1)){
        ball(0,0,0,w,.973f,h,material,6);
    }else{
        sites::block(-.03f,.031f,-.081f,w,.987f,h,k,material);
        if(room(2)){
            sites::block(.447f,-.064f,-.13f,.616f,.486f,h*.57f,k+13,material);
            sites::block(-.43f,.311f,-.043f,.516f,.654f,h*.49f,k+88,sites::bed.shale);
            sites::scree(.14f,.12f,-.04f,1.247f,k,11);
        }
    }
    sites::material(start,211);
    if(wild&&!low&&room(2)&&k%3==0){
        start=countV;
        if(sites::biome==1)sites::pine(0,0,h*.71f,1.74f,k);
        else sites::snag(.127f,0,h*.7f,1.81f,k);
        sites::material(start,221);
    }
    if(!mine||low||k%7>1||!room(2))return;
    // The drill is set into the rock, including the pressure hose and
    // steam relief. Its rotary head turns above the exposed vein.
    float z=h*.72f;
    slab(0,0,z,1.316f,.671f,.91f,deep);
    slab(0,-.135f,z+.47f,1.521f,.952f,.186f,brass);
    slab(.426f,0,z+.85f,.212f,.392f,1.27f,iron);
    glass(.424f,0,z+1.516f,.287f,.399f,.17f,coals);
    girder(-.49f,z-.33f,.16f,z+.92f,.231f,.271f,.35f,steel);
    ruin::wheel(-.017f,.371f,z+.73f,.461f,time*.29f,copper);
    wire({-.42f,.27f,z+.16f},{.418f,.397f,z+1.29f},.649f,.17f,tar,.089f);
}
static void airfan(float x,float z,unsigned k){
    int start=countV;
    cyl(x,0,z+.106f,.553f,.19f,steel,14,.589f);
    cyl(x,0,z+.206f,.512f,.039f,black,14);
    finish(start);
    for(int i=0;i<8;i++){
        float a=i*PI/4+time*(k%2?1.31f:-1.07f);
        auto point=[&](float t,float r,float u=.0f){
            return V{x+r*fcos(t),r*fsin(t),z+.239f+u};
        };
        start=countV;
        quad(point(a,.093f),point(a+.114f,.479f),point(a+.566f,.467f,.041f),
             point(a+.51f,.113f,.041f),i==1?bone:copper);
        finish(start);
    }
    start=countV;
    cyl(x,0,z+.315f,.139f,.126f,steel);
    finish(start);
    glass(x,0,z+.391f,.095f,.089f,.036f,coals);
    for(int s=-1;s<=1;s+=2){
        slab(x+.591f*s,0,z+.26f,.079f,1.139f,.091f,edge);
        slab(x,s*.517f,z+.22f,1.392f,.113f,.133f,iron);
        glass(x,s*.512f,z+.308f,.454f,.063f,.041f,amber);
    }
    for(int j=-3;j<=3;j++)slab(x,j*.14f,z+.411f,1.251f,.039f,.046f,iron);
}
static void gutter(float x,float y,float width,unsigned k){
    if(lights)return;
    pavement(x,y,.002f,width,.231f,seal);
    if(!room(1))return;
    panel(x,y,.012f,width-.034f,.143f,black);
    for(int s=-1;s<=1;s+=2)panel(x,y+.133f*s,.008f,width,.041f,steel);
    int n=int(width*9);
    for(int j=0;j<n;++j)panel(x+width*((j+.5f)/n-.5f),y,.017f,.056f,.192f,
        hash(k+j)%9?steel:tar);
}
static void road(int id,unsigned k){
    const SiteCell &a=map[id];
    if(!room(1))return;
    // Keep service lines parallel to a real road. Do not mark an
    // uncharted neighbour or suggest a route through an unexplored door.
    if(a.part==LOT_LANE||a.part==LOT_BRIDGE){
        for(int i=0;i<3;i++){
            int b=a.to[i];
            if(!part(b,a.part)||map[b].p.z!=a.p.z)continue;
            int c=a.to[i+3];
            if(!part(c,a.part))continue;
            if(!part(a.to[(i+2)%6],LOT_WALL)&&!part(a.to[(i+2)%6],LOT_VOID)&&
               !part(a.to[(i+2)%6],LOT_ROCK))continue;
            origin(a.p.x,a.p.y,a.p.z,i*PI/3);
            if(lights)continue;
            float y=a.part==LOT_BRIDGE?.31f:.54f;
            pavement(0,y,.001f,pitch,.121f,seal);
            pavement(0,y,.007f,pitch,.039f,town?bone:brass);
            if(k%2==1)panel(.282f,y,.014f,.334f,.076f,steel);
        }
    }
    if(!a.zone||a.part!=LOT_HALL||!part(a.to[0],LOT_HALL)||!part(a.to[3],LOT_HALL))return;
    if(coord(a.to[0],PIPE_END)>=0 || coord(a.to[0],PROP_KIND)>0 ||
        coord(a.to[3],PIPE_END)>=0 || coord(a.to[3],PROP_KIND)>0)return;
    if(hash(k+231)%19==0&&!lights){
        float x=.914f;
        pavement(x,0,.001f,2.52f,1.13f,deep);
        numeral(x-.392f,0,.011f,.632f,a.zone/10,salt);
        numeral(x+.311f,0,.011f,.632f,a.zone%10,salt);
        gutter(x,-.66f,2.51f,k);
    }else if(k%13==3){
        if(lights){
            ruin::vapor(.13f,-.41f,.026f,jitter(k),0x6ab7ce,1.07f);
            return;
        }
        gutter(0,-.416f,1.932f,k);
        for(int j=0;j<3;j++)
            wire({-.917f,-.431f,.046f},{1.19f,-.394f,.043f},-.042f,.32f*j+.074f,k%2?tar:copper,.049f);
    }
}

static void machine(int id,int n,float w){
    const auto &a=map[id];
    bool low=cut({a.p.x+(n-1)*.5f*pitch,a.p.y,0},{1,0,0},w*.5f,.69f,4.2f,false);
    float h=low?1.014f:2.23f;
    if(lights){
        if(!room(1))return;
        spill(0,.466f,2.1f,2.1f,coals,88);
        halo(0,.602f,h-.36f,1.2f,coals,122);
        if(!low&&room(2))ruin::vapor(w*.39f,.39f,h+.37f,.12f,0xbd937a,1.1f);
        return;
    }
    if(n==1&&!low&&room(2)&&id%2){
        // A bank of heat exchangers feeds the large transmission. Thin
        // supply lines wrap the outer tanks and disappear into the grate.
        slab(0,0,.304f,1.44f,1.41f,.59f,seal);
        for(int s=-1;s<=1;s+=2){
            float x=.313f*s;
            drum(x,0,1.344f,.339f,1.781f,s==1?steel:copper);
            drum(x,0,2.284f,.356f,.41f,s==1?iron:steel,.182f);
            drum(x,0,2.61f,.171f,.294f,black);
            for(int j=0;j<3;j++)drum(x,0,.611f+j*.717f,.374f,.093f,iron);
            pipe({x,-.39f,.471f},{x,-.39f,2.331f},.069f,copper);
            glass(x,.358f,1.51f,.112f,.07f,.811f,coals);
        }
        wire({-.36f,-.11f,2.53f},{.564f,.42f,.14f},.861f,.449f,tar,.091f);
        slab(0,0,2.784f,1.059f,.426f,.19f,iron);
        return;
    }
    slab(0,0,.319f,w,1.367f,.71f,deep);
    slab(0,0,h*.54f,w-.104f,1.146f,.916f*h,iron);
    slab(0,0,h,w,.982f,.129f,steel);
    if(!room(1))return;
    for(int i=0;i<n;++i){
        float x=pitch*(i-.5f*(n-1));
        slab(x,0,h+.087f,1.49f,.877f,.16f,black);
        if(low&&room(2)){
            airfan(x,h+.074f,seed+unsigned(id+i));
            continue;
        }
        if(!room(2)){
            for(int j=-1;j<=1;j++)slab(x,j*.292f,h+.186f,1.181f,.129f,.076f,copper);
            glass(x,0,h+.237f,.466f,.067f,.028f,coals);
            continue;
        }
        drum(x,0,h+.244f,.431f,.47f,steel,.341f);
        drum(x,0,h+.46f,.347f,.19f,copper,.527f);
        drum(x,0,h+.567f,.412f,.068f,black);
        for(int m=-1;m<=1;m++)glass(x+.241f*m,0,h*.581f,.114f,1.196f,h*.411f,coals);
        for(int s=-1;s<=1;s+=2){
            slab(x+s*.71f,0,h*.49f,.189f,1.386f,h,accent);
            slab(x+s*.709f,0,h-.161f,.278f,1.443f,.204f,steel);
        }
        if(i%3==1||(i==0&&n==1))
            ruin::wheel(x,.746f,h*.563f,.7f,time*.43f,bone);
    }
    if(!low&&n>=3&&room(2)){
        for(int s=-1;s<=1;s+=2){
            float x=s*(w*.5f-.24f);
            slab(x,-.38f,h+.511f,.351f,.426f,1.483f,seal);
            girder(x,h+.311f,x-s*.89f,h+1.24f,-.184f,.191f,.39f,edge);
            glass(x,-.38f,h+1.24f,.303f,.293f,.273f,coals);
            ruin::chain(x,.29f,h+1.21f,1.39f);
        }
        slab(0,-.389f,h+1.13f,w,.416f,.281f,accent);
        wire({-w*.461f,-.2f,h+1.2f},{w*.472f,-.18f,h+1.37f},1.038f,.406f,tar,.13f,12);
    }
}
static void furniture(int id,unsigned k){
    const auto &a=map[id];
    if(guard(id))return guardrail(id);
    auto matches=[&](int j){
        return part(j,a.part)&&!(a.part==LOT_MACHINE&&breaches::at(j)>.34f)&&map[j].p.z==a.p.z&&(a.part!=LOT_BENCH||map[j].zone==a.zone);
    };
    if(matches(a.to[3])&&inRange(map[a.to[3]].p,1.61f))return;
    int n=1;
    for(int j=a.to[0];matches(j);j=map[j].to[0])++n;
    float w=pitch*n-.231f;
    origin(a.p.x+.5f*pitch*(n-1),a.p.y,a.p.z);
    if(a.part==LOT_MACHINE)return machine(id,n,w);
    if(!lights && a.part==LOT_CRATE){
        slab(0,0,.026f,w+.076f,1.21f,.079f,deep);
        for(int j=-1;j<=1;j+=2)slab(0,j*.593f,.082f,w,.084f,.072f,steel);
    }
    if(lights){
        if(a.part==LOT_BENCH&&room(2))halo(0,0,.731f,.886f,ice,91);
        return;
    }
    if(!room(1)){
        slab(0,0,.361f,w,1.06f,.725f,steel);
        if(a.part==LOT_CRATE)slab(0,0,.987f,w,.928f,.598f,accent);
        return;
    }
    if(a.part==LOT_BENCH){
        bench(w);
        if(room(2)&&n>=2)ruin::desk(w);
        if(room(2)&&n==1)ruin::wreck(.681f,-.46f,0,.36f,k);
    }else if(n>=2&&k%3==1)palletTug(w,accent,false,true);
    else for(int i=0;i<n;i++){
        float x=a.p.x+pitch*i;
        origin(x,a.p.y,a.p.z);
        parcel(0,1.422f,shell);
        origin(x,a.p.y,a.p.z+.656f,.091f*jitter(k+i));
        parcel(0,1.298f,i%2?accent:copper);
        if(room(2)&&i%2==0){
            origin(x+.279f,a.p.y,a.p.z+.663f);
            ruin::bundle(1.434f,false);
        }
    }
}
static void work(int id){
    const auto &a=map[id];
    if(a.part<=LOT_VOID||!inRange(a.p,3.62f))return;
    unsigned k=hash(seed+id);
    origin(a.p.x,a.p.y,a.p.z);
    if(!lights)surface(id);
    if(coord(id,PROP_KIND)>0 || coord(id,PROP_SCORCH)>0 ||
       coord(id,PIPE_END)>=0 || coord(id,STAIR_TO)>=0 ||
       readGame(JOB,-1,DATA_CELL)==id || readGame(JOB,-1,SHUTTLE_CRATE)==id ||
       readGame(JOB,-1,SHIFT_LOWER)==id || readGame(STORY,-1,STORY_SUPPLY_EXTRA)==id)return;
    if(breaches::at(id)>0){
        breaches::fracture(id);
        if(breaches::at(id)>.34f && a.part==LOT_MACHINE && a.zone!=BAY_HANGAR && a.zone!=BAY_BATTERY)
            return breaches::burntMachine(id);
    }
    if(alien)return resonance(id,k);
    if(model)return vessel(id,k);
    if(defending && (a.zone==BAY_MEDICAL || a.zone==BAY_BUNKS) &&
       (a.part==LOT_BENCH || a.part==LOT_GATE))return sickbay(id);
    road(id,k);
    origin(a.p.x,a.p.y,a.p.z);
    if(a.part==LOT_GATE)gantry(id);
    else if(a.part==LOT_ROCK){if(!lights)stone(id,k);}
    else if(a.part>=LOT_MACHINE&&a.part<=LOT_BENCH)furniture(id,k);
    else if(a.part==LOT_BRIDGE){
        for(int i=0;i<6;i++)if(part(a.to[i],LOT_VOID)||part(a.to[i],LOT_ROCK)){
            origin(a.p.x,a.p.y,a.p.z,i*PI/3);
            if(lights){
                if(room(1))halo(.771f,0,.437f,.673f,amber,73);
            }else{
                slab(.817f,0,.168f,.196f,.979f,.311f,black);
                slab(.817f,0,.381f,.104f,.918f,.094f,brass);
                glass(.816f,0,.445f,.102f,.291f,.061f,amber);
            }
        }
    }else if(a.type!=PLAIN&&!lights&&room(1)){
        if(mine||wild)sites::feature(id,a.type,OPEN);
        else if(a.type==DIFFICULT)ship::grate();
        else ruin::wreck(0,0,0,jitter(k)*PI,k);
    }
}
static void dockyard(){
    if(!dock||!inRange({-30,gateY,0},14))return;
    origin(-34.f,gateY,0,-halfPi);
    if(!mine&&!town){
        // The angled ribs of the sleeve continue into the adjacent hull.
        // The far counterweight, flexible service lines and brackets
        // stay attached to the same seal as the airlock in the shot.
        for(int s=-1;s<=1;s+=2){
            float x=s*2.83f;
            bool high=rx*s>.12f;
            if(lights){
                if(room(1)){
                    halo(x,-.81f,1.43f,.878f,amber,118);
                    if(high)ruin::vapor(x,-.736f,1.34f,.134f,0xa0bfd8,.73f);
                }
                continue;
            }
            slab(x,-3.853f,-.591f,1.46f,8.243f,.891f,deep);
            girder(x,1.98f,x+s*2.571f,-1.69f,-.178f,.57f,1.72f,iron);
            girder(x,2.13f,x+s*2.614f,-1.477f,-.262f,.131f,.721f,copper);
            slab(x,-.81f,.81f,.44f,1.482f,1.619f,steel);
            glass(x,-.416f,1.701f,.217f,.181f,.129f,amber);
            if(!room(1))continue;
            for(int j=0;j<4;j++)slab(x,-1.548f-j*1.381f,.576f,.861f,.217f,1.89f,black);
            wire({x,-.733f,1.406f},{x+s*.031f,-6.717f,1.634f},1.347f,-.29f,tar,.147f,13);
            wire({x,-.921f,1.33f},{x+s*.009f,-6.724f,1.671f},.753f,-.14f,brass,.097f,13);
            if(!high||!room(2))continue;
            slab(x,-3.673f,1.811f,.411f,7.199f,.191f,iron);
            slab(x,-4.432f,1.621f,.458f,.56f,3.951f,seal);
            girder(x,3.67f,x-s*.69f,4.38f,-4.151f,.181f,.583f,steel);
            wire({x-s*.717f,-4.376f,4.35f},{x-s*.81f,-.018f,3.01f},1.411f,0,black,.133f,11);
            ruin::chain(x-s*.63f,-4.13f,4.171f,2.46f);
        }
        ship::sleeve(1,ry<.03f,lights,time);
        if(lights&&room(2))ship::vapor(time);
    }else if(!lights){
        slab(0,-3.641f,-.32f,7.618f,8.514f,.581f,seal);
        pavement(0,-3.641f,-.027f,7.541f,8.47f,mine?0x55453c:0x6f6556);
        // An abraded circular landing target and inspection trench stay
        // on the pad once the shuttle takes off. No raised parts inside.
        for(int s=-1;s<=1;s+=2){
            gutter(0,-3.69f+s*3.393f,6.69f,seed);
            pavement(2.94f*s,-3.63f,-.001f,.093f,6.54f,brass);
            for(int n=-1;n<=1;n++)
                pavement(2.74f*s,-3.63f+n*2.35f,.004f,.411f,.123f,salt);
        }
        int begin=countV;
        for(int j=0;j<48;++j){
            auto radial=[](int t,float r){
                return V{r*fcos(t*PI/24),-3.61f+r*fsin(t*PI/24),.009f};
            };
            quad(radial(j,2.61f),radial(j+1,2.61f),radial(j+1,2.476f),radial(j,2.476f),seal);
            if(j%4)quad(radial(j,2.316f),radial(j+1,2.316f),radial(j+1,2.228f),radial(j,2.228f),salt);
        }
        finish(begin);
        numeral(-.626f,-3.61f,.006f,1.25f,mine?8:3,salt);
        numeral(.617f,-3.61f,.006f,1.25f,seed%9,salt);
        for(int s=-1;s<=1;s+=2)for(int j=0;j<8;++j){
            slab(3.683f*s,-.376f-j,.12f,.291f,.413f,.312f,iron);
            glass(3.681f*s,-.372f-j,.283f,.134f,.176f,.073f,amber);
        }
    }
    if(lights)return;
    float end=-34.f;
    for(int i=0;i<samples;++i)if(part(i,LOT_DOCK)&&fabsf(map[i].p.y-gateY)<.5f)end=max2(end,map[i].p.x);
    float len=end+34;
    if(len<5)return;
    origin(-34,gateY);
    for(int s=-1;s<=1;s+=2){
        float v=s*1.342f;
        pavement(len*.5f,v,.002f,len,.189f,seal);
        pavement(len*.5f,v,.006f,len,.071f,brass);
        pavement(len*.5f,v*.52f,.001f,len,.171f,deep);
        pavement(len*.5f,v*.52f,.003f,len,.065f,steel);
        if(room(1))for(int j=0;j<int(len/.47f);++j)panel(.41f+j*.47f,v*.52f,.006f,.079f,.169f,iron);
    }
    if(len>6.36f){
        hazard(1.48f,1.747f,.007f,2.79f,.286f);
        hazard(1.48f,-1.747f,.007f,2.79f,.286f);
        for(int j=0;j<3;j++)arrow(2.42f+.66f*j,0,.011f,.627f,salt);
        float x=len-2.014f;
        for(int s=-1;s<=1;s+=2){
            float y=3.472f*s;
            pavement(x,y,.002f,3.84f,1.96f,mix(seal,deep,.42f));
            numeral(x-.57f,y,.009f,.883f,s>0?1:0,salt);
            numeral(x+.28f,y,.009f,.883f,int(seed%8)+1,salt);
            for(int k=-1;k<=1;k+=2)pavement(x+1.74f*k,y,.01f,.09f,1.961f,brass);
        }
    }
}

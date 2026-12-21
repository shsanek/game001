// The sleeve is aft, the bridge faces +X. The plan generator mirrors
// rooms across the keel. Starboard is still +Y in the finished plan.
namespace breaches {
constexpr Color soot=0x100f14, slag=0x542019, rim=0xbd4322, lava=0xff6818, hot=0xffdb72;
static int keel;
static float side[NAV_GROUPS],loss[PW_SLOTS];
static float strength[capacity],plating[capacity];
static bool fault[2],live;
static void prepare(unsigned& key,int site){
    live=false;
    if(site!=DECK)return;
    auto read=[](int id,int k){return float(readGame(BREACH,id,k));};
    keel=int(read(0,DECK_KEEL));
    if(keel<0)return;
    auto include=[&](float v){
        live|=v>0;
        key=(key^unsigned(v*10000+.5f))*16777619u;
    };
    for(int g=0;g<NAV_GROUPS;++g)include(side[g]=read(g,DECK_SECTOR));
    for(int i=0;i<PW_SLOTS;++i)include(loss[i]=read(i,DECK_PART));
    for(int i=0;i<2;++i){
        fault[i]=readGame(HULL,-1,HULL_DEFENDING)==1 && readGame(HULL,i,MODULE_BROKEN)==1;
        include(fault[i]);
    }
}
// The simulation gives a struck quarter, not a fictional exact hex.
// The strongest hull effects are outboard, with local damage reaching
// further inboard as more plating is lost. Secondary failures follow
// the actual bay and machinery, even on a mirrored deck or Irt hull.
static float heat(int id){
    const SiteCell& a=map[id];
    const int x=id%columns,y=id/columns-keel;
    const float r=fabsf(y);
    const int g=x<2 || (x<4&&r<3) ? NAV_STERN : x>=29 ? NAV_BOW : y>0 ? NAV_RIGHT : NAV_LEFT;
    const bool beam=g==NAV_LEFT||g==NAV_RIGHT;
    const float edge=beam ? min2(1,r*.24f) : g==NAV_BOW ? (x-27)*.11f : (5-x)*.23f;
    const float penetration=min2(1,side[g]/48);
    const float near=ramp(.72f-.62f*penetration,1,edge);
    const float h=plating[id]=near*min2(1,.14f*min2(1,side[g]/3)+side[g]/55);
    float wear=0;
    auto part=[&](int i){wear=max2(wear,loss[i]);};
    const int bay=a.zone;
    if(bay==BAY_DRIVE || bay==BAY_CORE || bay==BAY_RESONATOR){
        part(PW_DRIVE);part(PW_REACTOR);
    }
    if(bay==BAY_KEEL || bay==BAY_BRIDGE || bay==BAY_RESONATOR){
        part(PW_SHIELD);
        if(bay!=BAY_KEEL)part(PW_CLOAK);
    }
    if(bay==BAY_HANGAR || (x<=5 && r>=2) || (bay==BAY_FORK && x>=28))part(PW_MANEUVER);
    if(bay==BAY_BATTERY || bay==BAY_FORK || (x<=10 && r>=2) || bay==BAY_NURSERY ||
       (a.part==LOT_MACHINE && bay==BAY_FREIGHT) || bay==BAY_HATCH || bay==BAY_BRIDGE)
        part(PW_GUN_BOW+g);
    if(y>=2 && x>=5 && x<29){
        if(x<14 || bay==BAY_FREIGHT)part(PW_BATTERY);
        if(x>=11 || bay==BAY_BATTERY || bay==BAY_FORK)part(PW_CAPACITOR);
    }
    if((bay==BAY_MEDICAL&&fault[INFIRMARY]) || (bay==BAY_BUNKS&&fault[QUARTERS]))wear=100;
    return max2(h,min2(1,wear/80)*(a.part==LOT_MACHINE?.99f:.72f));
}
static float at(int id){return live && seen(id) ? strength[id] : 0;}
static float wall(const Facade& f){
    return live && seen(f.ground) ? plating[f.ground] : 0;
}
static void fire(V p,unsigned k,float h,bool obstructed){
    if(!room(1)||h<.28f)return;
    const float t=time+1+.71f*jitter(k);
    const float pulse=.77f+.12f*fsin(11*t)+.11f*fsin(19*t);
    if(lights){
        halo(p.x,p.y,p.z,.46f+1.23f*h,lava,int(132*pulse*h));
        halo(p.x,p.y,p.z,.27f+.32f*h,hot,int(170*pulse*h));
        if(obstructed || h<.45f)return;
        // Depth-tested soot and a narrow rim of back-lit vapour.
        for(int i=0;i<9;++i){
            float f=t*.49f+i*.113f;
            f-=__builtin_floorf(f);
            const float x=p.x+f*(.67f+.23f*fsin(f*9+t));
            const float y=p.y+.15f*fsin(5*f+t);
            const float z=p.z+f*(1.36f+1.22f*h),r=.21f+f*.79f;
            halo(x,y,z,r,0,int(141*h*(1-f)));
            halo(x-.14f,y,z+.055f,r*.91f,0xcdaba1,int(84*h*(1-f)));
        }
        return;
    }
    if(obstructed)return;
    float phase=t*1.61f;
    phase-=__builtin_floorf(phase);
    for(int j=0;j<10;j++){
        const float u=phase*.62f-j*.012f;
        if(u<0 || u>.53f)continue;
        float angle=6.28f*jitter(k+j*71);
        const float dx=2.61f*fcos(angle),dy=1.42f*fsin(angle),vz=2.37f+3.16f*jitter(k+17*j);
        auto at=[&](float v){return V{p.x+dx*v,p.y+dy*v,p.z+v*(vz-5.3f*v)};};
        V a=at(u),b=at(u+.043f);
        if(b.z>.08f)tri(a,{a.x+.044f,a.y+.008f,a.z+.033f},b,j%3?hot:lava);
    }
}
// A peeled-back strip of armour around a dark cavity. The same tear
// continues over the cap when the near wall is cut away for a walker.
static void broken(const Facade& f,float h,bool low){
    const float w=f.span,top=low?.743f:alien?2.74f:f.height;
    const float span=min2(2.35f,w*.46f)*(.64f+.36f*h);
    const unsigned k=f.key;
    origin(f.p.x,f.p.y);
    rc=f.tangent.x;rs=f.tangent.y;
    const float z=low?top:top*.52f;
    auto point=[&](float x,float a,float depth){
        return low ? V{x,-.28f+a,top+depth} : V{x,.19f+depth,z+a};
    };
    if(!lights){
        if(!low){
            slab(0,.098f,z,w*.985f,.145f,top*.97f,0x211c20);
            for(int j=0;j<6;++j){
                float x=w*(j-2.5f)*.151f;
                slab(x,.167f,z,.053f,.071f,top*.92f,iron);
                const float drip=top*(.43f+.41f*jitter(k+j));
                tri({x-.14f,.22f,z},{x+.12f,.22f,z},{x+.049f,.22f,z-drip},soot);
            }
        }
        V p=point(0,0,.026f);
        for(int i=0;i<24;++i){
            auto jag=[&](int n,float u,float depth){
                const float theta=n*PI/12;
                const float r=u*(.79f+.37f*jitter(k+unsigned(n%24)));
                return point(span*r*fcos(theta),(low?.39f:top*.416f)*r*fsin(theta),depth);
            };
            const float q=.119f+.15f*jitter(k+19*i);
            V a=jag(i,.72f,.047f),b=jag(i+1,.72f,.047f);
            tri(p,a,b,soot);
            quad(a,b,jag(i+1,.82f,.066f),jag(i,.82f,.066f),i%4?rim:lava);
            const int start=countV;
            quad(jag(i,.82f,.066f),jag(i+1,.82f,.066f),jag(i+1,1.17f,q),jag(i,1.22f,q),i%3?steel:rim);
            finish(start);
            if(i%3==1)rod(jag(i,.91f,.108f),jag(i,.55f,q+.051f),.027f,hot,4);
            tri(jag(i,.82f,.067f),jag(i+1,.82f,.067f),jag(i+1,.47f,q+.109f),i%3?iron:rim);
            if(i%2==0)tri(jag(i+1,.8f,.071f),jag(i+1,.51f,q+.111f),jag(i,.63f,.124f),i%4?rim:lava);
        }
        if(!low && w>1.3f){
            for(int i=0;i<3;i++){
                float s=i==1 ? -1 : 1;
                wire({s*span*.84f,.331f,z+.27f*i},{-s*span*.23f,.449f,z-.262f*i},
                     .31f+.069f*i,.12f,i?tar:copper,.039f,7);
            }
        }
        if(h>.61f){
            const float length=min2(w*.24f,.71f);
            slab(-w*.36f,.242f,low?.72f:top*.84f,length+.17f,.169f,.26f,soot);
            glass(-w*.36f,.351f,low?.83f:top*.84f,length,.119f,.115f,0xff3013);
        }
    }else if(h>.61f){
        halo(-w*.36f,.331f,low?.77f:top*.84f,1.33f,0xff2e0c,int(125+65*fsin(time*4)));
    }
    if(w>1.75f)fire(point(-.12f*span,0,.21f),k,h,low);
}
static void fracture(int id){
    const float h=at(id);
    const auto& a=map[id];
    if(h<.13f || a.wall() || !room(1))return;
    const unsigned k=hash(seed+id);
    const bool machinery=a.part==LOT_MACHINE || a.part==LOT_BENCH;
    const float top=machinery ? (a.part==LOT_MACHINE?1.49f:.72f) : .014f;
    if(!lights && !machinery && k%4!=3){
        // Flat, branching melt seams sit below the route/target pass.
        float angle=jitter(k)*PI*2;
        for(int d=-1;d<=1;d+=2){
            float x=.1f*jitter(k+4),y=.21f*jitter(k+5);
            for(int i=1;i<=5;i++){
                float b=angle+1.54f*jitter(k+i*d);
                float u=x+.154f*d*fcos(b),v=y+.154f*d*fsin(b);
                float l=(6-i)*.014f*h;
                quad({x-l*fsin(b),y+l*fcos(b),0},{x+l*fsin(b),y-l*fcos(b),0},
                     {u+l*fsin(b),v-l*fcos(b),0},{u-l*fsin(b),v+l*fcos(b),0},soot);
                const Color c=h>.61f && k%3==0 ? (i>2?rim:lava) : i<3?slag:iron;
                tri({x,y,.003f},{x-l*fsin(b),y+l*fcos(b),.003f},{u,v,.003f},c);
                x=u;y=v;
            }
        }
    }
    if(h<.39f || !coord(id,VISIBLE) || coord(id,OCCUPANT)>=0 || (!machinery && k%9))return;
    const bool blocked=cut(a.p,{1,0,0},.68f,.53f,2.4f,false);
    if(!machinery && blocked)return;
    fire({-.21f,.31f,top+.036f},k,h,blocked);
}
// Keep the footprint of the machine. The guard has folded back over
// the seized impeller, leaving a torn stator and leaking service lines.
static void burntMachine(int id){
    if(lights)return;
    const auto& a=map[id];
    const unsigned k=hash(seed+id);
    const bool low=cut(a.p,{1,0,0},.86f,.73f,2.4f,false);
    const float h=(low?1.06f:1.33f)+.23f*jitter(k);
    slab(0,0,.319f,1.52f,1.367f,.71f,deep);
    slab(0,0,h*.54f,1.41f,1.146f,.916f*h,iron);
    slab(0,0,h,1.52f,1.19f,.126f,soot);
    if(!room(1))return;
    int start=countV;
    cyl(0,0,h+.103f,.56f,.127f,steel,14,.597f);
    cyl(0,0,h+.166f,.506f,.036f,soot,14);
    finish(start);
    float phase=jitter(k)*PI*2;
    for(int j=0;j<12;++j){
        auto rimPoint=[&](float a,float r,float dz){
            float phi=phase+(j+a)*PI/6;
            return V{r*fcos(phi),r*fsin(phi),h+.194f+dz};
        };
        quad(rimPoint(0,.29f,0),rimPoint(0,.457f,0),rimPoint(1,.457f,0),rimPoint(1,.29f,0),
             j%3 ? lava : rim);
        if((k+j)%5==0)continue;
        float reach=.398f+.23f*jitter(k+j*31);
        quad(rimPoint(0,.11f,.008f),rimPoint(.12f,reach,.014f),rimPoint(.86f,reach,.102f),
             rimPoint(.71f,.11f,.032f),j%3 ? iron : soot);
    }
    drum(.036f,.02f,h+.24f,.146f,.112f,steel);
    for(int d=-1;d<=1;d+=2){
        slab(.625f*d,0,h+.17f,.092f,1.146f,.238f,steel);
        slab(0,d*.517f,h+.136f,1.41f,.112f,.131f,iron);
        const float u=d*.48f;
        for(int i=0;i<4;i++){
            float x=.254f*d+i*.08f*d;
            float z=.117f+.31f*jitter(k+41*i+d);
            tri({x,.582f,h},{x+.086f,.582f,h},{x+.051f,.583f,z},soot);
        }
        wire({u,.66f,h+.18f},{.672f*d,.217f,h+.317f},.273f,.102f,d>0?tar:copper,.037f,6);
        for(int j=-3;j<=3;j++){
            if(!room(2) || (j+4+d+id)%4==0)continue;
            const float dx=.36f+.53f*jitter(k+j*13+d);
            float dz=.17f+.31f*jitter(k+j*29+d);
            rod({d*.651f,j*.14f,h+.304f},{d*dx,j*.139f,h+.31f+dz},.024f,j%2?steel:edge,4);
        }
    }
    const float r=.29f*jitter(k+27);
    wire({-.62f,-.5f,h+.23f},{.54f,r,h+.444f},.122f,.22f,tar,.06f,7);
    glass(.54f,r,h+.444f,.079f,.071f,.058f,hot);
}
}

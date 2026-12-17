// Stage 01 fixtures only. No campaign stats or rules depend on this scene.
namespace demo {
constexpr Color ice=0x70edff, steel=0x526581, ink=0x192338, charcoal=0x2d3e56,
    ivory=0xe6f1f3, orange=0xff722d, gold=0xffbd54;
static void stone(float x,float y,float z,float r,float h,unsigned id,Color c) {
    // All rings start from the same winding so adjacent faces share edges.
    V prev[8]{};
    for(int row=0;row<5;row++){
        float rad[]={0,.72f,1,.81f,0};
        V next[8];
        for(int i=0;i<8;i++){
            int k=row==0||row==4?0:i;
            float a=PI*.25f*(k+.34f*(row&1));
            unsigned key=id*3217+row*651+k;
            float arm=r*rad[row]*(1+jitter(key)*.38f);
            next[i]={x+arm*fcos(a),y+arm*fsin(a)*.89f,z+h*(.5f*(row-2)+.32f*jitter(key+31))};
        }
        if(row)for(int i=0;i<8;i++){
            int j=(i+1)&7;
            if(row>1)tri(prev[i],prev[j],next[i],c);
            if(row<4)tri(next[i],prev[j],next[j],c);
        }
        for(int i=0;i<8;i++)prev[i]=next[i];
    }
}
static void crystal(float x,float y,float z,float h,float r,Color color){
    cyl(x,y,z+h*.26f,r,h*.58f,color,5,r*.84f);
    cyl(x,y,z+h*.72f,r*.84f,h*.34f,color,5,0);
}
static void belt(float t){
    for(int i=0;i<142;i++){
        float a=6.28f*jitter(i+59);
        float extent=6.6f+3.1f*jitter(i+15);
        float x=fcos(a)*extent*1.17f,y=fsin(a)*extent;
        float z=jitter(i+91)*4-2;
        float r=.04f+.28f*(jitter(i+3)+.5f);
        if(i%11==0)r*=2.6f;
        origin(x,y,z,t*.014f+i);
        lum=.58f+.4f*jitter(i+71);
        stone(0,0,0,r,r*.79f,i,0x637397);
        if(i%11==0){
            crystal(0,0,r*.5f,r*.94f,r*.19f,ice);
            crystal(r*.29f,.07f,r*.39f,r*.75f,r*.16f,0x339cfa);
        }
    }
}
static void beacons(int id,float x,float y,float t,bool focus,bool hot,bool lights){
    Color accent=focus?gold:hot?ivory:ice;
    origin(x,y,0,t*.32f);
    if(lights){
        glow(0,0,.03f,1.3f,accent,92);
        for(int i=0;i<3;i++)glow(fcos(i*2*PI/3)*.95f,fsin(i*2*PI/3)*.95f,.046f,.32f,accent,145);
        if(!focus)glow(0,0,.62f,.72f,accent,170);
        return;
    }
    ring(.966f,.033f,accent,72,.025f,true);
    for(int i=0;i<3;i++){
        float a=i*2*PI/3;
        float p=fcos(a),q=fsin(a);
        tri({p*.88f,q*.88f,.04f},{p*1.01f+q*.079f,q*1.01f-p*.079f,.04f},
            {p*1.01f-q*.079f,q*1.01f+p*.079f,.04f},accent);
    }
    origin(x,y,0,id*.7f);
    stone(0,0,-.55f,.81f,.46f,id+81,steel);
    for(int i=0;i<7;i++){
        float a=i*PI*2/7;
        float u=fcos(a),v=fsin(a);
        stone(.67f*u,.67f*v,-.44f,.24f,.2f,i+id,0x728199);
        if(i%3==0)crystal(.73f*u,.73f*v,-.38f,.31f,.1f,accent);
    }
    cyl(0,0,-.2f,.65f,.14f,ink,12,.87f);
    cyl(0,0,-.13f,.87f,.035f,accent,12);
    cyl(0,0,-.05f,.88f,.12f,charcoal,12,.81f);
    cyl(0,0,.01f,.75f,.012f,ink,12);
    ring(.69f,.024f,accent,12,.021f);
    ring(.51f,.024f,steel,24,.02f);
    for(int i=0;i<6;i++){
        float a=i*PI/3;
        box(.807f*fcos(a),.807f*fsin(a),-.023f,.126f,.235f,.16f,steel,a);
        box(.809f*fcos(a),.809f*fsin(a),.062f,.09f,.116f,.018f,accent,a);
    }
    if(focus){
        ring(.36f,.023f,accent,6,.067f);
    }else{
        cyl(0,0,.102f,.3f,.18f,steel,6,.19f);
        cyl(0,0,.21f,.19f,.03f,accent,6);
        float z=.62f+.048f*fsin(t*1.7f+id);
        origin(x,y,z,t*.79f);
        ball(0,0,0,.21f,.21f,.32f,accent,4);
        ring(.32f,-.04f,accent,24,.017f,true);
    }
}

// Faceted hulls made from pairs of bevelled cross sections along the spine.
static void shell(float x1,float x2,float y,float z1,float z2,
                  float w1,float w2,float h1,float h2,Color c){
    static constexpr float yp[]={-.58f,.58f,1,1,.58f,-.58f,-1,-1};
    static constexpr float zp[]={1,1,.44f,-.45f,-1,-1,-.45f,.44f};
    V a[8],b[8];
    for(int i=0;i<8;i++){
        a[i]={x1,y+yp[i]*w1,z1+zp[i]*h1};
        b[i]={x2,y+yp[i]*w2,z2+zp[i]*h2};
    }
    for(int i=0;i<8;i++){
        int j=(i+1)&7;
        quad(a[i],b[i],b[j],a[j],c);
        tri({x1,y,z1},a[i],a[j],c);
        tri({x2,y,z2},b[i],b[j],c);
    }
}

static void hull(float t,bool lights,float thrust){
    if(lights){
        for(int s=-1;s<=1;s+=2){
            glow(-1.43f,s*.79f,.01f,.75f,0x239fff,186);
            glow(-1.34f,s*.79f,.035f,.43f,ice,193);
            glow(-.95f,s*1.12f,.29f,.15f,orange,174);
        }
        glow(-1.18f,0,.06f,.55f,ice,115);
        return;
    }
    // Structural keel, forward taper and canopy.
    shell(-1.08f,1.12f,0,-.06f,-.09f,.39f,.39f,.22f,.19f,ink);
    shell(-.87f,.63f,0,.06f,.04f,.46f,.49f,.23f,.23f,ivory);
    shell(.64f,1.25f,0,0,-.03f,.49f,.32f,.22f,.15f,ivory);
    shell(1.25f,1.58f,0,-.03f,-.06f,.32f,.14f,.15f,.09f,orange);
    shell(.17f,.52f,0,.285f,.316f,.25f,.36f,.07f,.188f,ink);
    shell(.52f,1.11f,0,.316f,.135f,.36f,.236f,.187f,.08f,0x17668d);
    shell(.57f,.889f,0,.477f,.32f,.186f,.14f,.024f,.024f,0x66ccdb);
    shell(.46f,.52f,0,.318f,.318f,.366f,.37f,.185f,.192f,charcoal);
    shell(-.94f,-.38f,0,.257f,.31f,.26f,.26f,.087f,.125f,steel);
    for(int j=0;j<5;j++)box(-.84f+.088f*j,0,.377f+j*.018f,.06f,.27f,.046f,ink);
    box(-.04f,0,.313f,.35f,.48f,.09f,orange);
    tile(-.04f,0,.36f,.06f,.22f,ivory);tile(-.04f,0,.361f,.2f,.06f,ivory);
    shell(-1.22f,-1.08f,0,-.04f,-.04f,.212f,.24f,.16f,.2f,steel);
    shell(-1.34f,-1.225f,0,-.04f,-.04f,.09f,.155f,.07f,.13f,ice);
    for(int s=-1;s<=1;s+=2){
        float p=s*.79f;
        // Wing spars, engine pods, small radiator fins and markings.
        box(-.21f,s*.48f,-.05f,1.1f,.77f,.18f,charcoal);
        box(-.12f,s*.5f,.069f,.75f,.47f,.17f,steel);
        for(int i=0;i<3;i++)box(.22f-i*.12f,s*.48f,.17f,.062f,.18f,.035f,ink);
        shell(-1.1f,.31f,p,0,.018f,.24f,.2f,.247f,.18f,ink);
        shell(-1.01f,-.73f,p,.04f,.04f,.256f,.256f,.24f,.24f,orange);
        shell(-.7f,-.29f,p,.03f,.056f,.246f,.243f,.24f,.23f,ivory);
        shell(-.265f,.57f,p,.052f,-.028f,.24f,.13f,.221f,.12f,ivory);
        shell(-1.23f,-1.11f,p,.007f,0,.18f,.205f,.18f,.2f,steel);
        float jet=.1f*fsin(t*7.f+s)-thrust;
        shell(-1.85f+jet,-1.24f,p,.005f,0,.02f,.156f,.02f,.155f,0x299bef);
        shell(-1.52f+jet*.36f,-1.25f,p,.03f,0,.079f,.165f,.081f,.163f,ice);
        shell(-1.08f,-.67f,s*1.065f,.29f,.04f,.034f,.056f,.13f,.16f,orange);
        box(-1.086f,s*1.06f,.35f,.03f,.081f,.06f,ivory);
        for(int i=0;i<3;i++)box(-.58f+i*.088f,p,.294f,.047f,.195f,.028f,charcoal);
        box(-.113f,p,.266f,.122f,.148f,.017f,orange);
        box(.84f,s*.44f,-.04f,.45f,.061f,.081f,ink);
        box(.87f,s*.47f,-.021f,.23f,.031f,.042f,ice);
    }
    rod({-.69f,-.3f,.19f},{-.87f,-.31f,.731f},.018f,steel);
    ball(-.87f,-.31f,.731f,.039f,.039f,.039f,orange);
}
static void courier(float x,float y,float t,bool lights){
    origin(x,y,1.04f+.055f*fsin(t*1.44f),-.68f);
    hull(t,lights,0);
}
} // namespace demo

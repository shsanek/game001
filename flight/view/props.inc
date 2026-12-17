// Tactical fixtures. Draw the floor under both door leaves, so an open
// threshold is the same walk plane as its adjoining rooms.
namespace fittings {
constexpr Color sea=0x5ffadb,linen=0xeed6aa,iron=0x485b69,coal=0x18202d,orange=0xff7941;
static void panel(float t,bool lights,bool on){
    if(lights){
        glow(0,0,1.70f,.89f,sea,on?150:70+int(35*fsin(3*t)));
        return;
    }
    // Bond the jamb into the door post and mount a reader on each
    // accessible face so a return crossing can operate the same shutter.
    const int start=countV;
    box(0,0,.09f,1.704f,.972f,.20f,coal);
    box(0,0,.837f,1.658f,.616f,1.485f,iron);
    box(0,0,1.577f,1.699f,.714f,.124f,coal);
    box(0,0,1.648f,1.603f,.601f,.045f,linen);
    for(int s=-1;s<=1;s+=2){
        box(.639f*s,0,.79f,.177f,.696f,1.441f,coal);
        for(int j=0;j<3;++j)box(.639f*s,0,.29f+.146f*j,.18f,.704f,.067f,linen);
        box(-.115f,.391f*s,.883f,.797f,.171f,.785f,coal);
        box(-.115f,.484f*s,1.007f,.643f,.025f,.36f,on?sea:0x33cabe);
        for(int j=-1;j<=1;++j)
            box(-.115f+.197f*j,.493f*s,.683f,.109f,.034f,.07f,j?linen:sea);
        box(-.115f,.394f*s,1.31f,.875f,.273f,.119f,linen);
    }
    for(int i=start;i<countV;++i)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(243u<<24);
    tile(-.12f,0,1.672f,.958f,.55f,coal);
    tile(-.12f,0,1.676f,.729f,.421f,sea);
    tile(-.12f,0,1.679f,.414f,.279f,coal);
    tile(-.12f,0,1.681f,.235f,.154f,on?sea:linen);
}
static void gate(float openness,bool lights){
    const Color signal=openness>.83f?sea:0xffae45;
    const int start=countV;
    for(int s=-1;s<=1;s+=2){
        if(lights){
            glow(s*.79f,0,1.86f,.46f,signal,99);
            continue;
        }
        // The leaves slide inside the posts. The header carries the
        // guide rail above helmet height and the central status lamp.
        box(s*.818f,0,.096f,.32f,.745f,.202f,coal);
        box(s*.81f,0,.974f,.234f,.62f,1.948f,iron);
        for(int k=-1;k<=1;k+=2)box(s*.826f,.307f*k,.836f,.16f,.051f,1.176f,coal);
        box(s*.81f,0,1.89f,.29f,.692f,.14f,coal);
        box(s*.81f,0,1.74f,.25f,.64f,.092f,signal);
        float w=.69f*(1-openness);
        if(w>.006f){
            const float m=s*(.70f-w*.5f);
            box(m,0,.926f,w,.35f,1.852f,coal);
            box(m,0,.885f,w,.42f,1.16f,0x486878);
            box(m,0,.13f,w,.43f,.12f,linen);
            box(m,0,1.57f,w,.425f,.094f,iron);
            for(int j=0;j<4;j++)box(m,0,.5f+j*.23f,w*.68f,.441f,.034f,coal);
            box(s*(.7f-w),0,.931f,.048f,.48f,1.862f,signal);
            box(m,0,1.66f,w*.72f,.433f,.051f,signal);
        }
    }
    if(!lights){
        box(0,0,1.973f,1.958f,.392f,.185f,coal);
        box(0,0,2.067f,1.901f,.342f,.085f,iron);
        for(int i=start;i<countV;++i)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(243u<<24);
        tile(0,0,2.113f,.718f,.133f,signal);
        for(int s=-1;s<=1;s+=2){
            tile(s*.792f,0,2.113f,.203f,.31f,signal);
            tile(0,s*.29f,.015f,1.45f,.13f,coal);
            for(int j=-2;j<=2;j++)tile(.261f*j,s*.29f,.021f,.139f,.083f,signal);
        }
    }
}
static void drum(float time,bool lights,float zoom){
    if(lights){
        glow(0,0,1.33f,.92f,orange,80+int(40*fsin(4*time)));
        return;
    }
    int sides=zoom<35?10:16;
    // A bolted charging cradle fixes the cylinder to the loading pad.
    box(0,0,.038f,1.261f,1.084f,.089f,coal);
    for(int s=-1;s<=1;s+=2){
        box(.543f*s,0,.128f,.138f,1.079f,.139f,iron);
        for(int j=-1;j<=1;j+=2)tile(.543f*s,.397f*j,.20f,.119f,.192f,orange);
    }
    cyl(0,0,.61f,.525f,1.22f,0xd53524,sides);
    for(int j=0;j<2;j++){
        float h=.14f+j*.97f;
        cyl(0,0,h,.558f,.176f,coal,sides);
        cyl(0,0,h,.564f,.062f,iron,sides);
        cyl(0,0,.354f+j*.54f,.535f,.096f,0xff9836,sides);
    }
    cyl(0,0,1.204f,.482f,.077f,coal,sides);
    ring(.436f,1.252f,orange,sides,.064f);
    // White charge rune on the lid, repeated around the red shell.
    tri({.13f,-.328f,1.26f},{-.223f,.041f,1.26f},{.073f,.041f,1.26f},linen);
    tri({-.13f,.328f,1.26f},{.223f,-.041f,1.26f},{-.073f,-.041f,1.26f},linen);
    for(int j=0;j<6;j++){
        float a=j*PI/3;
        box(.525f*fcos(a),.525f*fsin(a),.62f,.042f,.115f,.26f,linen,a);
    }
}
static void blast(float age,bool lights,float zoom){
    float fade=sites::ramp(.75f,.07f,age);
    if(!fade)return;
    const float u=sites::ramp(0,.54f,age);
    if(lights){
        glow(0,0,.68f,1.42f+2*u,orange,int(fade*212));
        glow(0,0,.98f,1.21f+u,0xffefbb,int(fade*151));
        return;
    }
    ring(.48f+1.91f*u,.18f,orange,36,.131f*fade);
    ring(.32f+1.84f*u,.28f,linen,36,.073f*fade,true);
    for(int j=0;j<(zoom>24?21:12);j++){
        float a=j*2.39f,reach=.38f+age*(1.71f+2.42f*jitter(j*71));
        float h=.64f+age*(3.25f+3.1f*jitter(j+11))-8.4f*age*age;
        if(h<0)continue;
        float x=fcos(a)*reach,y=fsin(a)*reach;
        ball(x,y,h,.147f*fade,.071f*fade,.13f*fade,j%3?orange:linen,4);
        if(j%2)box(x,y,h*.64f,.23f*fade,.061f*fade,.092f*fade,0x673b35,a+age*7);
    }
}
static void draw(int id,int selected,float time,float zoom,bool lights,const motion::Play& play){
    int kind=int(coord(id,PROP_KIND));
    const bool rubble=coord(id,PROP_SCORCH)==1,visible=coord(id,VISIBLE)==1;
    const V p=motion::at(id);
    if(!kind&&!rubble)return;
    origin(p.x,p.y,p.z);
    const int link=int(coord(id,PROP_LINK));
    bool active=id==selected||link==selected;
    if(kind==DOOR_OPEN||kind==DOOR_SHUT||kind==CONTROL_PANEL){
        origin(p.x,p.y,p.z,coord(id,PROP_AXIS)*PI/3);
        if(!lights||visible){
            if(kind==CONTROL_PANEL)panel(time,lights,active);
            else{
                float f=kind==DOOR_OPEN?1:0;
                if(id==play.door){
                    const float u=sites::ramp(.08f,.71f,play.age);
                    f=play.opening?u:1-u;
                }
                gate(f,lights);
            }
        }
        origin(p.x,p.y,p.z);
        if(!lights&&active)stripe(.856f,.757f,.031f,sea);
        return;
    }
    const auto& shot=play.beats[0];
    const bool pulse=play.count && shot.drum && shot.cell==id;
    const bool fresh=play.count && shot.drum && (pulse || contact(shot.cell,id));
    if(kind==PULSE_DRUM || (pulse && shot.since()<0)){
        if(!lights||visible)drum(time,lights,zoom);
    }else if(rubble && (!fresh || shot.since()>=0)){
        if(!lights){
            // Broken panels, bent struts and glowing cuts are scattered
            // independently on each affected floor tile. Leave the centre
            // low enough for a boot, even at the site of the former drum.
            for(int i=0;i<12;i++){
                const unsigned k=id*97+i;
                const float a=i*PI/6+.48f*jitter(k),r=.51f+.45f*jitter(k+73);
                const float x=r*fcos(a),y=r*fsin(a),w=.27f+.31f*jitter(k+41);
                const float h=.061f+.069f*jitter(k+383);
                disk(x,y,w*.92f,w*.51f,.009f,0x211d22);
                if(i%3==0){
                    rod({x-.22f,y+.06f,.024f},{x,y,.15f},.046f,iron);
                    rod({x,y,.15f},{x+.12f,y-.07f,.035f},.046f,coal);
                }else{
                    const float turn=a+.67f*jitter(k+81);
                    box(x,y,h*.44f,w,.078f,h,i%2?0x465059:0x844638,turn);
                    if(!(i%2))box(x,y,h,w*.66f,.024f,.018f,orange,turn);
                }
            }
            if(kind==BURNT_DRUM){
                disk(0,0,.45f,.45f,.012f,0x1b1416);
                ring(.45f,.059f,iron,14,.109f,true);
                ring(.31f,.042f,0xcc572c,21,.037f,true);
            }
        }
        if(pulse&&visible)blast(shot.since(),lights,zoom);
    }
}
static void warn(int id,int barrel,int actor,float time){
    if(barrel<0 || (barrel!=id && (!contact(barrel,id) || coord(id,COVER)!=OPEN)))return;
    if(!coord(id,VISIBLE))return;
    const bool friendRisk=actor>=0 && readGame(UNIT,actor,SIDE)==CREW;
    const Color tone=actor>=0&&readGame(UNIT,actor,ACTIVE_AEGIS)?sea:friendRisk?0xff3e32:orange;
    depthBias=-.0023f;
    stripe(.87f,.775f-.031f*fsin(time*6),.046f,tone);
    if(actor<0||!friendRisk)return;
    stripe(.724f,.676f,.046f,tone);
}
}

// Tactical cutaway. The outer rooms are visual context only, in the same
// world units as pickScreen. Local +Y always points into the battle hall.
namespace ship {
enum Venue {Dock,Hangar,Freighter};
static Venue kind;
constexpr Color dark=0x12161a,iron=0x30363c,steel=0x555f63,
    copper=0x985e36,brass=0xb88b53,amber=0xffb35d,flame=0xffdba1,
    red=0x963c2b,blue=0x6d99ac;
static Color patina,trim,signal;

// Cull box backs on the CPU. Set aside the alpha byte for the anchored
// metal grain on opaque geometry. Emissive glass bypasses the grain.
static void finish(int start){
    for(int i=start;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(243u<<24);
}
static void slab(float x,float y,float z,float w,float d,float h,Color c,bool lamp=false){
    float a=x-.5f*w,b=x+.5f*w,u=y-.5f*d,v=y+.5f*d,t=z+.5f*h,l=z-.5f*h;
    int start=countV;
    quad({a,u,t},{a,v,t},{b,v,t},{b,u,t},c);
    float side=ry*rc+rx*rs,front=rx*rc-ry*rs;
    float e=side<0?a:b,f=front<0?u:v;
    if(fabsf(side)>.001f)quad({e,u,l},{e,u,t},{e,v,t},{e,v,l},c);
    if(fabsf(front)>.001f)quad({a,f,l},{a,f,t},{b,f,t},{b,f,l},c);
    if(!lamp)finish(start);
}
static void glass(float x,float y,float z,float w,float d,float h,Color c){
    float old=lum;
    lum=1.65f;
    slab(x,y,z,w,d,h,c,true);
    lum=old;
}
// A deep, mitred strip between two nested XZ profiles.
static void web(V a,V b,V c,V d,float depth,Color paint){
    V delta={0,-depth,0};
    V e=sumV(a,delta),f=sumV(b,delta),g=sumV(c,delta),h=sumV(d,delta);
    int start=countV;
    quad(a,b,c,d,paint);quad(e,f,g,h,paint);
    quad(a,b,f,e,paint);quad(d,c,g,h,paint);
    finish(start);
}
static void girder(float x,float z,float u,float v,float y,float thick,float depth,Color c){
    float dx=v-z,dz=x-u,k=.5f*thick/fsqrt(dx*dx+dz*dz+.0001f);
    dx*=k;dz*=k;
    web({x+dx,y,z+dz},{u+dx,y,v+dz},{u-dx,y,v-dz},{x-dx,y,z-dz},depth,c);
}
static void halo(float x,float y,float z,float radius,Color color,int strength){
    float forward=ry*rc+rx*rs,side=rx*rc-ry*rs;
    V p={x,y,z};
    V horizon={side,-forward,0},vertical={-forward*dip,-side*dip,rise};
    auto rim=[&](float a){
        return sumV(p,{radius*(fcos(a)*horizon.x+fsin(a)*vertical.x),
                       radius*(fcos(a)*horizon.y+fsin(a)*vertical.y),
                       radius*fsin(a)*vertical.z});
    };
    Color glass=rgba(color,1)&0xffffff;
    depthBias=-.00043f;
    for(int i=0;i<10&&countV<=MAX_VERTS-3;i++){
        vertex(p,glass|(unsigned(strength)<<24));
        vertex(rim(i*.2f*PI),glass);vertex(rim((i+1)*.2f*PI),glass);
    }
    depthBias=0;
}
static void metalRim(float x,float y,float z,float r,float w,float depth,Color c,int n=16){
    for(int i=0;i<n;i++){
        auto point=[&](int j,float radius){return V{x+fcos(j*2*PI/n)*radius,y,z+fsin(j*2*PI/n)*radius};};
        web(point(i,r),point(i+1,r),point(i+1,r-w),point(i,r-w),depth,c);
    }
}
static void lockwheel(float x,float y,float z,float r,Color metal){
    metalRim(x,y,z,r,.16f*r,.13f,metal);
    metalRim(x,y+.008f,z,r*.32f,r*.31f,.23f,steel,8);
    for(int i=0;i<3;i++){
        float a=i*PI/3,dx=r*.88f*fcos(a),dz=r*.88f*fsin(a);
        girder(x-dx,z-dz,x+dx,z+dz,y-.03f,r*.103f,.068f,metal);
    }
}
// The segmented vault encloses a real opening. Metal flanges run over
// the lintel and down the jambs into the deck sill.
static void arch(float x,float y,float radius,float spring,float crown,
                 float w,float depth,Color c){
    for(int s=-1;s<=1;s+=2){
        float r=radius*s,outer=(radius+w)*s;
        V a={x+r,y,0},b={x+r,y,spring},d={x+outer,y,0},e={x+outer,y,spring+.28f*w};
        web(a,b,e,d,depth,c);
        V f={x+r*.78f,y,spring+crown*.54f};
        V g={x+outer*.78f,y,spring+crown*.54f+.71f*w};
        web(b,f,g,e,depth,c);
        web(f,{x,y,spring+crown},{x,y,spring+crown+1.09f*w},g,depth,c);
    }
}
static void threshold(float x,float y,float w){
    slab(x,y,.012f,2*w,.88f,.022f,dark);
    for(int i=-1;i<=1;i++)
        tile(x,y+.26f*i,.028f,2*w,.074f,steel);
    for(int i=-8;i<=8;i++){
        float n=x+i*w*.11f;
        quad({n-.02f,y+.43f,.029f},{n+.09f,y+.43f,.029f},
             {n+.21f,y+.16f,.029f},{n+.10f,y+.16f,.029f},i%2?copper:brass);
    }
}
// The far doors can be seen through the openside of the bellows.
static void leaves(float x,float y,float radius,float top,Color metal){
    slab(x,y-.15f,top*.5f,2*radius,.24f,top,dark);
    for(int s=-1;s<=1;s+=2){
        float u=x+radius*s*.5f;
        slab(u,y,top*.49f,radius-.043f,.10f,top*.97f,metal);
        slab(u,y+.057f,top*.31f,radius*.81f,.045f,top*.48f,iron);
        slab(u,y+.055f,top*.74f,radius*.81f,.046f,top*.22f,dark);
        for(int i=-1;i<=1;i++)slab(u+i*radius*.19f,y+.083f,top*.74f,radius*.13f,.043f,top*.17f,steel);
        for(int i=0;i<2;i++)girder(u-radius*.35f*s,top*(.1f+i*.41f),u+radius*.38f*s,top*(.19f+i*.24f),y+.104f,.078f,.054f,steel);
        slab(x+s*.097f,y+.098f,top*.49f,.118f,.12f,top*.97f,trim);
    }
    lockwheel(x,y+.33f,top*.39f,.48f,brass);
}
static void hatch(float x,bool open,bool lights){
    const Color c=open?amber:signal;
    for(int s=-1;s<=1;s+=2){
        if(lights){
            halo(x+s*1.65f,.34f,1.31f,.86f,c,85);
            halo(x+s*1.65f,.34f,1.31f,.28f,flame,137);
            continue;
        }
        slab(x+s*1.87f,-.35f,1.69f,.64f,1.26f,3.38f,iron);
        slab(x+s*1.64f,.25f,1.3f,.21f,.17f,2.27f,dark);
        glass(x+s*1.64f,.34f,1.31f,.071f,.058f,.96f,c);
        for(int i=0;i<3;i++)slab(x+s*1.66f,.37f,.42f+.18f*i,.36f,.076f,.11f,trim);
    }
    if(lights){
        halo(x,.09f,3.16f,.83f,c,67);
        return;
    }
    if(!open)leaves(x,-.33f,1.48f,3.08f,patina);
    threshold(x,.11f,1.58f);
    arch(x,.18f,1.27f,1.92f,1.04f,.47f,1.24f,steel);
    arch(x,.21f,1.34f,1.94f,1.09f,.19f,.14f,dark);
    arch(x,.26f,1.37f,1.95f,1.106f,.053f,.17f,brass);
    slab(x,.17f,3.21f,.53f,.38f,.51f,trim);
    glass(x,.372f,3.18f,.31f,.043f,.099f,c);
}
// Flying braces transfer load to deck shoes. The tall, stepped central
// ribs throw a silhouette above the corridor roof.
// Heavy maintenance staples over each truss, flanked by worn standards in
// the dock and chain hoists in the cargo bay.
static void pennant(float x,float h){
    slab(x,.486f,h-.51f,.897f,.071f,.086f,trim);
    int start=countV;
    for(int j=0;j<8;j++){
        float y=.572f+.031f*fsin(j*2.7f);
        float u=x+(j-4)*.087f;
        float z=h-.53f,base=h-2.214f+.083f*fabsf(j-4);
        quad({u,y,z},{u+.088f,y,z},{u+.088f,y+.043f,base+.061f},{u,y+.043f,base},j%3?0x812d27:0x681b1b);
        quad({u,y+.048f,base+.044f},{u+.088f,y+.048f,base+.105f},
             {u+.088f,y+.048f,base+.166f},{u,y+.048f,base+.105f},trim);
    }
    finish(start);
    float z=h-1.19f;
    tri({x,.684f,z+.461f},{x-.065f,.684f,z+.014f},{x+.065f,.684f,z+.014f},brass);
    tri({x,.684f,z-.517f},{x-.066f,.684f,z+.014f},{x+.066f,.684f,z+.014f},brass);
    for(int s=-1;s<=1;s+=2)
        tri({x+s*.274f,.672f,z+.132f},{x,.672f,z-.118f},{x,.672f,z+.057f},brass);
}
static void suspension(float x,float height,Color c){
    auto pt=[&](float t){return V{x+4.08f*t,.231f,height-2.15f*(t-t*t)};};
    for(int j=0;j<12;j++){
        V a=pt(j/12.f),b=pt((j+1)/12.f);
        rod(a,b,.037f,c,4);
        rod(a,suits::blend(a,b,.315f),.055f,trim,4);
    }
}
static void buttress(float x,float h,bool lights){
    if(lights){
        halo(x,.48f,1.04f,.59f,amber,98);
        return;
    }
    slab(x,-.56f,h*.48f,.78f,1.67f,h*.97f,dark);
    slab(x,-.16f,h*.49f,.47f,1.16f,h,patina);
    slab(x,.41f,h*.45f,.142f,.161f,h*.94f,trim);
    slab(x,-.34f,.31f,1.05f,1.59f,.61f,iron);
    slab(x,-.32f,.58f,1.09f,1.65f,.098f,trim);
    for(int s=-1;s<=1;s+=2){
        float u=x+s*.28f;
        girder(u,h*.51f,x+s*1.72f,h*.84f,.12f,.189f,.39f,steel);
        girder(u,h*.55f,x+s*1.72f,h*.88f,.129f,.068f,.42f,trim);
        slab(u,.27f,h*.59f,.134f,.44f,h*.85f,steel);
        for(int i=0;i<3;i++)slab(u,.31f,h*(.22f+.237f*i),.161f,.44f,.153f,trim);
    }
    if(kind==Dock&&fabsf(x)>3&&fabsf(x)<10)pennant(x,h);
    // A forged finial with a copper cap.
    slab(x,-.24f,h,.83f,1.44f,.18f,iron);
    slab(x,-.34f,h+.094f,.58f,1.13f,.073f,trim);
    cyl(x,-.37f,h+.34f,.27f,.423f,steel,4,.059f);
    cyl(x,-.37f,h+.642f,.071f,.24f,trim,5,.008f);
    slab(x,.454f,1.08f,.331f,.154f,.722f,dark);
    glass(x,.54f,1.085f,.157f,.066f,.484f,flame);
    for(int i=-1;i<=1;i++)slab(x,.591f,1.08f+.223f*i,.334f,.09f,.048f,brass);
}
// Illuminated lancets, divided by bronze mullions. Overlapping recessed
// reveals allow the wall to read at both normal scale and a tight camera.
static void lancets(float x,bool lights){
    if(lights){
        halo(x,-.24f,2.1f,1.64f,signal,58);
        return;
    }
    for(int i=-1;i<=1;i++){
        float u=x+i*.81f,h=i?2.36f:2.86f;
        arch(u,-.28f,.271f,h,.55f,.109f,.23f,trim);
        slab(u,-.537f,1.68f,.559f,.16f,1.98f,dark);
        for(int j=-1;j<=1;j++){
            float v=u+.154f*j;
            glass(v,-.422f,h*.5f+.612f,.125f,.041f,h-1.11f,signal);
            tri({v-.062f,-.421f,h+.046f},{v+.062f,-.421f,h+.046f},{u,-.421f,h+.49f},signal);
        }
        for(int j=0;j<3;j++)
            slab(u,-.36f,1.33f+j*.421f,.61f,.088f,.061f,patina);
    }
    slab(x,-.27f,.55f,3.55f,.57f,1.10f,iron);
    slab(x,-.21f,1.083f,3.69f,.59f,.104f,trim);
    for(int i=-3;i<=3;i++)slab(x+i*.46f,.036f,.57f,.29f,.126f,.692f,patina);
}
static void turbine(float x,bool lights){
    if(lights){halo(x,-.03f,1.91f,1.22f,signal,57);return;}
    metalRim(x,-.45f,1.9f,1.47f,1.46f,.21f,dark);
    metalRim(x,-.31f,1.9f,1.27f,.121f,.24f,trim);
    for(int j=0;j<18;j++){
        float a=j*PI/9;
        auto at=[&](float t,float r,float y){return V{x+r*fcos(a+t),y,1.9f+r*fsin(a+t)};};
        quad(at(0,.41f,-.093f),at(.46f,1.19f,-.21f),at(.735f,1.19f,-.34f),at(.32f,.47f,-.174f),steel);
        quad(at(.04f,1.29f,-.28f),at(.24f,1.29f,-.28f),at(.24f,1.35f,-.28f),at(.04f,1.35f,-.28f),signal);
    }
    metalRim(x,-.171f,1.9f,1.39f,.075f,.22f,steel,18);
    for(int s=-1;s<=1;s+=2){
        slab(x+s*1.39f,-.084f,1.89f,.134f,.23f,1.36f,iron);
        for(int j=-1;j<=1;j++)glass(x+s*1.41f,.046f,1.89f+j*.244f,.079f,.061f,.147f,signal);
    }
    metalRim(x,-.084f,1.9f,.456f,.412f,.32f,steel,10);
    metalRim(x,-.019f,1.9f,.33f,.081f,.12f,brass,10);
}
static void tanks(float x,bool lights){
    if(lights){halo(x,.08f,1.55f,.83f,amber,71);return;}
    for(int s=-1;s<=1;s+=2){
        int start=countV;
        float u=x+s*.79f;
        cyl(u,-.55f,1.42f,.657f,2.83f,copper,10);
        cyl(u,-.55f,3.03f,.657f,.39f,steel,10,.33f);
        cyl(u,-.55f,3.32f,.22f,.19f,iron,8);
        for(int i=0;i<4;i++)cyl(u,-.55f,.23f+i*.813f,.693f,.099f,iron,10);
        rod({u,-.55f,3.43f},{u-s*.45f,-.55f,3.84f},.116f,trim,6);
        finish(start);
        for(int j=-1;j<=1;j++)slab(u+j*.257f,.027f,1.51f,.063f,.209f,2.53f,steel);
        slab(u,.132f,1.427f,.305f,.141f,.74f,dark);
        glass(u,.219f,1.427f,.093f,.041f,.56f,flame);
    }
    lockwheel(x,.284f,1.65f,.359f,red);
    for(int i=0;i<3;i++)rod({x-1.57f,.21f,.31f+i*.166f},{x+1.57f,.21f,.31f+i*.166f},.066f,steel);
}
static void vault(float x,int pattern,bool lights){
    if(!lights){
        slab(x,-1.11f,2.02f,4.14f,.44f,4.05f,iron);
        slab(x,-.61f,3.86f,4.14f,.89f,.44f,patina);
        slab(x,-.62f,4.09f,4.13f,.137f,.16f,trim);
        slab(x,-.73f,.174f,4.14f,1.64f,.35f,steel);
        for(int i=-3;i<=3;i++){
            slab(x+i*.46f,-.39f,4.15f,.23f,.69f,.167f,iron);
            tile(x+i*.46f,-.39f,4.238f,.089f,.113f,trim);
            slab(x+i*.444f,.063f,.313f,.228f,.179f,.299f,iron);
        }
        arch(x,-.019f,1.458f,2.56f,1.22f,.197f,.51f,steel);
        arch(x,.018f,1.477f,2.572f,1.239f,.047f,.085f,trim);
    }
    if(pattern==0)lancets(x,lights);
    if(pattern==1)turbine(x,lights);
    if(pattern==2)tanks(x,lights);
}
// Saw-cut side of a pressure wall, exposing service conduits in their
// chases. The entire profile fits below the line of sight to the last row.
static void sill(float x,float w,bool lights){
    if(lights){
        halo(x,.062f,.195f,.58f,amber,68);
        return;
    }
    slab(x,-.79f,-.057f,w,1.63f,.311f,dark);
    slab(x,-.017f,.047f,w,.195f,.254f,patina);
    slab(x,-1.47f,.043f,w,.21f,.25f,steel);
    for(int j=0;j<3;j++){
        float u=-.27f-.38f*j;
        rod({x-.5f*w,u,.061f},{x+.5f*w,u,.061f},j==1?.186f:.101f,j==1?iron:trim,7);
    }
    for(int j=-1;j<=1;j++){
        float u=x+j*w*.36f;
        slab(u,-.74f,.154f,.164f,1.53f,.28f,steel);
        slab(u,-.74f,.289f,.18f,.65f,.049f,iron);
    }
    glass(x,.022f,.183f,.36f,.118f,.044f,amber);
}
static bool inView(float x,float y,float reach){
    float px=ox+x*rc-y*rs,py=oy+x*rs+y*rc;
    return fabsf(px*rx-py*ry)<1/sx+reach&&fabsf((px*ry+py*rx)*dip-originY/sy)<1/sy+reach+3.16f;
}
static void gallery(int s,bool lights){
    origin(0,-s*7.61f,0,s==1?0:PI);
    bool cut=rx*s<-.019f;
    if(!cut)for(int j=-3;j<=3;j++)
        if(inView(j*4.08f,0,2.53f))buttress(j*4.08f,4.03f+.377f*(j%2==0),lights);
    for(int j=-3;j<3;j++){
        float x=(j+.5f)*4.08f;
        if(!inView(x,0,3.04f))continue;
        if(!cut&&!lights&&kind!=Hangar)suspension(x-2.04f,4.01f,kind==Dock?iron:copper);
        if(cut)sill(x,4.08f,lights);
        else if((s==1&&(j==1||j==-2))||(s==-1&&j==-1))
            hatch(x,s==1&&j==1,lights);
        else{
            const int pattern=kind==Dock?(j==0?1:0):kind==Hangar?(j==-1?2:1):(j==-3?0:j==0?1:2);
            vault(x,pattern,lights);
        }
    }
}
// A sealed, telescopic boarding bridge. The near half of the flexible
// canopies is removed in section, exposing the deck and locking rails.
static void sleeve(int side,bool cut,bool lights,float t){
    Color warning=side==1?0xff772f:signal;
    float pulse=side==1?.86f+.14f*fsin(3*t):1;
    if(!lights){
        slab(0,-3.87f,-.243f,5.63f,7.88f,.422f,iron);
        slab(0,-3.75f,-.042f,3.98f,7.56f,.071f,steel);
        for(int s=-1;s<=1;s+=2){
            slab(s*1.41f,-3.77f,.004f,.26f,7.52f,.018f,dark);
            slab(s*1.41f,-3.77f,.018f,.062f,7.52f,.021f,brass);
            // Lowered side shields reveal the corrugated casing and walk.
            slab(s*2.39f,-3.72f,.474f,.44f,7.4f,1.31f,dark);
            int feed=countV;
            rod({s*2.38f,-.21f,1.19f},{s*2.38f,-7.76f,1.19f},.12f,patina,7);
            rod({s*2.88f,-.21f,.54f},{s*2.88f,-7.76f,.54f},.19f,copper,7);
            if(fieldView::precinct)finish(feed);
        }
        for(int i=1;i<=29;i++){
            float y=-i*.247f;
            tile(0,y,-.002f,2.38f,.04f,iron);
            for(int s=-1;s<=1;s+=2)
                slab(s*2.32f,y,.523f,.895f,.128f,1.12f,patina);
        }
        leaves(0,-7.22f,2.36f,3.16f,side==1?red:steel);
        arch(0,-6.84f,1.94f,1.92f,1.25f,.37f,.87f,iron);
        threshold(0,-6.31f,1.91f);
        threshold(0,-.076f,1.94f);
        if(side!=1&&!cut)leaves(0,-.57f,1.895f,3.42f,patina);
    }
    for(int j=0;j<=4;j++){
        float y=-j*1.42f;
        bool canopy=(!j&&!cut)||j>=4;
        for(int s=-1;s<=1;s+=2){
            if(lights){
                halo(s*1.83f,y,.58f,.81f,warning,int(88*pulse));
                continue;
            }
            slab(s*2.33f,y,.61f,1.08f,.52f,1.40f,iron);
            slab(s*2.33f,y,1.26f,1.18f,.59f,.14f,trim);
            slab(s*2.14f,y,.516f,.86f,.29f,1.32f,steel);
            glass(s*1.695f,y+.08f,.58f,.12f,.29f,.35f,warning);
        }
        if(!canopy)continue;
        if(!lights){
            for(int s=-1;s<=1;s+=2){
                slab(s*1.716f,y-.22f,.923f,.16f,.32f,1.679f,red);
                for(int i=0;i<4;i++){
                    slab(s*1.72f,y-.173f,.294f+i*.39f,.204f,.406f,.102f,iron);
                    slab(s*(.55f+.063f*i),y+.08f,3.779f-.024f*i,.041f,.83f,.244f,steel);
                }
                slab(s*1.561f,y-.372f,1.12f,.101f,.167f,1.77f,steel);
                slab(s*1.559f,y-.45f,1.21f,.112f,.149f,.309f,brass);
            }
        }
        if(lights){
            halo(0,y+.592f,3.75f,1.3f,warning,int(114*pulse));
            if(!j)for(int s=-1;s<=1;s+=2){
                halo(s*2.028f,y+.587f,1.63f,1.033f,warning,int(81*pulse));
                halo(s*2.028f,y+.587f,1.63f,.351f,warning,int(96*pulse));
            }
            halo(0,y+.34f,3.58f,.448f,flame,127);
            continue;
        }
        arch(0,y+.27f,1.805f,2.14f,1.19f,.686f,.82f,iron);
        arch(0,y+.328f,1.831f,2.14f,1.228f,.309f,.91f,patina);
        arch(0,y+.386f,2.013f,2.17f,1.379f,.067f,1.03f,brass);
        slab(0,y-.06f,3.78f,1.124f,1.13f,.564f,dark);
        slab(0,y+.04f,3.83f,.961f,1.03f,.495f,trim);
        slab(0,y+.131f,4.09f,.667f,.68f,.052f,dark);
        for(int j=-1;j<=1;j++)slab(j*.167f,y+.139f,4.134f,.093f,.49f,.096f,steel);
        for(int s=-1;s<=1;s+=2){
            slab(s*.393f,y+.51f,3.895f,.128f,.15f,.456f,steel);
            for(int j=0;j<=1;j++)slab(s*.392f,y+.595f,4.037f-.298f*j,.069f,.038f,.064f,dark);
        }
        glass(0,y+.568f,3.75f,.619f,.067f,.144f,warning);
        for(int s=-1;s<=1;s+=2){
            slab(s*2.013f,y+.319f,1.62f,.35f,.239f,1.461f,dark);
            slab(s*2.341f,y+.217f,1.97f,.26f,.39f,1.52f,trim);
            slab(s*2.341f,y+.416f,1.97f,.15f,.051f,1.19f,iron);
            for(int j=-1;j<=1;j++)slab(s*2.342f,y+.462f,1.97f+.362f*j,.171f,.047f,.104f,steel);
            girder(s*2.18f,2.48f,s*1.392f,3.295f,y+.371f,.208f,.62f,iron);
            girder(s*2.18f,2.48f,s*1.392f,3.295f,y+.426f,.082f,.14f,trim);
            glass(s*2.028f,y+.436f,1.69f,.105f,.126f,1.172f,warning);
            for(int i=0;i<4;i++)
                slab(s*2.024f,y+.512f,1.122f+.369f*i,.258f,.145f,.031f,steel);
        }
    }
}
// Steam vents from the locking pins. Gradual falloff in the light pass
// keeps the boarding floor legible when the sleeve faces the camera.
static void vapor(float time){
    for(int s=-1;s<=1;s+=2){
        for(int i=0;i<11;i++){
            float phase=(time*.28f+i/11.f);
            phase-=int(phase);
            float x=s*(1.71f-.32f*phase+.146f*fsin(phase*6.28f+i*1.52f));
            float y=.11f+phase*.91f;
            float z=.084f+phase*phase*.89f;
            float r=.23f+phase*.54f;
            halo(x,y,z,r,0xc0ad9a,int(10*(1-phase)));
        }
        // Stray metallic motes glint in the amber light of the seal.
        for(int i=0;i<15;i++){
            unsigned k=hash(271+i*13+s);
            float t=time*(.111f+jitter(k)*.073f)+jitter(k+1)+.5f;
            t-=int(t);
            float x=s*(1.21f+1.23f*jitter(k+2)+.18f*fsin(t*6.28f));
            float y=.28f+.47f*t+.93f*jitter(k+3);
            halo(x,y,.031f+t*2.39f,.026f,flame,int(171*fsin(t*PI)));
        }
    }
}
static void transverse(int side,bool lights,float t){
    origin(12.24f*side,0,0,PI*.5f*side);
    bool cut=ry*side>.019f;
    if(inView(0,-2.83f,6.85f)){
        sleeve(side,cut,lights,t);
        if(side==1&&lights)vapor(t);
    }
    for(int s=-1;s<=1;s+=2){
        if(!inView(s*5.31f,0,4.52f))continue;
        if(cut){
            sill(s*5.12f,5.24f,lights);
            continue;
        }
        buttress(s*2.91f,4.56f,lights);
        vault(s*5.06f,(int(kind)+s+3)%3,lights);
        if(!lights){
            slab(s*7.23f,-.48f,1.96f,.71f,1.42f,3.95f,iron);
            for(int k=0;k<4;k++)
                rod({s*(6.55f+.154f*k),-.22f,.01f},{s*(6.55f+.154f*k),-.22f,3.71f},.071f,k==0?copper:steel);
        }
    }
}
static void boundary(int side,int team){
    V u=corner(side,.955f,.008f),v=corner(side+1,.955f,.008f);
    V a=corner(side,.91f,.008f),b=corner(side+1,.91f,.008f);
    quad(suits::blend(u,v,.21f),suits::blend(u,v,.79f),suits::blend(a,b,.79f),suits::blend(a,b,.21f),team==CREW?0x76aebc:0xc07455);
}
// Maintenance crawlways, quay extensions and machinery well outside the
// 117 selectable cells. The cross sections are dark to separate playable
// deck from the lower mezzanines, even when the map is rotated or panned.
static void pipe(V a,V b,float r,Color metal){
    int start=countV;
    rod(a,b,r,metal,8);
    rod(a,suits::blend(a,b,.055f),r*1.16f,iron,8);
    rod(b,suits::blend(b,a,.055f),r*1.16f,iron,8);
    finish(start);
}
static void aisle(float x,bool lights){
    if(!lights){
        slab(x,-4.65f,-.163f,3.8f,9.49f,.31f,iron);
        for(int j=0;j<20;j++){
            float y=-j*.45f-.42f;
            tile(x,y,.002f,2.4f,.384f,j%3?steel:patina);
            for(int s=-1;s<=1;s+=2)tile(x+s*.87f,y,.009f,.051f,.408f,trim);
        }
        leaves(x,-8.58f,1.52f,2.82f,red);
        for(int s=-1;s<=1;s+=2)
            slab(x+s*1.68f,-4.84f,.72f,.59f,8.05f,2.4f,dark);
    }
    for(int j=0;j<4;j++){
        float y=-1.38f-1.97f*j;
        for(int s=-1;s<=1;s+=2){
            if(lights){
                halo(x+s*1.16f,y,.074f,1.02f,amber,119);
                halo(x+s*1.18f,y,.124f,.36f,flame,104);
                continue;
            }
            slab(x+s*1.44f,y,.933f,.31f,.42f,2.05f,patina);
            glass(x+s*1.19f,y,.021f,.194f,.61f,.041f,flame);
            glass(x+s*1.27f,y+.023f,.634f,.038f,.151f,.98f,amber);
        }
        if(!lights&&j>=2){
            arch(x,y,1.27f,1.54f,.981f,.193f,.29f,steel);
            arch(x,y+.037f,1.26f,1.52f,.971f,.044f,.331f,trim);
        }
    }
}
static void reservoir(float x,float y,float z,float r,bool lights){
    if(lights){halo(x+r*.31f,y+r*.49f,z+.26f,r*.67f,amber,76);return;}
    int start=countV;
    cyl(x,y,z-1.17f,r,2.15f,patina,16);
    cyl(x,y,z-.18f,r*1.07f,.29f,iron,16);
    cyl(x,y,z,r,.25f,steel,16,r*.72f);
    cyl(x,y,z+.16f,r*.68f,.135f,iron,14);
    cyl(x,y,z+.29f,r*.35f,.2f,trim,10);
    cyl(x,y,z+.41f,r*.301f,.086f,dark,10);
    for(int i=0;i<8;i++){
        float a=PI*i*.25f;
        V p={x+r*.62f*fcos(a),y+r*.62f*fsin(a),z+.23f};
        V q={x+r*1.026f*fcos(a),y+r*1.026f*fsin(a),z-.06f};
        rod(p,q,.064f,copper,4);
        cyl(p.x,p.y,p.z+.033f,.081f,.094f,steel,6);
    }
    finish(start);
    for(int i=0;i<3;i++)glass(x+r*(.29f+i*.109f),y+r*.49f,z+.242f,.051f,.18f,.035f,amber);
}
static void shipment(float x,float y,float z,Color paint){
    slab(x,y,z-.47f,2.67f,1.64f,.932f,iron);
    slab(x,y,z-.49f,2.72f,1.69f,.667f,paint);
    slab(x,y,z,2.47f,1.48f,.097f,paint);
    for(int s=-1;s<=1;s+=2){
        slab(x+s*.93f,y,z-.41f,.159f,1.74f,1.018f,dark);
        slab(x+s*.93f,y,z+.121f,.094f,1.77f,.043f,steel);
        for(int u=-1;u<=1;u+=2){
            slab(x+s*1.27f,y+u*.777f,z-.4f,.207f,.193f,1.14f,steel);
            tile(x+s*1.27f,y+u*.777f,z+.171f,.095f,.099f,dark);
        }
    }
    for(int j=-4;j<=4;j++)slab(x+j*.18f,y,z+.078f,.09f,1.14f,.041f,iron);
    slab(x-.31f,y-.22f,z+.102f,.628f,.41f,.037f,trim);
    for(int i=0;i<3;i++)tile(x-.31f,y-.24f+i*.084f,z+.123f,.439f,.041f,iron);
}
// Parked skiffs are suspended on docking cradles in the hangar margins.
static void skiff(float x,float y){
    int start=countV;
    V nose={x,y-2.37f,.06f},tail={x,y+1.67f,.581f};
    for(int s=-1;s<=1;s+=2){
        V bow={x+s*.37f,y-.78f,.11f},stern={x+s*.578f,y+1.745f,.28f};
        V wing={x+s*1.57f,y+.55f,.08f},fin={x+s*1.43f,y+1.287f,.17f};
        tri(nose,bow,tail,steel);tri(bow,tail,stern,patina);
        quad(bow,wing,fin,stern,steel);
        quad(suits::blend(bow,wing,.64f),suits::blend(bow,wing,.69f),
             suits::blend(stern,fin,.69f),suits::blend(stern,fin,.64f),trim);
        rod({x+s*.72f,y+.15f,.295f},{x+s*.72f,y+1.48f,.383f},.23f,patina,8);
        rod({x+s*.72f,y+1.28f,.38f},{x+s*.72f,y+1.63f,.394f},.271f,iron,8);
        tri({x+s*.29f,y+.27f,.32f},{x+s*.64f,y+1.88f,1.22f},stern,steel);
        tri(wing,fin,{x+s*1.46f,y+1.344f,.72f},copper);
    }
    ball(x,y-.59f,.373f,.322f,.84f,.327f,dark,9);
    finish(start);
    glass(x,y-.71f,.647f,.057f,.326f,.044f,blue);
}
static void pumpRoom(float x,int pattern,bool lights){
    if(!lights){
        slab(x,-4.311f,-.724f,4.049f,5.88f,.11f,dark);
        slab(x+1.949f,-4.7f,.071f,.213f,6.17f,1.55f,iron);
        slab(x+1.948f,-4.66f,.864f,.264f,6.24f,.144f,steel);
        slab(x,-7.471f,.41f,4.148f,.43f,2.44f,patina);
        for(int s=-1;s<=1;s+=2){
            float u=x+s*1.52f;
            pipe({u,-1.69f,-.31f},{u,-6.74f,-.31f},.181f,steel);
            for(int j=0;j<4;j++)slab(u,-2.066f-j*1.29f,-.07f,.631f,.19f,.32f,iron);
        }
        for(int j=0;j<7;j++){
            slab(x,-2.079f-.72f*j,-.472f,2.43f,.57f,.061f,patina);
            tile(x,-2.344f-.72f*j,-.436f,2.37f,.044f,steel);
        }
    }
    if(pattern==0){
        reservoir(x,-3.47f,.72f,1.16f,lights);
        if(!lights){
            pipe({x,-3.47f,1.137f},{x,-5.27f,1.174f},.25f,steel);
            pipe({x,-5.27f,1.174f},{x+.89f,-6.23f,.31f},.25f,trim);
            for(int s=-1;s<=1;s+=2){
                pipe({x+s*.77f,-4.38f,.051f},{x+s*.77f,-7.1f,.051f},.19f,copper);
                pipe({x+s*1.17f,-2.11f,-.27f},{x+s*1.17f,-5.84f,-.27f},.099f,steel);
            }
        }
    }else if(pattern==1){
        if(!lights)skiff(x,-4.17f);
    }else{
        if(!lights){
            shipment(x,-2.93f,.567f,red);
            shipment(x,-4.81f,.567f,copper);
            shipment(x,-6.49f,.567f,patina);
            shipment(x,-5.47f,1.68f,red);
        }
    }
    for(int s=-1;s<=1;s+=2){
        if(lights){halo(x+s*1.67f,-3.77f,.45f,.68f,amber,71);continue;}
        glass(x+s*1.682f,-3.77f,.422f,.14f,.47f,.16f,flame);
    }
}
static void wing(int s,bool lights){
    origin(0,-s*7.61f,0,s==1?0:PI);
    lum=.45f;
    if(inView(6.12f,-4.24f,6.12f))aisle(6.12f,lights);
    for(int j=-3;j<3;j++){
        if(j==1)continue;
        float x=(j+.5f)*4.08f;
        if(!inView(x,-4.47f,4.16f))continue;
        int pattern=kind;
        if(kind==Freighter&&j==-2)pattern=0;
        if(kind==Dock&&j==-2)pattern=2;
        if(kind==Hangar&&j%2)pattern=0;
        pumpRoom(x,pattern,lights);
    }
    if(lights)return;
    for(int u=-1;u<=1;u+=2){
        float x=u*17.68f;
        if(!inView(x,1.6f,12.41f))continue;
        slab(x,-.94f,-.89f,10.17f,12.83f,.61f,dark);
        slab(x-u*4.76f,-.82f,.02f,.76f,13.16f,.66f,patina);
        for(int j=-4;j<=4;j++){
            float y=j*1.396f-.81f;
            slab(x-u*4.74f,y,.36f,.61f,1.22f,.13f,iron);
            slab(x-u*4.74f,y,.44f,.31f,.62f,.07f,steel);
        }
        for(int j=0;j<3;j++)slab(x+u*4.62f,-.73f+j*4.45f,.18f,.61f,4.26f,1.42f,iron);
        // Outside the sleeve is a double-walled engine trench. Members
        // tie across banks of copper ducts travelling up into the vaults.
        for(int i=0;i<6;i++){
            float v=x+u*(-3.82f+1.26f*i);
            Color col=i%3==0?copper:i%3==1?patina:steel;
            pipe({v,4.63f,-.345f},{v,-5.11f,-.345f},i%2?.32f:.48f,col);
            pipe({v,-5.11f,-.345f},{v+u*1.891f,-7.22f,-.345f},i%2?.32f:.48f,col);
            for(int j=0;j<4;j++)
                rod({v,3.14f-j*2.15f,-.345f},{v,2.95f-j*2.15f,-.345f},i%2?.38f:.554f,iron,8);
        }
        for(int k=-1;k<=1;k++){
            slab(x,k*4.16f,.296f,9.78f,.43f,.46f,iron);
            slab(x,k*4.16f,.518f,9.83f,.11f,.058f,steel);
            for(int j=0;j<5;j++)slab(x-3.68f+j*1.86f,k*4.16f,.453f,.701f,.66f,.281f,patina);
        }
        for(int k=0;k<2;k++){
            float v=x+u*(-2.84f+k*3.794f);
            slab(v,1.99f,.849f,2.83f,3.39f,.49f,iron);
            reservoir(v,1.99f,1.34f,1.21f,false);
            for(int i=0;i<3;i++)pipe({v+u*(.21f+i*.31f),.561f,.68f},{v+u*(.21f+i*.31f),-1.461f,.68f},.121f,i%2?steel:trim);
        }
        for(int k=0;k<2;k++)shipment(x+u*(.223f+3.121f*k),-3.18f,1.14f,patina);
    }
    // Deep structure beyond the aisle, receding into darkness.
    lum=.251f;
    for(int j=-4;j<=4;j++){
        float x=j*5.77f;
        if(!inView(x,-12.39f,10.36f))continue;
        slab(x,-12.6f,-.92f,5.55f,10.92f,1.55f,iron);
        slab(x,-7.21f,.31f,5.77f,.32f,1.81f,steel);
        for(int i=0;i<6;i++){
            float y=-8.29f-i*1.52f;
            slab(x,y,.15f,5.18f,1.37f,.78f,patina);
            slab(x,y+.183f,.503f,3.78f,.653f,.317f,iron);
            if(i%2==0)tile(x,y+.186f,.666f,1.64f,.061f,trim);
        }
        for(int i=-1;i<=1;i++)rod({x+i*.471f,-7.44f,.83f},{x+i*.471f,-17.71f,.83f},.22f,i==0?trim:steel,6);
    }
}

// Dim repeating frame bays at the far ends of the hull and the
// approaching vessel. A structural endplate takes the engine ducts.
static void extension(int s){
    origin(19.52f*s,0,0,s*.5f*PI);
    if(!inView(0,-5,18.3f))return;
    lum=.32f;
    slab(0,-5.95f,-.591f,27.7f,11.64f,.96f,iron);
    for(int i=-3;i<=3;i++){
        float x=i*3.86f;
        float y=i==0?-1.42f:-3.67f;
        slab(x,y,1.12f,3.8f,1.21f,2.38f,iron);
        slab(x,y+.13f,2.23f,3.34f,.78f,.36f,i?patina:red);
        for(int j=-1;j<=1;j++){
            slab(x+j*.812f,y+.62f,1.28f,.557f,.47f,2.25f,steel);
            pipe({x+j*.812f,y-.36f,1.01f},{x+j*.812f,-11.27f,1.01f},.296f,j?patina:trim);
        }
        for(int j=0;j<3;j++)
            slab(x,-5.9f-j*2.35f,1.41f,3.81f,.25f,.31f,steel);
        if(!i){
            for(int j=0;j<3;j++)slab(x,y-.861f-j*.23f,1.94f,3.574f,.116f,1.3f,red);
            for(int j=-1;j<=1;j++)glass(x+j*.346f,y-.63f,2.243f,.167f,.24f,.067f,s>0?amber:blue);
        }
    }
}
#include "wide-ship.inc"
static void interior(int site,int location,float time,bool lights){
    kind=site==REEF?Dock:(location&1?Freighter:Hangar);
    patina=kind==Dock?0x555458:kind==Hangar?0x505e67:0x735147;
    trim=kind==Dock?brass:kind==Hangar?0x889393:copper;
    signal=kind==Dock?flame:kind==Hangar?0x95c6d9:amber;
    if(!lights){
        origin();
        int start=countV;
        tile(0,0,-8,140,140,0x080a0e);
        finish(start);
        tile(0,0,-.65f,65,58,0x090c11);
        tile(0,0,-.021f,24.52f+2*fieldView::marginX,15.26f+2*fieldView::marginZ,0x404547);
        for(int i=countV-6;i<countV;i++)vertices[i].rgba=((244u+kind)<<24)|0x538080;
    }
    for(int s=-1;s<=1;s+=2){
        if(fieldView::wide){extendedHull(s,lights,time);continue;}
        if(!lights)extension(s);
        wing(s,lights);
        gallery(s,lights);
        transverse(s,lights,time);
    }
}
static void walkingSurface(int id,int level,int terrain,int obstacle){
    // Local xy drives the contact shadow only. Plates, seams, grime and
    // reflections continue in world space across same-height neighbours.
    unsigned contact=!coord(id,VISIBLE)?8:coord(id,OCCUPANT)>=0?83:
        obstacle!=OPEN?204:terrain!=PLAIN?122:55;
    auto emit=[&](V v){
        unsigned u=unsigned(v.x*127.5f+128),w=unsigned(v.y*127.5f+128);
        vertex(v,((244u+kind)<<24)|(contact<<16)|(w<<8)|u);
    };
    for(int i=0;i<6;i++)if(countV<=MAX_VERTS-3){
        emit({0,0,0});emit(corner(i,1,0));emit(corner(i+1,1,0));
    }
    if(!level)return;
    for(int i=0;i<6;i++){
        int next=neighbor(id,i);
        float bottom=next<0?-oz-.052f:coord(next,Y)-oz;
        if(bottom>=0)continue;
        auto edgeStrip=[&](float a,float b,float u,float v,Color c){
            quad(corner(i,a,u),corner(i+1,a,u),corner(i+1,b,v),corner(i,b,v),c);
        };
        edgeStrip(1,1,bottom,-.04f,dark);
        if(fieldView::count>340){edgeStrip(1,.93f,-.04f,.003f,trim);continue;}
        edgeStrip(1.003f,1.003f,bottom+.04f,-.11f,patina);
        edgeStrip(1,.95f,-.041f,.003f,steel);
        edgeStrip(.95f,.91f,.003f,.003f,trim);
        for(int j=0;j<3;j++){
            V a=suits::blend(corner(i,1.015f,-.21f),corner(i+1,1.015f,-.21f),.135f+.32f*j);
            V b=a;b.z=-.048f;
            rod(a,b,.033f,steel,4);
        }
    }
}
// Removable cargo pallets and cylindrical heat exchangers. The contact
// surface remains at the measured 0.64 / 1.28 clearance used for picking.
static void cargo(float z,Color paint){
    slab(0,0,z+.31f,.926f,.777f,.61f,iron);
    slab(0,0,z+.29f,.95f,.794f,.41f,paint);
    for(int s=-1;s<=1;s+=2){
        slab(s*.337f,0,z+.322f,.09f,.832f,.61f,dark);
        slab(s*.337f,0,z+.609f,.061f,.825f,.057f,steel);
        slab(0,s*.412f,z+.315f,.449f,.043f,.231f,iron);
        slab(-.065f,s*.438f,z+.323f,.158f,.031f,.121f,trim);
        for(int t=-1;t<=1;t+=2){
            slab(s*.437f,t*.356f,z+.294f,.101f,.135f,.58f,steel);
            slab(s*.435f,t*.356f,z+.524f,.138f,.146f,.136f,brass);
            tile(.43f*s,.35f*t,z+.623f,.046f,.046f,dark);
        }
    }
    slab(0,0,z+.594f,.541f,.658f,.061f,paint);
    tile(0,-.013f,z+.628f,.35f,.392f,iron);
    for(int j=-1;j<=1;j++){
        float x=j*.089f;
        quad({x-.082f,-.161f,z+.631f},{x-.031f,-.161f,z+.631f},
             {x+.087f,.13f,z+.631f},{x+.038f,.13f,z+.631f},brass);
    }
}
static void exchanger(){
    int start=countV;
    cyl(0,0,.088f,.477f,.139f,steel,10);
    cyl(0,0,.18f,.45f,.142f,iron,10,.39f);
    cyl(0,0,.631f,.362f,.861f,copper,12);
    for(int i=0;i<3;i++)cyl(0,0,.297f+i*.331f,.405f,.064f,brass,12);
    for(int i=0;i<6;i++){
        float a=i*PI/3;
        float x=.392f*fcos(a),y=.392f*fsin(a);
        rod({x,y,.131f},{x,y,1.076f},.062f,steel,6);
    }
    cyl(0,0,1.07f,.439f,.119f,iron,12);
    cyl(0,0,1.146f,.427f,.069f,trim,12,.342f);
    cyl(0,0,1.199f,.323f,.048f,steel,10,.296f);
    cyl(0,0,1.217f,.218f,.047f,dark,10);
    finish(start);
    ring(.167f,1.244f,signal,12,.048f);
    cyl(0,0,1.25f,.081f,.058f,iron,6);
    for(int s=-1;s<=1;s+=2){
        slab(0,s*.373f,.58f,.237f,.174f,.69f,iron);
        glass(0,s*.457f,.616f,.099f,.046f,.342f,amber);
    }
}
static void grate(){
    slab(0,0,.014f,1.18f,1.024f,.02f,iron);
    tile(0,0,.027f,1.127f,.926f,0x431f14);
    for(int i=-3;i<=3;i++)
        tile(.14f*i,0,.029f,.05f,.903f,0xd3652c);
    for(int i=-3;i<=3;i++)slab(0,i*.13f,.043f,1.125f,.087f,.021f,steel);
    for(int s=-1;s<=1;s+=2){
        slab(s*.54f,0,.049f,.077f,1.024f,.049f,brass);
        slab(s*.23f,0,.051f,.059f,1.05f,.042f,iron);
        for(int t=-1;t<=1;t+=2)tile(s*.54f,t*.44f,.075f,.038f,.038f,dark);
    }
}
static void conduit(){
    for(int j=-1;j<=1;j++){
        auto anch=[&](int i){
            float v=fsin(i*PI*.25f);
            return V{(i-2)*.274f,.171f*j-.214f+.305f*v,.077f+.063f*v};
        };
        for(int i=0;i<4;i++)
            rod(anch(i),anch(i+1),.072f,j==-1?copper:j==0?steel:brass,6);
    }
    for(int s=-1;s<=1;s+=2){
        slab(s*.534f,-.215f,.096f,.171f,.65f,.178f,iron);
        slab(s*.566f,-.219f,.117f,.084f,.66f,.193f,steel);
        for(int t=-1;t<=1;t+=2)tile(s*.566f,-.211f+t*.234f,.216f,.041f,.043f,brass);
    }
}
static void wreck(int id,bool crystal){
    if(crystal){
        slab(-.25f,.15f,.08f,.52f,.49f,.142f,iron);
        for(int i=0;i<7;i++){
            unsigned k=hash(271*id+i);
            float x=jitter(k)*.76f,y=jitter(k+1)*.7f;
            float w=.099f+jitter(k+2)*.074f,h=.29f+jitter(k+4)*.26f;
            V a={x,y,0},b={x+x*.24f,y+y*.32f,h*.77f},top={x+x*.37f,y+y*.391f,h};
            for(int j=0;j<5;j++){
                float f=2*PI*j/5,g=2*PI*(j+1)/5;
                V u={w*fcos(f),w*fsin(f),0},v={w*fcos(g),w*fsin(g),0};
                quad(sumV(a,u),sumV(a,v),sumV(b,v),sumV(b,u),j%2?0xc47131:0xe6a751);
                tri(sumV(b,u),sumV(b,v),top,0xffd88f);
            }
        }
        return;
    }
    for(int j=0;j<10;j++){
        unsigned k=hash(id*71+j*5);
        float x=jitter(k)*1.097f,y=jitter(k+1)*.951f,w=.22f+.24f*jitter(k+2);
        float a=jitter(k+3)*1.63f;
        if(j<5){
            int start=countV;
            box(x,y,.031f+j*.018f,w*1.35f,w*.57f,.061f,j%2?patina:steel,a);
            finish(start);
        }else rod({x,y,.051f},{x+w*fcos(a),y+w*fsin(a),.081f},.038f,j%2?copper:trim,5);
    }
    for(int j=0;j<3;j++)
        cyl(-.39f+.139f*j,.144f-.076f*j,.105f,.068f,.19f,j==1?iron:brass,6,.067f);
}
static void cell(int id,int level,int terrain,int obstacle,bool lights){
    const bool tall=obstacle==HIGH_COVER;
    const bool tank=tall&&(kind==Hangar||(kind==Dock&&hash(id)%2)||(kind==Freighter&&id%4==0));
    if(lights){
        if(tank)halo(0,0,1.249f,.494f,amber,78);
        if(terrain==DIFFICULT)halo(0,0,.103f,.61f,amber,53);
        return;
    }
    walkingSurface(id,level,terrain,obstacle);
    if(fieldView::count>340){
        if(obstacle!=OPEN){
            float h=tall?1.25f:.63f;
            slab(0,0,.5f*h,.94f,.76f,h,iron);
            slab(0,0,.54f*h,.98f,.79f,.69f*h,tank?copper:patina);
            for(int s=-1;s<=1;s+=2)slab(s*.33f,0,.51f*h,.09f,.84f,h+.01f,steel);
            tile(0,0,h+.016f,.34f,.33f,trim);
        }else if(terrain!=PLAIN){
            tile(0,0,.021f,1.13f,.81f,dark);
            for(int i=-2;i<=2;i++)
                tile(0,i*.16f,.034f,1.15f,.073f,terrain==DIFFICULT?copper:steel);
        }
    }else if(obstacle!=OPEN){
        if(tank)exchanger();
        else{
            Color c=kind==Dock?0x865538:kind==Hangar?0x667882:0x9a4f34;
            cargo(0,c);
            if(tall)cargo(.637f,c);
        }
    }else if(terrain!=PLAIN){
        if(kind==Dock)wreck(id,terrain==DIFFICULT);
        else if(terrain==DIFFICULT)grate();
        else conduit();
    }
}
} // namespace ship

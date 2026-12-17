// Port bodies use the same projected vertex format as the tactical renderer.
// Colour fields live on unit spheres, so the oceans and cloud bands rotate
// with their planet. Sunlight, ring shadows and atmospheric rims do not.
namespace planets {
static float clip(float x){return x<0?0:x>1?1:x;}
static float blend(float a,float b,float t){return a+(b-a)*t;}
static Color mix(Color a,Color b,float t){
    t=clip(t);
    auto ch=[&](int n){return unsigned(blend((a>>n)&255,(b>>n)&255,t))<<n;};
    return ch(16)|ch(8)|ch(0);
}
static float terrain(V n,float f,unsigned id){
    auto axis=[](float v,unsigned &k){
        v+=64;
        k=unsigned(v);
        float a=v-k;
        return a*a*(3-2*a);
    };
    unsigned x,y,z;
    float a=axis(n.x*f,x),b=axis(n.y*f,y),c=axis(n.z*f,z);
    auto row=[&](unsigned j,unsigned k){
        unsigned i=id+x+191*j+7793*k;
        return blend(jitter(i),jitter(i+1),a);
    };
    auto layer=[&](unsigned k){return blend(row(y,k),row(y+1,k),b);};
    return blend(layer(z),layer(z+1),c);
}
static Color surface(V n,int id){
    if(id<0)return mix(0x465167,0xc3bbc0,.53f+jitter(unsigned((n.z+1)*4217)));
    float a=terrain(n,2.1f,704+id*57), b=terrain(n,6.3f,94+id*17);
    float h=a+.48f*b+.24f*terrain(n,17.f,1204+id*17);
    if(id==0 || id==7){
        float lat=n.z+.18f*n.y+.092f*h;
        float grain=.49f+.24f*fsin(19*lat+.37f)+.14f*fsin(66*lat)+.25f*b;
        if(fabsf(lat-.29f)<.055f || fabsf(lat+.36f)<.08f)grain-=.19f;
        if(id==7)return mix(0x3c347a,0xe786df,grain);
        Color base=mix(0x9d3e2e,0xffac65,grain*1.65f);
        return mix(base,0xffead1,(grain-.46f)*2.65f);
    }
    if(id==1){
        float ice=fabsf(n.z+.2f*a);
        Color sea=mix(0x0b437b,0x24c8cf,.65f+2.6f*h);
        Color land=mix(0x53ad86,0xe2c487,2.6f*h);
        Color base=h>.04f?land:sea;
        float clouds=terrain(n,4.2f,58)+.53f*terrain(n,12,134);
        base=mix(base,0xe1fcff,clip((clouds-.16f)*5.f)*.86f);
        return mix(base,0xc9f9ff,(ice-.92f)*9.f);
    }
    if(id==3)return mix(0x672b32,0xfa9660,.55f+h);
    return mix(0x164694,0xa0ffed,.50f+h);
}
static float sun(V n){return -.75f*n.x-.55f*n.y+.37f*n.z;}
static V rotate(V n){return {rc*n.x-rs*n.y,rs*n.x+rc*n.y,n.z};}
static V scaled(V n,float s){return {n.x*s,n.y*s,n.z*s};}
static V mid(V a,V b){return unitV(sumV(a,b),1);}
static void face(V a,V b,V c,int depth,int id,Color air){
    if(depth){
        V d=mid(a,b),e=mid(b,c),f=mid(c,a);
        face(a,d,f,depth-1,id,air);face(b,e,d,depth-1,id,air);
        face(c,f,e,depth-1,id,air);face(d,e,f,depth-1,id,air);
        return;
    }
    V local=unitV(sumV(a,sumV(b,c)),1),world=rotate(local);
    auto eye=[](V n){return (n.x*ry+n.y*rx)*.626f+n.z*.78f;};
    if(eye(world)<-.25f || countV>MAX_VERTS-3)return;
    float l=sun(world);
    float light=fsqrt(clip((l+.06f)*.94f));
    Color albedo=surface(local,id);
    Color shaded=mix(mix(0x081329,albedo,.088f),albedo,light);
    if(id==0 || id==7){
        // The ring plane is tilted relative to the world plane.
        float t=-(world.z+.32f*world.x-.58f*world.y)/(.37f-.32f*.75f+.58f*.55f);
        if(t>0 && t<2.6f){
            V q=sumV(world,scaled({-.75f,-.55f,.37f},t));
            float r=fsqrt(q.x*q.x+q.y*q.y+q.z*q.z);
            if(r>1.21f && r<1.78f)shaded=mix(shaded,0x161729,.42f);
        }
    }
    auto point=[&](V n){
        float rim=clip(1-eye(rotate(n)));
        float rim2=rim*rim;
        Color rgb=air?mix(shaded,air,rim2*rim2*(.35f+.53f*clip(l+.4f))):shaded;
        vertex(n,rgba(rgb,1));
    };
    point(a);point(b);point(c);
}
static void sphere(int id,float radius,int levels,Color air){
    modelScale=radius;
    constexpr float u=.5257311f,v=.8506508f;
    constexpr V p[]={{-u,v,0},{u,v,0},{-u,-v,0},{u,-v,0},{0,-u,v},{0,u,v},
                     {0,-u,-v},{0,u,-v},{v,0,-u},{v,0,u},{-v,0,-u},{-v,0,u}};
    constexpr int f[][3]={{0,11,5},{0,5,1},{0,1,7},{0,7,10},{0,10,11},
        {1,5,9},{5,11,4},{11,10,2},{10,7,6},{7,1,8},{3,9,4},{3,4,2},
        {3,2,6},{3,6,8},{3,8,9},{4,9,5},{2,4,11},{6,2,10},{8,6,7},{9,8,1}};
    for(auto &t:f)face(p[t[0]],p[t[1]],p[t[2]],levels,id,air);
}
static void rings(int id){
    constexpr float bands[][3]={{1.18f,1.22f,.33f},{1.25f,1.43f,.55f},{1.43f,1.52f,.82f},
        {1.52f,1.56f,.62f},{1.60f,1.71f,.49f},{1.74f,1.77f,.63f},{1.85f,1.86f,.48f}};
    auto pt=[](float a){return V{.9524f*fcos(a)+.1474f*fsin(a),.8753f*fsin(a),-.3048f*fcos(a)+.4606f*fsin(a)};};
    V m=pt(0);
    for(int k=1;k<=88;k++){
        V n=pt(k*2*PI/88);
        for(auto &b:bands){
            V center=scaled(mid(m,n),(b[0]+b[1])*.5f);
            float light=sun(center);
            bool shadow=light<0 && (b[0]*b[0]-light*light)<1;
            Color c=id==0?0xffdda8:0xe8c4ff;
            Color col=rgba(c,b[2]*(shadow?.22f:1.f));
            if(countV>MAX_VERTS-6)return;
            V a=scaled(m,b[0]),d=scaled(m,b[1]),e=scaled(n,b[1]),f=scaled(n,b[0]);
            vertex(a,col);vertex(d,col);vertex(e,col);vertex(e,col);vertex(f,col);vertex(a,col);
        }
        m=n;
    }
}
// Thin, additive limb glow starts exactly at the apparent disc.
static void atmosphere(float r,Color color){
    float u=originX+sx*(ox*rx-oy*ry),v=originY-sy*(ox*ry+oy*rx)*.78f;
    auto band=[&](float a,float b,unsigned p,unsigned q){
        auto emit=[&](float k,float radius,unsigned alpha){
            auto c=(rgba(color,1)&0xffffff)|(alpha<<24);
            vertices[countV++]={u+sx*r*radius*fcos(k),v+sy*r*radius*fsin(k),.5f-(ox*ry+oy*rx)*.626f*depthScale,c};
        };
        for(int i=0;i<80;i++){
            if(countV>MAX_VERTS-6)return;
            float m=i*PI/40,n=(i+1)*PI/40;
            emit(m,a,p);emit(m,b,q);emit(n,b,q);emit(n,b,q);emit(n,a,p);emit(m,a,p);
        }
    };
    band(.99f,1.045f,118,36);band(1.045f,1.32f,36,0);
}
static void planet(int id,float x,float y,float r,float t,float pixels,bool lights){
    Color air=id==0?0xffad6a:id==3?0xff8641:id==7?0xd787ff:0x68ddff;
    origin(x,y);
    if(lights){atmosphere(r,air);return;}
    origin(x,y,0,t*.037f+id);
    sphere(id,r,pixels>42?4:pixels>18?3:2,air);
    if(id==0 || id==7){origin(x,y);modelScale=r;rings(id);}
    if(id==1 || id==0){
        float a=t*.053f+(id==1?.36f:4.15f),d=(id==1?1.64f:2.16f)*r;
        origin(x+d*fcos(a),y+d*fsin(a),r*.42f*fsin(a));
        sphere(-1,r*.145f,2,0);
    }
}
static void station(float x,float y,float r,float t,bool lights){
    using namespace demo;
    float a=t*.095f;
    origin(x,y,0,a);
    modelScale=r;
    if(lights){
        glow(0,0,.7f,.63f,ice,126);
        for(int i=0;i<6;i++)glow(fcos(i*PI/3)*.84f,fsin(i*PI/3)*.84f,.14f,.38f,gold,116);
        return;
    }
    cyl(0,0,-.55f,.12f,.6f,steel,12,.26f);
    cyl(0,0,0,.32f,.48f,ink,12);
    cyl(0,0,.16f,.34f,.07f,gold,12);
    cyl(0,0,.3f,.33f,.21f,ivory,12,.22f);
    cyl(0,0,.49f,.16f,.28f,steel,12,.08f);
    cyl(0,0,.66f,.085f,.13f,ice,8);
    ring(.86f,0,steel,36,.12f);
    ring(.8f,.08f,ice,36,.028f);
    for(int i=0;i<36;i++){
        float k=i*PI/18,u=fcos(k),v=fsin(k);
        box(.89f*u,.89f*v,-.04f,.12f,.163f,.16f,charcoal,k);
        box(.89f*u,.89f*v,.05f,.1f,.14f,.07f,i%3?ivory:orange,k);
        if(i%6==0){
            box(.55f*u,.55f*v,-.06f,.58f,.096f,.11f,steel,k);
            box(.58f*u,.58f*v,.01f,.47f,.034f,.028f,ivory,k);
            box(.84f*u,.84f*v,.055f,.29f,.22f,.15f,steel,k);
            box(.84f*u,.84f*v,.15f,.12f,.14f,.056f,gold,k);
        }
    }
}
} // namespace planets

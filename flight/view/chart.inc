// ORBIT only. World geometry comes from core/chart.h. Keep the sky and dust
// behind all selectable map objects, even when the camera rotates.
static void nebula(int id,const chart::Region &r){
    if(countV>MAX_VERTS-6)return;
    origin();
    auto corner=[&](int u,int v){
        auto p=r.point(u,v);
        // Two triangles carry UV coordinates and palette in RGB. Depth 15/16
        // with zero alpha selects the nebula shader in web/renderer.js.
        unsigned uv=(u>0?255u:0)|(v>0?65280u:0)|(unsigned(id)*85u<<16);
        vertex({float(p.x),float(p.z),0},uv);
        vertices[countV-1].z=.9375f;
    };
    corner(-1,-1);corner(1,-1);corner(1,1);
    corner(1,1);corner(-1,1);corner(-1,-1);
}

static void asteroids(int id,const chart::Region &r,float scale,float t){
    constexpr Color stone[]={0xcead93,0x8292ae,0xad9893,0x8c88ac};
    for(unsigned i=0;i<190;i++){
        unsigned k=i*7+id*1709;
        float u=jitter(k)*2,v=jitter(k+1)*1.98f*fsqrt(1-u*u);
        auto p=r.point(u,v);
        if(!visible(p.x,p.z,1.3f))continue;
        float radius=.07f+(.5f+jitter(k+2))*.28f;
        if(i%9==0)radius*=2.6f;
        float h=jitter(k+4);
        origin(p.x,p.z,h*1.35f,i+t*(.04f+h*.19f));
        depthBias=.014f;
        lum=.76f+h*.49f;
        Color rock=stone[(id+i/5)%4];
        if(radius*scale<2.8f)ball(0,0,0,radius,radius*.79f,radius*.81f,rock,4);
        else{
            demo::stone(0,0,0,radius,radius*.76f,k,rock);
            if(i%18==0){
                demo::crystal(0,0,radius*.62f,radius*.69f,radius*.17f,0x8bdbff);
                demo::crystal(radius*.27f,0,radius*.55f,radius*.52f,radius*.1f,0x67a8e3);
            }
        }
    }
}

static void lanes(float scale){
    for(int i=0;i<chart::laneCount;i++){
        auto line=chart::lanes[i];
        auto a=chart::ports[line.a],b=chart::ports[line.b];
        float dx=b.x-a.x,dz=b.z-a.z,d=fsqrt(dx*dx+dz*dz);
        if(!visible((a.x+b.x)*.5f,(a.z+b.z)*.5f,d*.5f))continue;
        auto edge=[](int id){return .97f*chart::ports[id].radius;};
        float from=edge(line.a),to=d-edge(line.b),pixel=1/scale;
        origin(a.x,a.z);rc=dx/d;rs=dz/d;depthBias=.05f;
        float mid=(from+to)*.5f;
        // Main roads have a fine continuous spine with pairs of guide lights.
        // Secondary routes are dotted. Both sit behind the active course.
        if(line.main){
            tile(mid,0,0,to-from,1.18f*pixel,0x285069);
            for(float q=mid;q<to-2*pixel;q+=6)
                for(int sign=-1;sign<=1;sign+=2){
                    if(q==mid && sign<0)continue;
                    float x=mid+sign*(q-mid);
                    for(int i=-1;i<=1;i+=2)
                        tile(x,2.4f*pixel*i,0,3.8f*pixel,1.7f*pixel,0x629fba);
                }
        }else{
            int segments=int((to-from)*scale/9);
            if(segments>260)segments=260;
            for(int i=0;i<segments;i++){
                float x=from+(to-from)*(i+.5f)/segments;
                tile(x,0,0,3.2f*pixel,1.38f*pixel,0x928775);
            }
        }
    }
}

static void scanner(float scale){
    // At overview scale, show exploration as a faint wash. Average adjacent
    // sample centres at each corner and merge stretches of uniform coverage.
    if(sx<.016f && sy<.023f && visible(0,0,120)){
        using S=chart::Survey;
        constexpr float cell=S::cell,edge=S::edge;
        origin();
        depthBias=.06f;
        bool row[S::side+1]{};
        int alpha[2][S::side+1]{};
        for(int j=0;j<=S::side;++j){
            float z=j*cell-edge;
            auto a=alpha[(j+1)%2],b=alpha[j%2];
            int prev=0;
            for(int i=0;i<=S::side;++i){
                bool hit=i<S::side && j<S::side && probe((i+.5f)*cell-edge,z+.5f*cell,SCANNED);
                int pair=hit+row[i];
                b[i]=pair+prev;
                prev=pair;
                row[i]=hit;
            }
            if(!j)continue;
            for(int i=0,n;i<S::side;i=n){
                n=i+1;
                if(a[i]==a[n] && b[i]==b[n])
                    while(n<S::side && a[n]==a[n+1] && b[n]==b[n+1])++n;
                if((!a[i] && !b[i] && !a[n] && !b[n]) || countV>MAX_VERTS-6)continue;
                auto corner=[](int column,float height,int coverage){
                    Color c=(rgba(0x075952,1)&0xffffff)|(unsigned(coverage*17)<<24);
                    vertex({column*cell-edge,height,0},c);
                };
                corner(i,z-cell,a[i]);corner(n,z-cell,a[n]);corner(i,z,b[i]);
                corner(i,z,b[i]);corner(n,z-cell,a[n]);corner(n,z,b[n]);
            }
        }
    }
    float x=ship(SHIP_X),z=ship(SHIP_Z);
    float r=probe(x,z,SCAN_RADIUS);
    if(!visible(x,z,r))return;
    origin(x,z);
    depthBias=.03f;
    int n=int(scale*r*.64f);
    if(n<36)n=36;
    if(n>360)n=360;
    ring(r,0,0x234854,n+(n%2),1.08f/scale,true);
}

// Small, silent navigation relics. The simulation only returns the coordinates
// of sites already reached by the ship's scanner.
static void relic(int id,float scale,float t,bool lights){
    if(readGame(SIGNAL,id,VISIBLE)!=1)return;
    float x=readGame(SIGNAL,id,X),z=readGame(SIGNAL,id,Z);
    if(!visible(x,z,2+12/scale))return;
    origin(x,z,0,.17f*t+id);
    depthBias=-.02f;
    constexpr Color signal=0x94ffbf;
    if(lights){
        glow(0,0,0,.95f+7/scale,0x45ffaf,123);
        ring(1.09f+5/scale,0,0x54a595,28,1.5f/scale,true);
        return;
    }
    using namespace demo;
    if(id%2){
        cyl(0,0,-.17f,.34f,.65f,steel,6,.26f);
        cyl(0,0,.14f,.38f,.06f,ivory,6);
        for(int i=0;i<3;i++){
            float a=2*PI*i/3;
            box(.59f*fcos(a),.59f*fsin(a),0,.62f,.22f,.13f,charcoal,a);
            box(.79f*fcos(a),.79f*fsin(a),.08f,.18f,.24f,.09f,orange,a);
        }
    }else{
        box(0,0,0,.64f,.52f,.43f,ivory);
        for(int i=-1;i<=1;i+=2){
            box(.67f*i,0,0,.67f,.42f,.08f,steel);
            for(int j=0;j<3;j++)box((.46f+.22f*j)*i,0,.05f,.17f,.37f,.03f,0x3073ae);
        }
    }
    ball(0,0,.37f,.175f,.175f,.21f,signal);
}

static void cartography(float scale,float t,bool lights){
    if(lights){lanes(scale);scanner(scale);}
    for(int id=0;id<chart::regionCount;id++){
        auto &r=chart::regions[id];
        if(!visible(r.x,r.z,r.length+r.width))continue;
        if(r.medium==NEBULA && lights)nebula(id,r);
        if(r.medium==ASTEROIDS && !lights)asteroids(id,r,scale,t);
        relic(id,scale,t,lights);
    }
}

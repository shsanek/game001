// Build a section of the district from the crew's survey. The triangular
// lattice is dual to the hex grid. A wall face follows the half-way line
// between open and solid centres, so straight runs continue across tiles.
namespace district18::precinct19 {
using namespace fieldView;
using sites::ramp;
using ruin::wire;
using ruin::beam;
using ruin::iron;
using ruin::copper;
using ruin::bone;
using ruin::tar;
using ruin::coals;
constexpr int capacity=fieldView::maxCells;
struct SiteCell {
    V p;
    int part,zone,type;
    int to[6];
    bool wall()const{return part==LOT_WALL;}
    bool ground()const{return part>LOT_VOID;}
    bool open()const{return part>=LOT_BENCH;}
};
static SiteCell map[capacity];
static unsigned seed;
static bool wild,alien,defending;
static int samples,known,model;
static float gateY;
static bool dock;
static int revision;
static int quality;
static int obstruction[capacity],obstacles;
static float squared(float a,float b){return a*a+b*b;}
static V offset(V a,V b){return {a.x-b.x,a.y-b.y,0};}
static V middle(V a,V b){return {(a.x+b.x)*.5f,(a.y+b.y)*.5f,0};}
static bool seen(int i){return i>=0&&i<samples&&survey[i];}
static bool part(int i,int p){return seen(i)&&map[i].part==p;}
static int limit;
static bool room(int level=1){return quality>=level && countV<limit;}
static void palette(int site,int location){
    const int id=int(readGame(FLEET,-1,FLEET_PENDING));
    const bool choir=site==DECK && id>=0 && readGame(FLEET,id,FLEET_BOARDING)==1;
    defending=choir && readGame(HULL,-1,HULL_DEFENDING)==1;
    model=int(readGame(GAME,0,DECK_MODEL));
    alien=(choir && !defending) || model==DECK_NEEDLE || model==DECK_MANTLE;
    mine=site==ASTEROID;
    town=site==SURFACE;
    wild=readGame(GAME,0,DISTRICT_WILD)==1;
    seed=hash(unsigned(readGame(GAME,0,SEED))^(unsigned(location)*175163u)^unsigned(site));
    const bool green=(seed&1)!=0;
    shell=town?(green?0xad8257:0x9a795f):mine?0x844b30:green?0x446471:0x596470;
    paint=town?0xd4b886:mine?0xe3aa52:green?0xb7c4c0:0xcbb994;
    accent=town?(green?0x36797b:0x9f4333):mine?0xdb8022:green?0xb65525:0x4e8d8a;
    deep=town?0x43332a:mine?0x393233:0x1d2b37;
    if(model && !alien){
        shell=model==DECK_VESPER?0x693d37:model==DECK_SWIFT?0x426073:model==DECK_WRECK?0x514b44:0x776046;
        accent=model==DECK_WRECK?0x9a4433:model==DECK_SWIFT?0xc28031:0x995433;
        deep=0x202730;
    }
    ship::patina=shell;
    ship::signal=ice;
    ship::trim=paint;
    if(mine||town)sites::begin(site,location);
}
static bool inRange(V p,float r){
    return onscreen(p.x,p.y,p.z,r);
}
// A cut changes the building silhouette only on the camera side of
// visible ground. Project both ends of a figure's body through the slab.
// A patrol behind a wall never takes part in the test.
static bool crosses(V p,V a,V axis,float half,float thick,float height,float reach){
    float len=(height-p.z)*rise/dip;
    if(len<=0||squared(a.x-p.x,a.y-p.y)>sites::sq(len+half+thick+reach*2))return false;
    float x=(p.x-a.x)*axis.x+(p.y-a.y)*axis.y;
    float y=(p.y-a.y)*axis.x-(p.x-a.x)*axis.y;
    float u=ry*axis.x+rx*axis.y,v=rx*axis.x-ry*axis.y;
    float low=0;
    auto clipTo=[&](float d,float f,float r){
        if(fabsf(f)<.00001f)return fabsf(d)<r;
        float p=(-d-r)/f,q=(r-d)/f;
        low=max2(low,min2(p,q));len=min2(len,max2(p,q));
        return low<len;
    };
    return clipTo(x,u,half+reach)&&clipTo(y,v,thick+reach);
}
static bool cut(V p,V axis,float half,float thick,float top,bool paths=true){
    for(int i=0;i<actors;++i)if(crosses(feet[i],p,axis,half,thick,top,.49f))return true;
    if(!paths)return false;
    for(int i=0;i<obstacles;++i)
        if(crosses(map[obstruction[i]].p,p,axis,half,thick,top,.09f))return true;
    return false;
}
struct Facade {
    V p,tangent;
    float span;
    unsigned key;
    bool inner;
    int from,to,ground;
    float height;
    bool low;
};
constexpr int endpoints=capacity*3;
static Facade walls[endpoints];
static int wallCount;
static int edgeId(int id,int k){
    return k<3?id*3+k:map[id].to[k]*3+(k-3);
}
struct Crossing {V p,normal; int next,prev,ground,in,out;};
static Crossing nodes[endpoints];
static void trace(){
    for(auto &n:nodes)n.next=n.prev=n.in=n.out=-1;
    for(int i=0;i<samples;++i)if(seen(i)){
        const SiteCell &a=map[i];
        if(!a.ground())continue;
        for(int k=0;k<6;++k){
            const int j=(k+1)%6,b=a.to[k],c=a.to[j];
            if(b<0||c<0||(!seen(b)&&!seen(c))||a.wall()==part(b,LOT_WALL)||a.wall()==part(c,LOT_WALL))continue;
            // Each triangle has exactly one odd corner. Winding always
            // puts the open side in the positive local Y half plane.
            int from=edgeId(i,a.wall()?j:k),to=edgeId(i,a.wall()?k:j);
            nodes[from].next=to;
            nodes[from].ground=a.wall()?(seen(b)?b:c):i;
            nodes[to].prev=from;
            nodes[edgeId(i,k)].p=middle(a.p,map[b].p);
            nodes[edgeId(i,j)].p=middle(a.p,map[c].p);
        }
    }
    // Fit straight panels up to the nearest turn. Bounding the lateral
    // error keeps all tile centres and one-cell doorways unobstructed.
    wallCount=0;
    for(int ring=0;ring<2;ring++)for(int i=0;i<endpoints;++i){
        if(nodes[i].next<0||(!ring&&nodes[i].prev>=0))continue;
        const int first=wallCount;
        int n=i,longest=first;
        while(nodes[n].next>=0){
            int path[9]={n,nodes[n].next},m=1;
            V a=nodes[n].p;
            while(m<8){
                int j=nodes[path[m]].next;
                if(j<0||j==n)break;
                V d=offset(nodes[j].p,a);
                float l=squared(d.x,d.y);
                bool ok=l>sites::sq(.69f*(m+1));
                for(int s=1;ok&&s<=m;++s){
                    V q=offset(nodes[path[s]].p,a);
                    ok=sites::sq(q.x*d.y-q.y*d.x)<.1024f*l;
                }
                if(!ok)break;
                path[++m]=j;
            }
            int owner=nodes[n].ground;
            for(int j=0;j<m;++j)nodes[path[j]].next=-1;
            V b=nodes[path[m]].p,d=offset(b,a);
            nodes[n].out=nodes[path[m]].in=wallCount;
            walls[wallCount]={middle(a,b),unitV(d,1),fsqrt(squared(d.x,d.y)),
                                hash(seed+unsigned(n)*53),part(owner,LOT_HALL),n,path[m],nodes[path[m/2]].ground,0,false};
            if(walls[wallCount].span>walls[longest].span)longest=wallCount;
            ++wallCount;
            n=path[m];
        }
        // A continuous structure has one eave. Short returns, including
        // the eight-edge panel subdivision, inherit its longest bay.
        const Facade& w=walls[longest];
        const float h=(town&&w.span>2.2f&&!w.inner?4.7f:w.inner?3.5f:w.span>=3.29f?4.18f:2.86f)
                       +.52f*jitter(w.key);
        for(int j=first;j<wallCount;++j)walls[j].height=h;
    }
    // Project the bisector onto either unit normal to keep exactly
    // the same thickness around a bend. Open survey edges are square.
    for(auto &node:nodes){
        if(node.in<0&&node.out<0)continue;
        V a=walls[node.in<0?node.out:node.in].tangent;
        V b=walls[node.out<0?node.in:node.out].tangent;
        const float scale=1/(1+a.x*b.x+a.y*b.y);
        node.normal={-(a.y+b.y)*scale,(a.x+b.x)*scale,0};
    }
}
static Color window(unsigned k){
    return k%5==1?ice:k%5==3?0xffd18a:coals;
}
#include "breaches31.inc"
static void bake(){
    using namespace ruin;
    __builtin_memset(bounce,0,sizeof(bounce));
    for(int i=0;i<samples;++i)if(seen(i)){
        const auto &a=map[i];
        V p=a.p;
        if(!a.open())stain(Ash,p.x,p.y,.39f,.39f,a.wall()?1.85f:1.55f);
        // The roof channel has no daylight use below deck. Store a
        // continuous mask of burnt plating for the floor material.
        if(mine||town){
            if(a.part==LOT_HALL)stain(Roof,p.x,p.y,.58f,.5f,1.52f);
        }else if(breaches::live){
            float heat=breaches::strength[i]=breaches::heat(i);
            if(heat>0)stain(Roof,p.x,p.y,.58f,.5f,1.42f,heat);
            if(heat>.31f)continue;
        }
        if(a.part==LOT_GATE)stain(Cold,p.x,p.y,.17f,.26f,2.88f,.95f);
        if(a.part==LOT_BENCH)stain(Cold,p.x,p.y,.22f,.13f,1.81f,.81f);
        if(a.part==LOT_MACHINE)stain(Warm,p.x,p.y,.39f,.33f,3.98f,1.18f);
        if(a.part==LOT_BRIDGE)stain(Warm,p.x,p.y,0,0,2.3f,.59f);
    }
    for(int n=0;n<wallCount;++n){
        const auto &w=walls[n];
        if(w.span<1.6f)continue;
        V a=w.p,d=w.tangent;
        if(breaches::wall(w)>.31f)continue;
        stain(window(w.key)==ice?Cold:Warm,a.x-d.y*.47f,a.y+d.x*.47f,.17f,.17f,3.66f,.94f);
        stain(Ash,a.x,a.y,.14f,.14f,1.18f,.89f);
    }
    if(dock){
        stain(Warm,-34,gateY,.4f,1.41f,4.92f,1.41f);
        stain(Cold,-29.4f,gateY,.53f,.47f,5.51f,.88f);
    }
    expanded=true;
    --revision;
}
static void gather(int site,int location,float t,float e){
    palette(site,location);time=t;
    samples=towerFloor>=0 ? int(readGame(GAME,0,TILES)) : rows*columns;
    known=obstacles=0;
    gateY=0;
    int ports=0;
    // Include the known frontier in the topology key. Revealing a cell
    // can join two cornices. Pure visibility changes only affect shading.
    static unsigned old;
    unsigned key=seed;
    breaches::prepare(key,site);
    for(int i=0;i<samples;++i){
        SiteCell &a=map[i];
        a.p={coord(i,X),coord(i,Z),coord(i,Y)};
        a.part=seen(i)?int(coord(i,DISTRICT_PART)):-1;
        // A door belongs to its moving jambs, never the static wall mesh.
        if(seen(i) && coord(i,PROP_KIND)>0)a.part=LOT_LANE;
        // A low splinter screen uses the connected rail profile on both
        // sides, independent of the camera cut on a full-height bulkhead.
        if(a.wall() && coord(i,COVER)==LOW_COVER)a.part=LOT_BENCH;
        a.zone=seen(i)?int(coord(i,DISTRICT_ZONE)):0;
        a.type=seen(i)?int(coord(i,TERRAIN)):0;
        key=(key^unsigned(a.part+1))*16777619u;
        if(!seen(i))continue;
        for(int k=0;k<6;k++)a.to[k]=neighbor(i,k);
        if(!a.wall()&&a.open()&&inRange(a.p,7))obstruction[obstacles++]=i;
        if(a.part==LOT_DOCK&&i%columns==0){++ports;gateY+=a.p.y;}
        if(inRange(a.p,4))++known;
    }
    dock=ports>0;
    if(dock)gateY/=ports;
    cameraData[9]=dock?gateY:-999;
    cameraData[42]=e;
    if(!ruin::expanded||old!=key){
        old=key;
        trace();
        bake();
    }
    // Galaxy and inspection views may have overwritten these uniforms.
    // Re-publish on every frame, even when the light texture is cached.
    cameraData[37]=float(reinterpret_cast<__UINTPTR_TYPE__>(ruin::bounce));
    cameraData[38]=float(revision);
    cameraData[39]=float(alien?4:town?1:mine?2:3);
    quality=known<130?3:known<250?2:known<410?1:0;
    detail=quality>=2;
    ruin::close=quality>=2;
}
#include "seams28.inc"
#include "choir-deck.inc"
#include "facades19.inc"
#include "vessels27.inc"
#include "works19.inc"
#include "distance19.inc"
#include "centre28.inc"
#if __has_include("ruins28.inc")
#include "ruins28.inc"
#endif
#if __has_include("outskirts28.inc")
#include "outskirts28.inc"
#endif
#if __has_include("tower28.inc")
#include "tower28.inc"
#endif
static void scene(bool pass){
    lights=pass;
    limit=pass?278000:143000;
    const int kind=int(readGame(GAME,0,URBAN_KIND));
    if(kind>=0 && !pass){
        // The first primitive determines the environment for equipment.
        origin(cx,cy);
        const float span=2*(1/sx+1/sy)+32;
        const int start=countV;
        tile(0,0,-15.31f,span,span,0x080c10);
        sites::material(start,201);
        for(int i=0;i<count;++i){
            const int id=visible[i];
            if(towerFloor<0 && map[id].ground()){
                V p=map[id].p;
                origin(p.x,p.y,p.z);
                surface(id);
            }
        }
    }
    switch(kind){
        case 0:return centre28::scene(kind,pass);
#if __has_include("ruins28.inc")
        case 1:case 2:case 3:return ruins28::scene(kind,pass);
#endif
#if __has_include("outskirts28.inc")
        case 4:case 5:case 6:return outskirts28::scene(kind,pass);
#endif
#if __has_include("tower28.inc")
        case 7:return tower28::scene(kind,pass);
#endif
    }
    distance();
    if(!pass&&!alien)for(int i=0;i<wallCount;++i){
        auto &f=walls[i];
        const V d=f.tangent,centre={f.p.x+.28f*d.y,f.p.y-.28f*d.x,0};
        f.low=rx*d.x-ry*d.y<=.09f||cut(centre,d,f.span*.5f,.66f,f.height+1.03f);
    }
    for(int i=0;i<wallCount;i++)if(alien)ribs(walls[i]);else building(walls[i]);
    for(int i=0;i<count;++i)work(visible[i]);
    dockyard();
}
} // namespace district18::precinct19

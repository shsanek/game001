// The camera transports its tangent basis, avoiding a polar reference axis.
// Only this scene supplies world-space vertex positions to the GPU. The
// third component uses the usual 0..1 storage range, see renderer.js.
namespace surface {
using globe::Vec;
using globe::normalized;
using globe::east;
using globe::tangent;
using globe::smooth;
static Vec eye{},eyeDir{},right{},up{},back{};
static double radius,focal,halfX,halfY,horizon;
static int climate=-1,towns;
static unsigned seed;
struct City {Vec p; double h,r; unsigned seed,links;};
static City cities[9]{},pad{};
static int padArea=-1;
static double minf(double a,double b){return a<b?a:b;}
static double maxf(double a,double b){return a>b?a:b;}
static double clamp(double a,double lo,double hi){return minf(hi,maxf(lo,a));}
static double height(Vec p){
    double h=globe::height(seed,climate,p);
    if(padArea>=0){
        double d=dot(p-pad.p,p-pad.p)*radius*radius;
        if(d<16)return globe::blend(pad.h,h,smooth(2.35,4,__builtin_sqrt(d)));
    }
    for(int i=0;i<towns;i++){
        auto &c=cities[i];
        double d2=dot(p-c.p,p-c.p)*radius*radius;
        if(d2<(c.r+1.6)*(c.r+1.6))
            return globe::blend(c.h,h,smooth(c.r*.91,c.r+1.6,__builtin_sqrt(d2)));
    }
    return h;
}
static double lift(double h){return maxf(0,h);}
static Vec point(Vec n,double add=0){return n*(radius+lift(height(n))+add);}
static Vec ship(){return {readGame(SHIP,0,SHIP_X),readGame(SHIP,0,SHIP_Y),readGame(SHIP,0,SHIP_Z)};}
static Vec heading(){return {readGame(SHIP,0,HEADING_X),readGame(SHIP,0,HEADING_Y),readGame(SHIP,0,HEADING_Z)};}
static Vertex packed(Vec p,Color c){return {float(p.x),float(p.y),float(.5-p.z/256),c};}
static bool front(Vec n){return dot(n,eyeDir)>horizon;}
static double pixels(Vec p,double pad=0){
    Vec arm=p-eye;
    double d=-dot(arm,back);
    if(d<.05||__builtin_fabs(dot(arm,right))>d*halfX+pad||
        __builtin_fabs(dot(arm,up))>d*halfY+pad)return 0;
    return focal/d;
}
static void axes(int id,Vec v,double w){
    float *out=cameraData+8+4*id;
    out[0]=v.x;out[1]=v.y;out[2]=v.z;out[3]=w;
}
static void camera(float width,float heightPx,float zoom,float nz,float dx,float dy,float dz){
    Vec focus=normalized(Vec{cx,cy,nz});
    if(dot(focus,focus)<.5)focus=ship();
    right=tangent(focus,{dx,dy,dz});
    Vec north=cross(focus,right);
    focal=.88*heightPx;
    halfX=width/(2*focal);halfY=heightPx/(2*focal);
    double arm=focal/zoom;
    double near=smooth(.6,2.4,radius/arm);
    double tilt=.82*near+.13*smooth(2,7,radius/arm);
    auto a=globe::turn(tilt);
    up=north*a.c+focus*a.s;back=focus*a.c-north*a.s;
    Vec centre=focus*(radius+(lift(height(focus))+1.12)*near);
    eye=centre+back*arm;
    eyeDir=normalized(eye);horizon=radius/norm(eye);
    // A wide key and soft sky fill keep both day and twilight legible.
    Vec sun=normalized(focus*.78+right*(-.81)+north*.59);
    Vec lightX=normalized(cross(north,sun)),lightY=cross(sun,lightX);
    double span=minf(radius*1.16,arm*(halfX+halfY*.69)+9);
    cameraData[0]=1/halfX;cameraData[1]=1/halfY;cameraData[2]=.04*(1-near)-.061*near;
    cameraData[3]=near;
    axes(0,{double(climate),double(seed%4096)/37,radius},near);
    axes(1,eye,focal);
    axes(2,right,span);
    axes(3,up,horizon);
    axes(4,back,0);
    axes(5,sun,0);
    axes(6,lightX,dot(centre,lightX));
    axes(7,lightY,dot(centre,lightY));
    axes(8,focus,arm);
    cameraData[46]=(seed%63)*.28f+1;
    cameraData[47]=2;
}
#include "globe-terrain.inc"

// Existing local models use +Z up and +X forward. Place each complete
// model in its own tangent frame, including windows and engine plumes.
static void finish(int start,Vec p,Vec n,Vec forward,unsigned tag=0){
    Vec side=cross(n,forward);
    for(int i=start;i<countV;i++){
        Vertex &v=vertices[i];
        Vec local{v.x,v.y,.5-v.z};
        Vec world=p+forward*local.x+side*local.y+n*local.z;
        v=packed(world,tag?(v.rgba&0xffffff)|(tag<<24):v.rgba);
    }
}
static Color paint(Color c,unsigned tag=208){return (rgba(c,1)&0xffffff)|(tag<<24);}
static void ribbon(Vec a,Vec b,Vec c,Vec d,Color col){
    if(countV>MAX_VERTS-6)return;
    const Vec verts[]={a,b,c,a,c,d}; for(auto v:verts)vertices[countV++]=packed(v,col);
}
static void strip(Vec a,Vec b,double w,Color color){
    Vec side=normalized(cross(b-a,back))*w;
    ribbon(a+side,b+side,b-side,a-side,color);
}
#include "ground-cities.inc"
#include "ground-life.inc"
#include "dropzone30.inc"
static void generate(){
    int kind=int(readGame(GAME,0,GROUND_KIND));
    unsigned world=unsigned(readGame(GAME,0,GROUND_SEED));
    const int target=int(readGame(JOB,-1,JOB_TARGET));
    const bool mine=readGame(MINE,-1,ORE_TRACK)>0 && readGame(MINE,-1,ORE_SITE)==readGame(TOWN,0,UID);
    const int area=mine ? 8 : ((target>>8)&255)==URBAN_PAD && readGame(JOB,-1,JOB_CLIENT)==readGame(TOWN,0,UID)
        ? int(readGame(JOB,-1,JOB_DISTRICT)) : -1;
    if(climate==kind&&seed==world&&padArea==area)return;
    padArea=area;
    seed=world;climate=kind;
    radius=readGame(GAME,0,GROUND_LIMIT);
    towns=int(readGame(GAME,0,TOWNS));
    for(int i=0;i<towns;i++){
        auto get=[&](int k){return readGame(TOWN,i,k);};
        auto &c=cities[i];
        c.p={get(X),get(Y),get(Z)};
        c.h=globe::height(seed,climate,c.p);
        c.r=get(RADIUS)*(i?1.31:1.43);
        c.seed=unsigned(get(VARIANT));c.links=unsigned(get(NEIGHBORS));
    }
    if(padArea>=0){
        if(mine)pad.p={readGame(MINE,-1,ORE_X),readGame(MINE,-1,ORE_Y),readGame(MINE,-1,ORE_Z)};
        else pad.p={readGame(JOB,-1,JOB_PAD_X),readGame(JOB,-1,JOB_PAD_Y),readGame(JOB,-1,JOB_PAD_Z)};
        pad.h=maxf(.32,globe::height(seed,climate,pad.p));
    }
    terrain::reset();linkCities();scatter();
}
static void guide(Vec pos,Vec dir,double size,float t,int hover){
    const int goal=int(readGame(SHIP,0,GOAL_ID)),job=int(readGame(JOB,-1,JOB_GOAL));
    const bool outbound=padArea==8||(padArea>=0&&!readGame(JOB,-1,JOB_RETURNING));
    if(outbound)padGuide(pos,dir,size);
    for(int id=0;id<towns;id++){
        auto &c=cities[id];
        bool task=!outbound&&job==int(readGame(TOWN,id,UID));
        Vec p=c.p*(radius+c.h+.32);
        double z=pixels(p,c.r+1);
        if(!front(c.p)||!z)continue;
        Vec x=east(c.p),y=cross(c.p,x);
        bool chosen=goal==id||hover==id;
        Color mark=paint(task?amber:chosen?beacon:0xb1c8b7,task||chosen?192:118);
        double r=maxf(c.r+.22,10/z);
        for(int i=0;i<48;i++){
            if(!task&&i%12>=4)continue;
            auto at=[&](int j){auto a=globe::turn(j*globe::pi/24-globe::pi);return p+(x*a.c+y*a.s)*r;};
            strip(at(i),at(i+1),.87/z,mark);
        }
    }
    if(!readGame(SHIP,0,UNDERWAY))return;
    Vec target={readGame(SHIP,0,GOAL_X),readGame(SHIP,0,GOAL_Y),readGame(SHIP,0,GOAL_Z)};
    double d=distance(pos,target,radius);
    if(d<.01)return;
    if(norm(cross(pos,target))>1.e-10)dir=tangent(pos,target);
    Color line=paint(readGame(SHIP,0,PAUSED)?amber:beacon,225);
    double phase=t*2-__builtin_floor(t*2);
    for(double a=1.94*size;a<d;){
        Vec n=offset(pos,dir,radius,a);
        if(!front(n)){a+=.57;continue;}
        double z=pixels(n*(radius+1),4);
        if(!z){a+=.57;continue;}
        double gap=clamp(15/z,.28,4);
        auto at=[&](double u){return point(offset(pos,dir,radius,minf(d,a+gap*u)),.39+.6/z);};
        strip(at(phase),at(phase+.58),1.18/z,line);
        a+=gap;
    }
    if(front(target)){
        Vec p=point(target,.4);
        double z=pixels(p);
        if(z)for(int j=0;j<28;j++){
            auto at=[&](int k){
                auto a=globe::turn(globe::pi*k/14-globe::pi);return p+(right*a.c+up*a.s)*(11/z);
            };
            strip(at(j),at(j+1),.91/z,line);
        }
    }
}
static void scene(float w,float h,float zoom,float t,int hover,float nz,float dx,float dy,float dz){
    generate();camera(w,h,zoom,nz,dx,dy,dz);
    cx=cy=originX=originY=ry=rise=0;sx=sy=rx=1;depthScale=dip=-1;
    origin();
    terrain::build();
    yardLight=true;
    yard::detail=false;
    Vec pos=ship(),dir=tangent(pos,heading());
    double shell=lift(height(pos)),clearance=1.7;
    for(int i=0;i<towns;i++){
        auto &c=cities[i];
        double d=norm(c.p-pos)*radius/c.r;
        if(d<1.6)clearance=globe::blend(1.11+2.63*smooth(0,.39,d),clearance,smooth(.74,1.6,d));
    }
    if(padArea>=0){
        const double d=norm(pad.p-pos)*radius;
        clearance=globe::blend(1.12+3.98*smooth(.28,1.45,d),clearance,smooth(2.55,4,d));
    }
    Vec p=pos*(radius+shell+clearance+.061*fsin(3*t));
    double z=front(pos)?pixels(p,4):0;
    double size=z?clamp(.53,6.43/z,31/z):.53;
    bool moving=readGame(SHIP,0,UNDERWAY);
    auto vessel=[&](bool lights){
        if(!z)return;
        int first=countV;
        origin();modelScale=size;
        yard::flight(t,lights,moving?.71f:0);
        finish(first,p,pos,dir,lights?0:211);
        if(lights){
            Vec side=cross(pos,dir);
            double a=1.98*size+6/z;
            Vec tip=p+dir*a;
            for(int s=-1;s<=1;s+=2)strip(tip,tip+(dir*(-5)+side*(5*s))*(1/z),.95/z,paint(beacon,194));
        }
    };
    vessel(false);
    districtPad();
    for(int i=0;i<towns;i++)settlement(i,t,false);
    highways(t);
    wildlife(t,false);
    scenery();
    yardLight=false;opaque=countV;
    origin();
    // A separate additive limb behind the opaque globe. Sentinel depth
    // addresses clip coordinates rather than packed world coordinates.
    const int corners[]={0,1,2,2,3,0};
    for(int i:corners)vertices[countV++]={i==0||i==3?-1.f:1.f,i<2?-1.f:1.f,1,0x01010101};
    vessel(true);
    guide(pos,dir,size,t,hover);
    wildlife(t,true);
    for(int i=0;i<towns;i++)settlement(i,t,true);
}
} // namespace surface

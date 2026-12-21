// Naval drill. V{x,y,z} = (world X, world Z, up) in metres. Only the
// projection changes when orbiting. Every event is timed by readNaval.
namespace stern {
static float clip(float x,float low=0,float high=1){return x<low?low:x>high?high:x;}
static V mul(V v,float s){return {v.x*s,v.y*s,v.z*s};}
static V sub(V a,V b){return sumV(a,mul(b,-1));}
static V dir(float a){return {fcos(a),fsin(a),0};}
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V offset(V a,V b,float t){return sumV(a,mul(b,t));}
static V eye,right,up,forward;
static float time,focal;

struct Craft {
    int id,kind;
    float length,width,thrust,health;
    V pos,bow,beam;
    float get(int key,int group=0)const{return readNaval(id,group,key);}
    float power(int key,int slot=0)const{return readPower(id,slot,key);}
    bool irt()const{return kind>=NAV_NEEDLE;}
    V point(float x,float y,float z)const{return {pos.x+x*bow.x+y*beam.x,pos.y+x*bow.y+y*beam.y,z};}
    void read(int index){
        id=index;
        kind=int(get(NAV_HULL));
        length=get(NAV_LENGTH);
        width=get(NAV_WIDTH);
        health=power(PW_HULL)/power(PW_HULL_MAX);
        thrust=health>0?get(NAV_THRUST):0;
        pos={get(NAV_X),get(NAV_Z),0};
        auto rot=globe::turn(readNaval(id,0,NAV_HEADING));
        bow={float(rot.c),float(rot.s),0};
        beam={-bow.y,bow.x,0};
    }
};
static void data(int i,V v,float w){
    cameraData[i]=v.x;cameraData[i+1]=v.y;cameraData[i+2]=v.z;cameraData[i+3]=w;
}
static void camera(const Craft& s,float w,float h,float yaw,float pitch,float zoom,float lift){
    const V front=offset(mul(s.bow,fcos(yaw)),s.beam,fsin(yaw));
    right={-front.y,front.x,0};
    forward={front.x*fcos(pitch),front.y*fcos(pitch),-fsin(pitch)};
    up=crossV(forward,right);
    focal=h*1.28f*clip(w/h/.94f,.48f,1);
    float distance=s.length*1.5f/zoom;
    eye=offset(s.pos,forward,-distance);
    data(0,eye,focal);
    data(4,right,clip(.56f-lift/h,.32f,.65f));
    data(8,up,w);data(12,forward,h);
    cameraData[46]=s.get(NAV_OPPONENTS);
    cameraData[47]=31;
}

// Render the drydock ships with their asymmetric engines, outriggers and
// replacement plates. Map their local fore/aft and beam spans independently
// to the same dimensions as the simulation's collision ellipse.
struct Fit {float span,beam,mid,depth;};
constexpr Fit fit[]={{3.39f,2.55f,-.006f,.2f},{3.59f,2.8f,.05f,.245f},
    {3.4f,2.32f,.15f,.2f},{3.04f,2.04f,.28f,.255f},{2.5f,3.98f,0,.24f}};
static void body(const Craft& s){
    origin();depthBias=-.5f;
    const auto& f=fit[s.kind];
    int first=countV;
    if(!s.irt())yard::ship(s.kind,true,false);
    else{
        using namespace sector::irtShips;
        bool guard=s.kind==NAV_MANTLE;
        chamber(0,0,.1f,guard?.54f:.38f,false,time);
        demo::shell(-1.22f,-.31f,0,0,.05f,.15f,.29f,.22f,.33f,ink);
        demo::shell(-.44f,guard?1.19f:.56f,0,0,.08f,.32f,.06f,.34f,.09f,deep);
        for(int side=-1;side<=1;side+=2){
            if(guard){
                wing(side,.67f,0,-.8f,1.91f,.51f,.16f,.34f,.34f,time,false);
                wing(side,-.75f,.08f,.52f,1.72f,-.5f,.14f,.22f,.13f,time,false);
            }else{
                wing(side,-.79f,.06f,1.78f,.21f,-.05f,.51f,.24f,.3f,time,false);
                wing(side,-.75f,.08f,-1.2f,.98f,.15f,.03f,.14f,.1f,time,false);
            }
            for(int j=0;j<7;j++){
                float x=.12f*j-.86f;
                rod({x,.11f*side,.25f},{x-.17f,.26f*side,.055f},.027f,edge);
            }
        }
    }
    for(int i=first;i<countV;i++){
        auto& v=vertices[i];
        V p=s.point((v.x-f.mid)*s.length/f.span,v.y*s.width/f.beam,v.z*f.depth*s.length);
        v.x=p.x;v.y=p.y;v.z=p.z;
    }
}
// Fractions of hull length, in the same frame as the gun mounts. The
// exhaust starts on the rim of the actual nozzle, including on Irt hulls.
static V vent(const Craft& s,int end,int side){
    return {.30f*end,(end>0?.265f:.405f)*side*s.width/s.length,.018f};
}
static V ventWorld(const Craft& s,int end,int side){
    const V v=mul(vent(s,end,side),s.length);
    return s.point(v.x,v.y,v.z);
}
static void thrusters(const Craft& s){
    const bool failed=s.power(PW_FAILED,PW_MANEUVER);
    const Color plate=failed?0x49332b:s.irt()?0x4c8388:0x8396a4;
    for(int end=-1;end<=1;end+=2)for(int side=-1;side<=1;side+=2){
        V rim=vent(s,end,side);
        const float x=rim.x,y=rim.y,z=rim.z;
        box(x,y*.44f,z,.043f,fabsf(y)*.88f,.022f,0x354456);
        rod({x-.012f*end,.012f*side,z+.009f},{x,y-.025f*side,z+.012f},.005f,plate,6);
        box(x,y-.032f*side,z,.051f,.035f,.036f,plate);
        box(x,y-.032f*side,z+.019f,.029f,.022f,.005f,0x2a3944);
        rod({x,y-.025f*side,z},rim,.016f,0x263645,8);
        rod({x,y-.012f*side,z},{x,y-.006f*side,z},.018f,failed?0x422c2a:0xbf8656,8);
    }
}
// The mounts train on the lead point. The two guns of a broadside straddle
// the simulator's common muzzle. Damaged breeches lose their running lights.
static void mounts(const Craft& s){
    origin(s.pos.x,s.pos.y);depthBias=-.5f;
    rc=s.bow.x;rs=s.bow.y;modelScale=s.length;
    thrusters(s);
    for(int g=0;g<4;g++){
        const V axis=dir(g*PI/2),along={-axis.y,axis.x,0};
        const bool pair=s.power(PW_BARRELS,g)>1,energy=s.power(PW_WEAPON,g)==PW_ENERGY;
        float reach=s.get(NAV_HALF_ARC,g);
        float angle=g*PI/2;
        if(s.get(NAV_IN_ARC,g) && (!s.id || !readPower(0,0,PW_HIDDEN)))angle+=clip(s.get(NAV_OFFSET,g),-reach,reach);
        const V a=dir(angle);
        const bool failed=s.power(PW_FAILED,PW_GUN_BOW+g)>0;
        const float gunAge=s.get(NAV_SHOT_AGE,g);
        float recoil=gunAge<0?0:clip(1-gunAge/.27f);
        for(int i=0;i<1+int(pair);++i){
            V mount=offset(mul(axis,pair?.33f*s.width/s.length:.381f),along,pair?(i?-.085f:.115f):0);
            float x=mount.x,y=mount.y;
            float z=pair?.048f:.052f;
            if(pair){
                float reach=.317f*s.width/s.length;
                int side=axis.y>0?1:-1;
                box(x,side*reach*.72f,.013f,.108f,.86f*reach,.042f,0x384353);
                for(int j=-1;j<=1;j+=2){
                    rod({x+.047f*j,side*.038f,.032f},{x+j*.033f,y,.022f},.009f,0x8e8477,6);
                    rod({x+.047f*j,side*.055f,-.024f},{x+j*.033f,y,-.012f},.009f,0x65727c,6);
                }
            }
            // Small removable flange, armour skirt and elevation trunnion.
            cyl(x,y,.011f,.041f,.058f,0x354352,8,.048f);
            cyl(x,y,.027f,.049f,.006f,0x8a8881,8);
            for(int j=0;j<4;j++)cyl(x,y,-.007f+j*.007f,.045f,.004f,0x182332,8);
            cyl(x,y,z,.044f,.017f,0x152333,10,.041f);
            cyl(x,y,z+.01f,.041f,.005f,0xab7247,10);
            cyl(x,y,z+.021f,.037f,.021f,failed?0x462e29:0x899ca1,8,.029f);
            box(x,y,z+.031f,.046f,.042f,.013f,0x404a56,angle);
            V breech={x,y,z+.021f};
            V tip=offset(breech,a,(pair?.106f:.091f)-.017f*recoil);
            rod(breech,tip,.0085f,0x1d2938,8);
            rod(offset(breech,a,.028f),offset(tip,a,-.034f),.011f,0x69767b,8);
            rod(offset(tip,a,-.018f),tip,.011f,0xb68757,8);
            if(!failed)rod(offset(tip,a,-.008f),offset(tip,a,-.004f),.012f,energy?0x91faff:0xffde90,8);
        }
    }
}
static void solids(const Craft& s,int opponents){
    // Retain camera slots of the duel. Flankers occupy the extended block.
    int base=s.id<2 ? 16+s.id*4 : 48+(s.id-2)*16;
    int stride=s.id<2 ? 8 : 4;
    data(base,s.pos,s.length);
    data(base+stride,s.bow,s.health);
    data(base+2*stride,{s.thrust,s.power(PW_HIDDEN),s.width},time);
    // Last impact and last breach by sector in the hull's local frame.
    // The event buffer belongs to the attacker.
    float flashAge=999,scarAge=999,impact=0,breach=-1;
    for(int id=0;id<=opponents;++id)for(int group=0;group<4;group++){
        auto shot=[&](int k){return readNaval(id,group,k);};
        if(shot(NAV_HIT_TARGET)!=s.id)continue;
        float age=shot(NAV_HIT_AGE);
        if(age<0)continue;
        if(age<flashAge){flashAge=age;impact=shot(NAV_HIT_SECTOR);}
        if(age<scarAge&&shot(NAV_HIT_HULL)>0){scarAge=age;breach=shot(NAV_HIT_SECTOR);}
    }
    int j=s.id<2 ? 40+3*s.id : base+12;
    cameraData[j]=impact;cameraData[j+1]=flashAge;cameraData[j+2]=breach;
    if(s.id && (s.power(PW_HIDDEN)||s.health<=0))return;
    int first=countV;
    body(s);mounts(s);
    for(int i=first;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(unsigned((s.id<2 ? 1 : 3)+s.id)<<24);
}

// World-fixed salvage, fragments of ruined wheel stations and the nearer
// layer of frost below the flight plane provide different parallax speeds.
static void debris(){
    const int first=countV;
    for(int i=0;i<120;i++){
        unsigned k=i*48+997;
        float a=i*2.4f,r=820+624*jitter(k);
        V p={r*fcos(a),r*fsin(a),-139+345*jitter(k+1)};
        if(p.z>-65&&p.z<60)p.z-=110;
        const float size=2+32*(.5f+jitter(k+2))*(.5f+jitter(k+2));
        if(dot(sub(p,eye),forward)<-size)continue;
        origin(p.x,p.y,p.z,a);depthBias=-.5f;
        demo::stone(0,0,0,size,size*.78f,k,0x746e6c);
        demo::stone(size*.48f,-size*.42f,0,size*.68f,size*.74f,k+3,0x726968);
        for(int j=0;j<3;j++){
            float r=.08f+.56f*(jitter(k+10+j)+.5f);
            float a=6.28f*jitter(k+17+j);
            float u=size*(j==2?1.7f:.77f);
            demo::stone(u*fcos(a),u*fsin(a),size*jitter(k+24+j),size*r,size*r*.79f,k+31+j,0x857a70);
        }
    }
    for(int i=first;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(4u<<24);
    const int stations=countV;
    for(int side=-1;side<=1;side+=2){
        origin(side*817,-side*795,-157,.06f);depthBias=-.5f;
        for(int i=0;i<52;i++){
            if((i>2&&i<12)||i==19||i==42||i==43)continue;
            auto at=[](int j,float r,float u){
                float a=j*PI/26;
                return V{u,r*fcos(a),r*fsin(a)};
            };
            for(int j=-1;j<=1;j+=2){
                rod(at(i,181,j*12),at(i+1,181,j*12),3,0xa99f8b);
                rod(at(i,162,j*8),at(i+1,162,j*8),2,0x647588);
                rod(at(i,162,j*8),at(i+1,181,j*12),2,0x687482);
                rod(at(i,162,j*8),at(i,181,j*12),2,0x52667a);
            }
            rod(at(i,181,-13),at(i,181,13),4,0x5a5e61);
            if(i%7==0)rod(at(i,157,0),at(i,120,0),6,0xcba363);
        }
    }
    for(int i=stations;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(3u<<24);
}

static void emit(V p,Color c,float alpha){
    vertices[countV++]={p.x,p.y,p.z,(rgba(c,1)&0xffffff)|(unsigned(clip(alpha)*255)<<24)};
}
static void flash(V p,float size,Color c,float light,float stretch=1){
    if(light<.004f||countV+72>MAX_VERTS)return;
    V prev=offset(p,right,size*stretch);
    for(int i=1;i<=12;i++){
        V u=dir(PI*i/6),edge=offset(offset(p,right,u.x*size*stretch),up,u.y*size);
        emit(p,c,light);emit(prev,c,0);emit(edge,c,0);
        prev=edge;
    }
}
static void ribbon(V a,V b,float width,Color c,float start,float end,float tail=1){
    if(countV+6>MAX_VERTS)return;
    V edge=unitV(crossV(sub(b,a),sub(eye,a)),width*.5f);
    emit(sub(a,edge),c,start);emit(sumV(a,edge),c,start);emit(offset(b,edge,tail),c,end);
    emit(sub(a,edge),c,start);emit(offset(b,edge,tail),c,end);emit(offset(b,edge,-tail),c,end);
}
static void frost(const Craft& s){
    const int x=int(__builtin_floorf(eye.x/88)),y=int(__builtin_floorf(eye.y/88));
    for(int i=x-4;i<=x+4;i++)for(int j=y-4;j<=y+4;j++)for(unsigned n=0;n<28;n++){
        unsigned k=(unsigned(i)*259169+unsigned(j)*61943+n)*13;
        V p={(i+jitter(k)+.5f)*88,(j+jitter(k+1)+.5f)*88,jitter(k+2)*189};
        V v=sub(p,eye);
        float d=dot(v,forward);
        if(d<9||d>380||fabsf(dot(v,right))>d||fabsf(dot(v,up))>d*.8f)continue;
        float fade=clip((d-9)/20)*clip((361-d)/152)*(.62f+.57f*jitter(k+3));
        float r=.05f+.92f*d/focal;
        flash(p,r,0xcde1fc,fade);
        ribbon(p,offset(p,{s.get(NAV_VX),s.get(NAV_VZ),0},.034f),r*.76f,0xb3cee5,.4f*fade,0);
    }
}

// Five overlapping strips are replaced by a single cross-section with
// a peaked centre. Both edges fade to zero even at a glancing view.
static void plume(V a,V b,float radius,float tail,Color c,float from,float to){
    const V edge=unitV(crossV(sub(b,a),sub(eye,a)),radius);
    static constexpr float width[]={-1,-.5f,-.2f,0,.2f,.5f,1};
    static constexpr float opacity[]={0,.25f,.76f,1,.76f,.25f,0};
    for(int i=0;i<6;i++){
        if(countV+6>MAX_VERTS)return;
        auto at=[&](int j,bool end){
            V p=offset(end?b:a,edge,width[j]*(end?tail:1));
            emit(p,c,opacity[j]*(end?to:from));
        };
        at(i,false);at(i+1,false);at(i+1,true);
        at(i,false);at(i+1,true);at(i,true);
    }
}
static void motor(const Craft& s,float x,float y,float z,float r){
    const auto& f=fit[s.kind];
    V nozzle=s.point((x-f.mid)*s.length/f.span,y*s.width/f.beam,z*f.depth*s.length);
    r*=s.width/f.beam;
    const float power=s.health>0?.39f+.61f*s.thrust:0;
    const float length=(.16f+.39f*s.thrust)*s.length;
    Color jet=s.irt()?0x45dbc7:0x3c97ff;
    nozzle=offset(nozzle,s.bow,-r*.35f);
    flash(nozzle,3.7f*r,jet,.3f+power*.4f);
    flash(nozzle,1.55f*r,0xcdfaff,.81f);
    flash(nozzle,.57f*r,0x72bcff,.31f,8.2f);
    for(int i=0;i<3;i++){
        float k=1-i*.27f;
        V plume=offset(nozzle,s.bow,-length*k*(1+.04f*fsin(39*time+y)));
        stern::plume(nozzle,plume,r*(3.28f-i*1.29f),.51f,i==2?0xa9ffff:jet,power*(.27f+.32f*i),0);
    }
    for(int i=0;i<8;i++){
        float u=time*2.5f+.125f*i;
        u-=int(u);
        flash(offset(nozzle,s.bow,-u*length),1.6f*r*(1-u),jet,power*.46f*(1-u));
    }
}
static void exhaust(const Craft& s){
    // Braking jets vent towards the bow. At neutral or with no
    // current, inertial travel alone cannot light the main exhaust.
    float speed=s.get(NAV_SPEED),setting=s.get(NAV_TARGET_SPEED);
    if(s.power(PW_INPUT,PW_DRIVE)<=0 || s.thrust<=.001f || s.get(NAV_MODE)==NAV_DRIFT)return;
    if(setting<0 || speed>setting+.1f){
        for(int i=-1;i<=1;i+=2){
            V vent=offset(ventWorld(s,1,i),s.bow,.022f*s.length);
            plume(vent,offset(vent,s.bow,.24f*s.length*s.thrust),1.4f,.35f,0x68bfff,s.thrust,0);
            flash(vent,2.1f,0xacf7ff,.72f*s.thrust);
        }
    }else if(s.kind==NAV_VESPER){
        motor(s,-1.51f,.743f,-.048f,.211f);
        motor(s,-1.33f,-.727f,-.034f,.164f);
    }else if(s.kind==NAV_SWIFT)motor(s,-1.39f,0,0,.273f);
    else if(s.kind==NAV_ARGOS){
        motor(s,-1.386f,0,-.061f,.186f);
        for(int i=-1;i<=1;i+=2)motor(s,-1.512f,.754f*i,0,.249f);
    }else motor(s,-1.25f,0,0,.19f);
}
static void engines(const Craft& s){
    if(s.health<=0||s.power(PW_HIDDEN))return;
    exhaust(s);
    // Two opposite transverse plumes. Counter-steering swaps the active
    // pair while the hull is still rotating in the previous direction.
    const float jets=s.get(NAV_JETS),power=fabsf(jets)/s.power(PW_RATING,PW_MANEUVER);
    if(power>.01f)for(int i=-1;i<=1;i+=2){
        const int dir=jets<0 ? i : -i;
        const V p=ventWorld(s,i,dir);
        const V tip=offset(p,s.beam,dir*(2.5f+4.5f*power));
        plume(p,tip,1.15f,.23f,0x67c7ff,clip(power),0);
        flash(p,1.4f+power,0xa7eeff,clip(power)*.7f);
    }
}

#include "salvo31.inc"

static void scene(float w,float h,float yaw,float pitch,float zoom,int group,float lift){
    Craft all[4]{};
    Craft& own=all[0];
    int opponents=int(readNaval(0,0,NAV_OPPONENTS));
    for(int i=0;i<=opponents;++i)all[i].read(i);
    time=own.get(NAV_SECONDS);
    camera(own,w,h,yaw,pitch,zoom,lift);
    // Identity transform for the shared procedural builders. Unlike the
    // chart, this pass uses true eye-space depth and GPU perspective.
    sx=sy=rx=1;cx=cy=originX=originY=ry=rise=0;dip=-1;depthScale=1;
    yardLight=true;
    for(int i=0;i<=opponents;++i)solids(all[i],opponents);
    debris();
    yardLight=false;opaque=countV;
    origin();
    frost(own);
    guides(own,group);
    for(int i=0;i<=opponents;++i){
        engines(all[i]);
        salvo(all[i],all);
    }
}
} // namespace stern

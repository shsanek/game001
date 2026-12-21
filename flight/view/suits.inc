namespace suits {
static V soles[2],palms[2];
static V blend(V a,V b,float t){
    return {a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t};
}

// A pigment is a material byte followed by unlit RGB. Only the opaque suit
// triangles use these six tags. The fragment shader supplies the incident light.
constexpr Color steel=233u<<24, gilt=234u<<24, wool=235u<<24, hide=236u<<24,
                lamp=237u<<24, pane=238u<<24;
constexpr Color black=hide|0x362b26, strap=hide|0x623f2c, seam=hide|0x171719,
                iron=steel|0x434a50, chain=steel|0x586067, brass=gilt|0xcd9a58,
                bronze=gilt|0x95602f, thread=gilt|0xefca86;
#include "outfit.inc"
static V sub(V a,V b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
static V mul(V v,float s){return {v.x*s,v.y*s,v.z*s};}
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V offset(V a,V v,float s){return sumV(a,mul(v,s));}
static Color pack(Color c){
    return (c&0xff00ff00u)|((c&255)<<16)|((c>>16)&255);
}
static void face(V a,V b,V c,Color mat){
    if(countV>MAX_VERTS-3)return;
    Color m=pack(mat);
    if(studio){
        // Fixed studio key. Portrait triangles do not sample the tactical
        // light map or inherit lighting from the last planet on screen.
        V n=unitV(crossV(sub(b,a),sub(c,a)),1);
        n={rc*n.x-rs*n.y,rs*n.x+rc*n.y,n.z};
        if(dot(n,{0,rise,dip})<0)n=mul(n,-1);
        float key=dot(n,{-.46f,.64f,.60f}),rim=dot(n,{.84f,-.2f,.5f});
        const auto tag=mat&0xff000000u;
        float k=.41f+.69f*(key>0?key:0)+.14f*n.z;
        if(rim>0)k+=(tag==steel?.79f:.42f)*rim*rim;
        if(tag==lamp||tag==pane)k=1.06f;
        if(tag==pane)k+=.46f*n.x+.34f*n.z;
        m=(rgba(mat&0xffffff,k)&0xffffff)|(tag+(16u<<24));
    }
    vertex(a,m);vertex(b,m);vertex(c,m);
}
static void panel(V a,V b,V c,V d,Color mat){
    face(a,b,c,mat);face(a,c,d,mat);
}
struct Frame{
    V p,x,y,z;
    V at(float u,float v=0,float w=0)const{
        return offset(offset(offset(p,x,u),y,v),z,w);
    }
    Frame move(float u,float v,float w)const{return {at(u,v,w),x,y,z};}
};
static Frame heading(V p,float yaw,float incline=0){
    float c=fcos(yaw),s=fsin(yaw),b=fcos(incline),d=fsin(incline);
    return {p,{b*c,b*s,-d},{-s,c,0},{d*c,d*s,b}};
}
static Frame axis(V a,V b,V side={0,1,0}){
    V z=unitV(sub(b,a),1),x=unitV(crossV(side,z),1);
    return {a,x,crossV(z,x),z};
}

// Each section describes the upper rim of a single band. Shift the centre
// and pitch the rim to model fabric folds, sleeves and flexible seals.
struct Section {
    float z,r,s;
    Color c;
    float x=0,y=0,pitch=0,roll=0;
};
template<int N> static void loft(const Frame &f,const Section (&profile)[N],int n=6,
                                  bool cap=true,bool base=false){
    V b[12]; float dx[12],dy[12];
    for(int j=0;j<n;j++){
        float u=fcos(j*2*PI/n),v=fsin(j*2*PI/n);
        dx[j]=u;dy[j]=v;
    }
    for(int k=0;k<N;k++){
        auto r=profile[k];
        V p=f.at(r.x,r.y,r.z);
        V row[12];
        for(int j=0;j<n;j++){
            float u=dx[j],v=dy[j];
            row[j]=offset(offset(offset(p,f.x,r.r*u),f.y,r.s*v),f.z,u*r.pitch+v*r.roll);
        }
        for(int j=0;j<n;j++){
            int t=(j+1)%n;
            if(k)panel(b[j],b[t],row[t],row[j],r.c);
            if((cap&&k==N-1)||(base&&!k))face(row[j],row[t],p,r.c);
        }
        for(int j=0;j<n;j++)b[j]=row[j];
    }
}
static void flute(V a,V b,float r,float end,Color c,int n=4){
    V d=sub(b,a);
    auto f=axis(a,b,fabsf(d.y)>fabsf(d.x)?V{1,0,0}:V{0,1,0});
    V last=f.x;
    for(int i=1;i<=n;i++){
        float t=2*PI*i/n;
        V next=offset(mul(f.x,fcos(t)),f.y,fsin(t));
        if(end<=0)face(offset(a,last,r),offset(a,next,r),b,c);
        else panel(offset(a,last,r),offset(a,next,r),offset(b,next,end),offset(b,last,end),c);
        last=next;
    }
}
// Inlaid four-pointed compass, cut in relief along the local first two axes.
static void rose(V p,V u,V v,V normal,Color c,bool split=false){
    V peak=sumV(p,normal);
    for(int i=0;i<4;i++){
        V t=sumV(p,u);
        V a=offset(offset(p,u,.25f),v,.22f),b=offset(offset(p,u,.25f),v,-.22f);
        face(a,peak,t,c);
        face(b,peak,t,split?bronze:c);
        V temp=v;v=mul(u,-1);u=temp;
    }
}
#include "workwear.inc"
#include "inhabitants.inc"
#include "faces.inc"
#include "modules.inc"
// Pose weights are evaluated at a single presentation time. The same
// rig handles both sides, with the feet planted through a turn or recoil.
struct Gesture {
    int type=-1;
    float wind=0,send=0,brace=0,flinch=0,dodge=0,fall=0;
    bool travelling=false;
};
static void figure(int id,bool pirate,float time,float zoom,float walk,float stride,const Gesture &g,const Outfit &kit){
    // Use roster identity for the face and stance. Nothing in this pose
    // loop depends on party order, camera angle or the simulation RNG.
    Livery l=livery(id,pirate,zoom>76,kit);
    const int role=kit.module.broken()?ROLE_NONE:gear::role(kit.module.kind);
    float originalScale=modelScale;
    modelScale*=.979f+.079f*jitter(188+id);
    // Large port profile ids must not swallow sub-frame time in a float.
    float t=time*(1.68f+.29f*jitter(15+id))+(id%castCount)*4.74f;
    float breath=fsin(t);
    float idle=1-walk;
    int style=(id+(pirate?2:0))%6;
    float lead=(id%3==1?-1.f:1.f);
    float crouch=(style==2?.115f:style==4?.064f:.013f)+(pirate?.042f:0);
    if(role==ROLE_CLOSE)crouch+=.069f;
    if(role==ROLE_GUARD)crouch+=.042f;
    float bob=.018f*fcos(2*stride);
    float hip=.767f+idle*(.032f*jitter(id+43)-crouch)-walk*(.083f+bob);
    float lean=(pirate?.111f:.041f)+.67f*crouch-.006f*breath+walk*.136f;
    float shift=idle*(.024f*lead+.013f*fsin(.43f*t))+walk*.048f*fsin(stride);
    V pelvis={-.026f-.39f*crouch,shift,hip};
    float yaw=idle*(lead*.243f+.32f*jitter(id+55))+.19f*walk*fcos(stride);
    const bool spread=kit.module.kind>=MOD_FAN && kit.module.kind<=MOD_BEAM;
    const bool near=g.type>=0&&!itemskills::ranged(g.type),focus=itemskills::mastery(g.type)==PERK_PRISM;
    const float wind=g.wind,send=g.send,recoil=g.flinch;
    float effort=wind+send;
    float crouching=.092f*wind+(near?.117f:.044f)*send+.12f*recoil+.132f*g.dodge+.26f*g.fall;
    pelvis.x+=(near?.15f:.043f)*send-.083f*wind-.107f*recoil;
    pelvis.y+=.087f*g.dodge;
    pelvis.z-=crouching;
    lean+=(near?.37f:.08f)*send-.17f*wind-.57f*recoil+.34f*g.dodge+.85f*g.fall;
    yaw=yaw*(1-effort)+(near?1.12f:focus?.07f:.49f)*wind-(near?.61f:focus?.01f:.29f)*send
        +.36f*recoil+.66f*g.dodge;
    V shoulders=sumV(pelvis,{.441f*fsin(lean),.012f*fsin(t*.45f),.441f*fcos(lean)+.0065f*breath});
    auto trunk=heading(shoulders,yaw,lean);
    float reach=.286f*fcos(stride);
    if(g.travelling){
        // Two footfalls per hex. In the weight-bearing part of a stride
        // the planted boot moves back exactly as far as the hips advance.
        // Round both ends for heel strike and toe-off.
        float phase=stride/(2*PI);
        float u=phase>.5f?1-phase:phase;
        constexpr float roll=.09f;
        if(u<roll)u=.5f*(roll+u*u/roll);
        else if(u>.5f-roll)u=.5f-.5f*(roll+(.5f-u)*(.5f-u)/roll);
        reach=1.7320508f*(.25f-u)/modelScale;
    }
    for(int s=-1;s<=1;s+=2){
        float turn=idle*(s==lead?.124f:.59f)+walk*.082f;
        float swing=fsin(stride)*s;
        float x=idle*lead*s*(.124f+.48f*crouch)+walk*reach*s;
        float y=s*(idle*(.168f+.36f*crouch)+walk*.095f);
        float lift=swing<0?(g.travelling?.15f:.117f)*swing*swing*walk:0.f;
        x=x*(1-effort)+s*(.147f*wind+.262f*send);
        y+=s*.064f*(effort+recoil);
        lift+=.092f*fsin(PI*send)*(s>0);
        V ankle={x,y,lift+.078f};
        soles[s>0]=mul({x+.043f*fcos(turn),y+s*.043f*fsin(turn),lift},modelScale);
        V socket=sumV(pelvis,{s*yaw*.095f,s*.088f,0});
        leg(socket,ankle,s,turn,l);
    }
    jacket(trunk,l);
    if(l.post>=RAIDER_MINER)locals::frame(trunk,l,t,send);
    else rigs::shoulders(trunk,l,role);
    for(int s=-1;s<=1;s+=2){
        float upper=-.19f,lower=.54f,inward=.20f;
        if(s==lead){
            constexpr float a[]={.13f,-.21f,.31f,-.04f,.04f,.28f};
            constexpr float b[]={1.73f,1.31f,1.62f,2.14f,1.14f,1.85f};
            upper=a[style];lower=b[style];inward=style==3?.62f:.42f;
        }else if(style==2||style==5){
            upper=-.17f;lower=1.34f;inward=.74f;
        }
        if(s>0&&kit.module.worn()){
            upper=.21f+.14f*jitter(id);lower=1.72f+.19f*jitter(id+4);inward=.19f;
        }
        if(role==ROLE_CLOSE){
            upper=s>0?.38f:.19f;lower=s>0?2.16f:2.31f;inward=.19f;
        }else if(role==ROLE_REACH&&s>0){
            upper=.04f;lower=1.57f;inward=-.21f;
        }else if(role==ROLE_GUARD&&s>0){
            upper=.42f;lower=1.53f;inward=.36f;
        }
        upper=upper*idle+walk*(-.28f-.78f*fcos(stride)*s);
        lower=lower*idle+walk*(1.22f-.88f*fcos(stride)*s);
        // The lens draws both hands together. Contact swings from above
        // the shoulder. A pulse has a single leading palm and a free arm.
        if(s>0||focus){
            upper=upper*(1-effort)+wind*(near?1.19f:focus?.99f:.24f)+send*(near?1.80f:1.55f);
            lower=lower*(1-effort)+wind*(near?2.99f:focus?2.64f:2.22f)+send*(near?1.72f:1.81f);
            inward=inward*(1-effort)+wind*(near?-.45f:focus?.32f:.64f)+send*(focus?.73f:.33f);
        }else{
            upper+=.60f*wind-.71f*send;
            lower+=.62f*wind-.78f*send;
        }
        if(spread){
            // Carry across the chest even at a run. Raise both arms
            // together and keep the off hand forward under the fan.
            const float rise=g.type==BEAM_LANE?.19f:0;
            upper=.43f+.62f*send+.31f*wind-.2f*walk+.08f*walk*fcos(stride)-s*.17f;
            lower=2.04f+.21f*wind+rise*effort-.22f*walk;
            inward=1.1f+.24f*wind;
        }
        upper+=.61f*g.brace-.36f*recoil;
        lower+=.89f*g.brace-.58f*recoil;
        inward+=.26f*g.brace;
        arm(trunk,s,upper+.026f*breath,lower+.041f*breath,inward,l);
    }
    V skull=trunk.at(.027f,0,.179f+.0035f*breath);
    head(heading(skull,.057f*fsin(t*.79f)+.29f*yaw*(effort+g.dodge),
                   .025f*breath-.242f-.39f*recoil+.25f*g.dodge+.65f*g.fall),l);
    // Tilt the module toward the viewer above the glove when idle.
    // Forward rotation follows the stroke. Projectiles leave its centre.
    V palm=focus?blend(palms[1],blend(palms[0],palms[1],.5f),effort):palms[1];
    float tilt=(.69f+.04f*breath)*(1-effort)+.89f*wind+.11f*send;
    float turn=.37f;
    if(role==ROLE_GUARD){
        tilt=.29f+.024f*breath+.16f*wind-.16f*send;
        turn=.51f;
    }else if(role==ROLE_REACH){
        tilt=1.33f+.032f*breath+.15f*wind-1.23f*send-.42f*walk;
        turn=-.12f;
    }
    if(spread){
        palm=blend(palms[0],palms[1],.5f);
        tilt=.29f*(1-effort)+.46f*wind-.26f*walk;
        turn=-.39f;
    }
    auto mount=heading(mul(palm,1/modelScale),yaw+turn*(1-effort),-tilt);
    emitter=mul(module(mount,l,g.type==BEAM_LANE?effort:0),modelScale);
    modelScale=originalScale;
}
} // namespace suits

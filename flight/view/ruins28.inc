#include "../core/ruins28.h"
namespace ruins28 {
using namespace afterwar28;
constexpr Color dark=0x202632,ironwork=0x3e474b,cream=0xe9d9b3,red=0xcd412f,teal=0x348e91,
    lead=0x748697,foil=0xb9cbd1,umber=0x9d4731,gold=0xfeb545,glassBlue=0x2d566f;
static int goal,selected;
static bool lower(V p,V axis,float half,float thick,float h){
    if(cut(p,axis,half,thick,h,false))return true;
    if(crosses(map[goal].p,p,axis,half,thick,h,.58f))return true;
    return selected>=0&&selected<samples&&crosses(map[selected].p,p,axis,half,thick,h,.58f);
}
static unsigned key(int i){return hash(seed+unsigned(i)*491u);}
static float signedUnit(unsigned k){return (int(k%201)-100)*.01f;}
static void patch(float x,float y,float z,float w,float h,float angle,Color c){
    int start=countV;
    box(x,y,z,w,h,.056f,c,angle);
    finish(start);
}
// A sunken impact ring over the actual covered cells. The outer lip
// stays below boot height. A few shards rise above the inner slope.
static void pit(int i){
    const V p=map[i].p;
    const bool large=map[i].zone==LargeImpact;
    const float r=large?4.439f:2.687f;
    if(!inRange(p,r+1))return;
    origin(p.x,p.y);
    int start=countV;
    constexpr int n=28;
    V old[5];
    for(int j=0;j<=n;++j){
        int idx=j%n;
        unsigned k=key(i+idx);
        float angle=idx*PI*2/n;
        auto point=[&](float f,float z){
            return V{f*r*fcos(angle),f*r*fsin(angle),z};
        };
        float v=signedUnit(k);
        V next[]={point(.33f+v*.061f,-1.195f),point(.58f+v*.052f,-.707f+v*.148f),
            point(.759f+v*.055f,.025f),point(.905f+v*.063f,.131f+v*.12f),point(1.02f+v*.033f,.013f)};
        if(j){
            tri({0,0,-1.214f},next[0],old[0],0x181a1d);
            const Color tint[]={0x413632,0x684d40,k%3?0x845d43u:0xbb895cu,0x574138};
            for(int y=0;y<4;++y){
                tri(old[y],next[y],old[y+1],tint[y]);
                tri(next[y],next[y+1],old[y+1],tint[y]);
            }
            if(k%2){
                V a=next[4];
                tri(old[4],a,{a.x*1.173f,a.y*1.173f,.017f},0x302a27);
            }
        }
        for(int y=0;y<5;++y)old[y]=next[y];
    }
    finish(start);
    if(room())for(int j=0;j<14;++j){
        float a=j*.45f;
        float x=r*.818f*fcos(a),y=r*.818f*fsin(a);
        float size=.12f+.067f*(key(i+j)%5);
        ball(x,y,.128f,size,size*.84f,size*.77f,j%2?steel:0x735940,5);
    }
}
// Give each district a different finish. Ground marks follow the
// surveyed level, including both severed halves of the high ramp.
static void floor(int i,int kind){
    const SiteCell& a=map[i];
    int zone=a.zone;
    const unsigned k=key(i);
    origin(a.p.x,a.p.y,a.p.z);
    const bool hall=a.part==LOT_HALL;
    if(a.part==LOT_ROCK)return;
    Color c=kind==1?(zone==Ward?0x909a98:hall?0x786357:zone==Avenue?0x4f4b46:zone==Ejecta?0x53463e:0x96765c):
        kind==2?(zone==Guide?0x303e4d:hall?0x839695:zone==Relay?0x647b80:0x51616d):
        zone==Basin?0x458481:zone==Market?0x8c5a36:hall?0x936a50:0xb38a5c;
    if(zone==Span){
        pavement(0,0,-.006f,pitch,1.5f,ironwork);
        for(int s=-1;s<=1;s+=2){
            pavement(.771f*s,0,.002f,.105f,1.49f,black);
            pavement(0,.633f*s,.004f,1.7f,.177f,0xbd8b52);
        }
        if(room())for(int n=-3;n<=3;++n)pavement(n*.181f,0,.002f,.063f,.97f,edge);
        return;
    }
    // A continuous apron, with a different deck on either side of the
    // threshold. The visible scuffs end where intact rooms begin.
    if(kind!=1 || !a.open() || zone!=Ash)
        pavement(0,0,-.007f,pitch+.001f,1.501f,c);
    if(a.part==LOT_GATE){
        pavement(0,0,-.002f,1.45f,.484f,dark);
        pavement(0,0,.002f,1.37f,.119f,kind==2?gold:cream);
    }
    if(zone==Ejecta){
        int m=room(1)?5:2;
        for(int n=0;n<m;++n){
            unsigned bits=hash(k+unsigned(n));
            float x=.623f*signedUnit(bits),y=.596f*signedUnit(bits>>9);
            float r=.057f+.042f*(bits%5);
            ball(x,y,.031f,r,.6f*r,.61f*r,n%3==0?edge:0x8f7358,4);
        }
    }
    if(zone==Guide||zone==Avenue){
        // Worn traffic guides run under the boarding ring.
        if(kind==2||k%4){
            pavement(0,.646f,.001f,1.634f,.067f,kind==2?0x6a8583:0x967d5f);
            if(room(1)&&k%3)pavement(-.581f,.648f,.003f,.333f,.092f,kind==2?cream:brass);
        }
    }
    if(room(1)&&hall){
        pavement(0,-.703f,-.001f,1.644f,.026f,dark);
        if(k%5==1)for(int j=0;j<4;++j)
            pavement(.51f-.078f*j,-.49f,.002f,.043f,.23f,0x353c3e);
    }
}
static bool wallLike(int j,int zone){
    if(j<0||j>=samples||map[j].zone!=zone)return false;
    return map[j].wall()||map[j].part==LOT_GATE||coord(j,PROP_KIND)>0;
}
static bool across(int i){
    return (i%columns&&wallLike(i-1,map[i].zone))||
        ((i+1)%columns&&wallLike(i+1,map[i].zone));
}
// Broken pressure shells retain shear plates and bent reinforcement
// above crumbling concrete. A cut leaves the plinth and the shear line.
static void rib(int i,const StreetWall& run,float dir,bool low){
    const float w=run.span;
    unsigned k=key(i);
    const float h=low?.69f:1.75f+(k%7)*.288f;
    const Color wall=map[i].zone==Ward?cream:k%3?0xb3987a:0x877666;
    run.course(h*.46f,.774f,h*.92f,wall);
    run.course(.164f,.978f,.332f,ironwork);
    run.course(h*.9f,.81f,.189f,0x574743);
    if(low)return;
    const int m=room(1)?4:2;
    for(int j=0;j<m;++j){
        unsigned n=hash(k+j);
        float dx=(float(j+.5f)/m-.5f)*w;
        float z=.142f+.136f*(n%6);
        slab(dx,0,h*.91f+.5f*z,w/m,.739f,z,n%2?wall:0x877465);
        if(room() && n%3){
            float top=h*.91f+z;
            pipe({dx,.143f,top},{dx+.11f*signedUnit(n),.074f,top+.35f},.036f,umber);
        }
    }
    float d=.424f*dir;
    slab(0,d,h*.55f,w,.116f,.747f,ironwork);
    const bool ward=map[i].zone==Ward;
    slab(0,dir*.488f,h*.55f,w-.179f,.073f,.529f,ward?red:glassBlue);
    if(ward && k%4==0){
        slab(0,dir*.531f,h*.55f,.414f,.037f,.127f,cream);
        slab(0,dir*.536f,h*.55f,.132f,.041f,.394f,cream);
    }else if(room()){
        if(!ward && k%3){
            float e=k%2?.16f:-.16f;
            girder(-w*.34f,h*(.552f-e),w*.31f,h*(.552f+e),.588f*dir+.062f,.092f,.127f,umber);
        }
        for(int n=0;n<3;++n){
            unsigned bits=hash(k+n);
            float x=.319f*w*signedUnit(bits),y=dir*.535f;
            float z=.55f*h+.15f*signedUnit(bits>>9);
            ball(x,y,z,.125f,.012f,.106f,dark,5);
        }
        slab(-w*.403f,0,h*.49f,.108f,1.061f,h*.983f,ironwork);
    }
}
// The evacuated blocks have matching window bands and closed pressure
// blinds. The inhabited courts use overlapping, individually patched
// cargo skins and fabric shades on the very same structural runs.
static void frontage(int i,const StreetWall& run,float dir,float h,int kind,bool low){
    const float w=run.span;
    int z=map[i].zone;
    const bool huts=kind==3;
    constexpr Color paint[]={0xbc593a,0x35857d,0xc89140,0x72828c,0xa35a4d,0x538b99};
    Color base=huts?paint[key(i)%6]:z==Relay?0x678094:0xb3c3b9;
    Color band=huts?(z==Pump?teal:umber):z==Relay?brass:0x455b70;
    run.course(.5f*h,.722f,h,base);
    run.course(.178f,.953f,.352f,ironwork);
    run.course(h-.065f,1.011f,.159f,low?band:dark);
    const int n=int(w/1.76f)+1;
    const float step=w/n;
    if(low){
        run.course(h+.029f,.477f,.056f,base);
        return;
    }
    if(!huts){
        const int decks=h>4?2:1;
        for(int j=0;j<decks;++j){
            const float stride=h/decks,mid=(j+.52f)*stride;
            slab(0,dir*.387f,mid,w-.091f,.123f,stride*.613f,dark);
            run.course(mid+.34f*stride,.951f,.161f,band);
            for(int q=0;q<n;++q){
                float x=(q+.5f)*step-w*.5f;
                unsigned k=key(i*7+q+71*j);
                slab(x,dir*.478f,mid,step-.155f,.091f,stride*.535f,k%3?0x375364:0x46525b);
                if(!room(1))continue;
                slab(x-step*.46f,dir*.469f,mid,.096f,.213f,stride*.69f,foil);
                slab(x,dir*.546f,mid+.147f*stride,step-.196f,.061f,.275f,steel);
                if(k%3==0){
                    for(int t=-2;t<=2;++t)slab(x,dir*.537f,mid+.16f*t,step-.169f,.072f,.087f,lead);
                }else if(k%3==1){
                    girder(x-.36f*step,mid-.48f,x+.36f*step,mid+.49f,.564f*dir+.03f,.107f,.06f,brass);
                    girder(x-.36f*step,mid+.49f,x+.36f*step,mid-.48f,.569f*dir+.03f,.11f,.065f,brass);
                }
            }
        }
        run.course(h+.049f,.802f,.103f,foil);
        if(room(1)){
            run.course(h+.117f,.307f,.044f,steel);
            for(int s=-1;s<=1;s+=2)if(!(s<0?run.left:run.right))
                slab(s*(w-.182f)*.5f,0,h*.504f,.179f,1.111f,h+.127f,base);
        }
        return;
    }
    for(int q=0;q<n;++q){
        float x=(q+.5f)*step-w*.5f;
        unsigned k=key(i*7+q);
        Color skin=paint[k%6];
        float e=h+.08f+(k%4)*.078f;
        slab(x,0,e-.204f,step+.026f,1.122f,.397f,skin);
        slab(x,.386f*dir,h*.49f,step-.086f,.131f,h*.757f,skin);
        if(room(1)){
            slab(x-step*.47f,.469f*dir,h*.49f,.09f,.174f,h*.897f,0x593b2a);
            for(int n=-2;n<=2;++n)
                slab(x+.17f*n*step,.482f*dir,h*.49f,.056f,.062f,h*.768f,skin);
        }
        if(k%3){
            slab(x,.523f*dir,1.156f,.754f,.057f,.556f,dark);
            glass(x,.558f*dir,1.146f,.613f,.052f,.416f,k%2?0xffbe71:0x97e2dd);
            slab(x,.591f*dir,1.138f,.054f,.074f,.478f,dark);
        }
        if(!room())continue;
        if(k%5==1){
            slab(x,.632f*dir,1.563f,step-.013f,.527f,.062f,cream);
            slab(x,.881f*dir,1.519f,step-.013f,.059f,.137f,teal);
        }
        if(k%4==0){
            slab(x,0,e+.171f,.68f,.822f,.33f,steel);
            cyl(x,0,e+.327f,.272f,.096f,dark);
            for(int j=0;j<4;++j)slab(x,.11f*j-.165f,e+.391f,.459f,.04f,.039f,edge);
        }else{
            for(int j=-1;j<=1;++j)
                slab(x+j*.297f*step,0,e+.025f,.075f,1.129f,.06f,k%2?lead:umber);
        }
    }
}
static void wall(int i,int kind){
    const bool along=across(i);
    const int d=along?1:columns,z=map[i].zone;
    auto join=[&](int j){
        return kind!=1&&j>=0&&j<samples&&map[j].zone==z&&map[j].wall()&&
            (!along || i/columns==j/columns)&&across(j)==along;
    };
    if(join(i-d))return;
    int j=i;
    while(join(j+d))j+=d;
    // The full height changes at the rear wall, the pressure gates
    // and partitions. Side runs lie midway between staggered files.
    const auto run=streetWall(i,j,along,kind==1?.387f:.361f,across);
    const float w=run.span;
    const V p=run.p;
    if(!onscreen(p.x,p.y,1,.5f*w+6))return;
    origin(p.x,p.y,0,along?0:halfPi);
    const float dir=rx*rc-ry*rs<0?-1:1;
    const float h=kind==1?4.13f:kind==2?(along&&fabsf(p.y)>16?4.68f:2.48f):
        (z==Pump?2.36f:1.817f+.118f*(key(i)%6));
    const bool low=lower(p,{rc,rs,0},w*.5f,.507f,h+.356f);
    if(kind==1){rib(i,run,dir,low);return;}
    if(z==Shutter){
        slab(0,0,.542f,w,.871f,1.084f,steel);
        slab(0,0,1.083f,w,.964f,.189f,brass);
        for(int j=-2;j<=2;++j)slab(j*.304f,dir*.432f,.61f,.141f,.094f,.837f,dark);
        return;
    }
    frontage(i,run,dir,low?.69f:h,kind,low);
}
// The medevac pod sits on its belly. A fractured end ring exposes the
// ribs, one landing skid survived and the other is embedded in the ash.
static void wreck(int i){
    if(i%columns<2||map[i-2].zone!=Wreck||map[i+2].zone!=Wreck)return;
    const V p=map[i].p;
    const bool low=lower(p,{1,0,0},4.18f,.89f,2.38f);
    const float h=low?.44f:1;
    origin(p.x,p.y,0,-.041f);
    if(lights){
        halo(-2.51f,.694f,1.14f*h,.785f,red,117);
        return;
    }
    const int first=countV;
    struct Rib {float x,w,b,t;};
    constexpr Rib sections[]={{-4.1f,.353f,.2f,.81f},{-3.61f,.694f,.044f,.98f},
        {-3.13f,.784f,.083f,1.53f},{-2.27f,.861f,.117f,1.87f},
        {-1.93f,.857f,.129f,1.9f},{.866f,.855f,.171f,2.16f},
        {1.26f,.843f,.186f,2.21f},{2.61f,.791f,.28f,2.08f},{3.097f,.743f,.313f,1.76f}};
    V old[8];
    int n=0;
    for(auto q:sections){
        V next[8];
        for(int j=0;j<8;++j){
            float phi=(j+.5f)*PI*.25f;
            float y=fcos(phi)*q.w*1.082f;
            float z=.5f*(q.t+q.b+fsin(phi)*(q.t-q.b)*1.082f);
            next[j]={q.x,y,h*(z-y*.133f)};
        }
        for(int j=0;j<8;++j){
            int b=(j+1)%8;
            if(n==0||n==8)tri(next[j],next[b],{q.x,0,(q.b+q.t)*.5f*h},dark);
            Color c=n==2||n==4||n==6?red:n==3&&j<3?glassBlue:j>3&&j<7?ironwork:cream;
            if(n && !(n==7&&(j==1||j==0)))quad(old[j],old[b],next[b],next[j],c);
        }
        for(int j=0;j<8;++j)old[j]=next[j];
        ++n;
    }
    finish(first);
    for(int s=-1;s<=1;s+=2){
        girder(-3.13f,.074f,2.38f,.285f,.727f*s+.083f,.153f,.169f,ironwork);
        girder(-1.91f,1.12f*h,.867f,1.346f*h,.895f*s+.043f,.653f*h,.08f,red);
        slab(-.499f,.953f*s,1.228f*h,.511f,.074f,.145f*h,cream);
        slab(-.499f,.957f*s,1.23f*h,.144f,.082f,.528f*h,cream);
        if(room())for(int k=0;k<4;++k)
            slab(-1.55f+1.93f*(k/2)+.184f*(k%2),s*.951f,1.23f*h,.103f,.072f,.419f*h,dark);
    }
    // Raised rescue designation plate and the dark, torn capsule well.
    if(room()){
        // Spalled nose glass and a peeled skin on the aft shoulder.
        for(int s=-1;s<=1;s+=2){
            pipe({-2.852f,0,1.692f*h},{-2.727f,.567f*s,1.629f*h},.027f,foil);
            pipe({-2.727f,.567f*s,1.629f*h},{-2.854f,.781f*s,1.475f*h},.031f,edge);
            pipe({-1.719f,.426f*s,1.989f*h},{.598f,.416f*s,2.201f*h},.054f,steel);
        }
        for(int n=0;n<6;++n){
            float dx=1.42f+.18f*n;
            pipe({dx,-.701f,1.65f*h},{dx+.066f,-.361f,(1.93f+.039f*(n%3))*h},.081f,ironwork);
        }
    }
    slab(-.521f,0,2.064f*h,1.39f,1.01f,.19f*h,red);
    slab(-.521f,0,2.171f*h,.875f,.235f,.036f,cream);
    slab(-.521f,0,2.171f*h,.237f,.867f,.036f,cream);
    slab(1.967f,0,1.158f*h,1.388f,1.09f,.51f*h,dark);
    for(int j=0;j<3;++j)pipe({1.47f+j*.421f,-.314f,2.158f*h},
        {1.44f+j*.428f,.68f,(1.83f-.143f*j)*h},.067f,steel);
    patch(3.47f,.056f,.111f,1.12f,.79f,.534f,red);
    pipe({3.08f,0,.914f*h},{3.817f,.173f,.18f},.081f,dark);
}
static void fragment(unsigned k,bool low){
    // Alien composite spar with a fluted spine, split at the root.
    const float h=low?.83f:1.55f+.143f*(k%6);
    int first=countV;
    for(int s=-1;s<=1;s+=2){
        V a={-.74f,s*.261f,.083f},b={-.56f,s*.516f,.53f},c={.11f,s*.332f,h*.74f};
        V d={.623f,s*.129f,h},e={.517f,s*.294f,.41f},f={.18f,s*.411f,.13f};
        quad(a,b,c,f,0x35384c);tri(c,d,e,0x607d8e);tri(c,e,f,0x313347);
        V aa={a.x,0,a.z},cc={c.x,0,c.z+.09f},dd={d.x,0,d.z};
        quad(aa,a,b,c,0x473b57);
        quad(c,d,dd,cc,0xa39ca9);
        if(room()){
            pipe({-.557f,s*.522f,.518f},{.118f,s*.35f,h*.762f},.04f,teal);
            pipe({.118f,s*.35f,h*.762f},{.618f,s*.141f,h},.039f,0x75b5ac);
        }
    }
    finish(first);
    for(int j=0;j<3;++j)ball(-.438f+j*.231f,.348f,.167f,.46f,.321f,.274f,0x776451);
}
// An empty cradle with recessed guidance tracks and three pairs of
// locked claws. Its whole footprint is clear except the actual bolts.
static void cradle(V p){
    origin(p.x,p.y);
    int start=countV;
    for(int i=0;i<32;++i){
        auto at=[&](int n,float f,float z){
            return V{f*5.63f*fcos(n*PI/16),f*3.1f*fsin(n*PI/16),z};
        };
        tri({0,0,0},at(i,1,0),at(i+1,1,0),i%2?0x28313c:0x313843);
        quad(at(i,1,.007f),at(i+1,1,.007f),at(i+1,.928f,.007f),at(i,.928f,.007f),i%4?lead:brass);
        quad(at(i,.861f,.008f),at(i+1,.861f,.008f),at(i+1,.786f,.008f),at(i,.786f,.008f),dark);
    }
    ring(1.871f,.017f,cream,32,.131f,true);
    ring(1.557f,.018f,lead,32,.284f);
    finish(start);
    numeral(0,0,.021f,1.23f,6,cream);
    const V q=map[goal].p;
    float length=q.x-p.x-4.9f;
    // The old dock feeder is a recessed cable duct, flush with the
    // floor. Follow the broken ochre stripe to the switchgear.
    for(int s=-1;s<=1;s+=2){
        float x=5.44f+length*.5f;
        pavement(x,s*.168f,.016f,length,.228f,dark);
        pavement(x,s*.168f,.019f,length,.081f,0xbb8237);
        float y=(q.y-p.y)*.5f;
        pavement(length+5.44f+s*.17f,y,.016f,.223f,2*fabsf(y)+.292f,dark);
        pavement(length+5.44f+s*.17f,y,.019f,.081f,2*fabsf(y)+.247f,brass);
        for(int i=1;i<length;i+=2)
            pavement(i+5.329f,s*.161f,.021f,.118f,.264f,lead);
        hazard(s*3.496f,0,.014f,2.341f,.36f);
        if(room())for(int j=0;j<3;++j)
            pavement(s*(3.74f-.32f*j),.801f,.013f,.231f,.307f,0x8a523a);
    }
}
static void clamp(int i,bool low){
    bool south=false;
    for(int v:map[i].to)if(v>i+1&&(map[v].zone==Dock||map[v].zone==Cradle))south=true;
    origin(map[i].p.x,map[i].p.y,0,south?0:PI);
    float h=low?.42f:1;
    slab(0,0,.17f,1.482f,1.396f,.34f,ironwork);
    slab(0,0,.34f,1.268f,1.051f,.142f,brass);
    cyl(0,0,.514f,.529f,.244f,dark,10);
    for(int s=-1;s<=1;s+=2){
        pipe({s*.382f,-.292f,.38f},{s*.441f,.361f,1.69f*h},.137f,steel);
        pipe({s*.441f,.361f,1.69f*h},{s*.411f,.611f,1.536f*h},.151f,brass);
        if(room())pipe({s*.366f,.327f,.39f},{s*.396f,.27f,1.352f*h},.072f,foil);
    }
    slab(0,.348f,1.713f*h,1.297f,.446f,.274f,brass);
    if(room()){
        for(int j=-1;j<=1;++j)
            slab(j*.334f,.302f,1.855f*h,.157f,.454f,.063f,ironwork);
        for(int s=-1;s<=1;s+=2)
            slab(.557f*s,-.477f,.437f,.133f,.229f,.186f,red);
    }
}
static void transformer(bool low){
    float h=low?.413f:1;
    slab(0,0,.174f,1.47f,1.397f,.344f,steel);
    drum(0,0,1.217f*h,.446f,1.936f*h,dark);
    for(int i=0;i<5;++i){
        float z=(.515f+i*.316f)*h;
        cyl(0,0,z,.625f,.167f*h,i%2?umber:brass,10,.588f);
        if(room())cyl(0,0,z+.106f*h,.51f,.044f*h,cream,10);
    }
    drum(0,0,2.053f*h,.611f,.127f*h,lead);
    if(!low){
        cyl(0,0,2.217f,.339f,.249f,steel,8,.192f);
        for(int s=-1;s<=1;s+=2){
            pipe({.621f*s,.115f,.224f},{.621f*s,.115f,2.512f},.052f,ironwork);
            pipe({.621f*s,.115f,2.512f},{0,0,2.301f},.063f,foil);
        }
    }
}
// The pressure tank has a replacement inspection plate, new copper
// strapping and a supply hose feeding a separate valve to the east.
static void reservoir(bool low){
    float h=low?.35f:1;
    slab(0,0,.179f,1.494f,1.336f,.357f,steel);
    int sides=room()?18:10;
    auto band=[&](float a,float b,float r,float u,Color c){
        int start=countV;
        cyl(0,0,(a+b)*.5f*h,r,(b-a)*h,c,sides,u);
        finish(start);
    };
    band(.235f,.59f,.551f,.807f,ironwork);
    band(.59f,2.679f,.807f,.807f,teal);
    band(2.679f,2.939f,.808f,.682f,cream);
    band(2.939f,3.051f,.682f,.348f,cream);
    band(3.051f,3.164f,.322f,.322f,ironwork);
    band(3.164f,3.236f,.341f,.341f,red);
    for(float a=.604f;a<2.8f;a+=.677f)band(a,a+.097f,.841f,.838f,a>1.3f?0xc4773e:lead);
    pipe({.733f,0,.97f*h},{1.125f,0,.97f*h},.114f,brass);
    for(int s=-1;s<=1;s+=2){
        slab(0,s*.798f,1.687f*h,.695f,.071f,.621f*h,cream);
        if(room()){
            for(int j=-1;j<=1;j+=2){
                for(int n=-1;n<=1;n+=2)
                    slab(.257f*j,.839f*s,(1.694f+n*.217f)*h,.052f,.052f,.055f,ironwork);
            }
            slab(0,s*.845f,1.633f*h,.281f,.033f,.187f*h,teal);
            pipe({-.653f,s*.54f,.48f*h},{-.651f,s*.535f,2.878f*h},.042f,ironwork);
        }
    }
    if(room()&&!low)for(int j=0;j<8;++j)pipe({-.732f,-.471f,.425f+j*.336f},{-.732f,.47f,.425f+j*.336f},.026f,lead);
}
static void plot(bool stall,bool low,unsigned k){
    const Color shade=k%2?0xc36338:0x458983;
    slab(0,0,.317f,1.491f,1.086f,.645f,0x754533);
    slab(0,0,.641f,1.542f,1.163f,.104f,cream);
    for(int t=-1;t<=1;t+=2){
        slab(.661f*t,0,.341f,.086f,1.131f,.673f,ironwork);
        slab(0,.236f*t,.713f,1.371f,.405f,.073f,0x413b32);
        for(int j=-2;j<=2;++j){
            float x=j*.267f,y=.238f*t;
            if(stall)ball(x,y,.828f,.159f,.165f,.146f,j%3?gold:red,6);
            else{
                ball(x,y,.83f,.196f,.214f,.217f,j%2?0x78a24f:0x5d914c,5);
                if(room())ball(x-.07f,y+.038f,.978f,.114f,.15f,.23f,0x9eb04d,5);
            }
        }
    }
    if(!stall||low)return;
    for(int t=-1;t<=1;t+=2){
        slab(.713f*t,0,1.354f,.081f,.094f,1.73f,ironwork);
        pipe({.713f*t,-.717f,1.844f},{.713f*t,0,2.184f},.045f,dark);
    }
    int start=countV;
    for(int j=0;j<6;++j)for(int t=-1;t<=1;t+=2){
        float x=-.846f+j*.282f;
        Color cloth=j%2?shade:cream;
        quad({x,0,2.214f},{x+.283f,0,2.214f},{x+.283f,t*.747f,1.926f},{x,t*.747f,1.926f},cloth);
        quad({x,t*.747f,1.926f},{x+.283f,t*.747f,1.926f},{x+.283f,t*.747f,1.783f},{x,t*.747f,1.783f},cloth);
    }
    finish(start);
    glass(0,0,1.903f,1.206f,.073f,.069f,amber);
}
static void console(int z,bool low){
    const Color c=z==Triage?red:z==Tap?teal:brass;
    float h=low?.544f:1;
    slab(0,0,.203f,1.418f,1.116f,.406f,ironwork);
    slab(0,0,1.041f*h,1.214f,.903f,1.794f*h,c);
    slab(0,0,1.42f*h,1.174f,.974f,.787f*h,dark);
    if(z==Tap){
        pipe({-.613f,0,.971f*h},{-.231f,0,.971f*h},.098f,brass);
        for(int s=-1;s<=1;s+=2){
            slab(0,.582f*s,.453f,1.076f,.404f,.19f,foil);
            for(int j=-1;j<=1;j+=2){
                pipe({j*.294f,.437f*s,.837f},{j*.294f,.655f*s,.837f},.047f,brass);
                slab(j*.298f,.61f*s,.921f,.188f,.041f,.076f,red);
            }
        }
    }
    glass(0,0,1.407f*h,.993f,1.048f,.55f*h,0x236b78);
    for(int j=0;j<3;++j)glass(-.102f*j,0,(1.243f+j*.14f)*h,.714f-.18f*j,1.074f,.052f*h,ice);
    slab(0,0,1.924f*h,1.391f,1.108f,.117f,cream);
    if(z==Triage){
        slab(0,0,2.01f*h,.889f,.196f,.075f,red);
        slab(0,0,2.01f*h,.201f,.78f,.075f,red);
    }else if(z==Switch){
        for(int n=-1;n<=1;++n)cyl(n*.38f,0,2.038f*h,.131f,.181f*h,ironwork,8);
    }
}
static void item(int i){
    const auto& a=map[i];
    int z=a.zone;
    const V p=a.p;
    if(z==Cradle){if(!lights)cradle(p);return;}
    if(z==SmallImpact||z==LargeImpact){if(!lights)pit(i);return;}
    if(z==Wreck){wreck(i);return;}
    if(a.part!=LOT_BENCH&&a.part!=LOT_MACHINE&&a.part!=LOT_CRATE)return;
    const unsigned k=key(i);
    origin(p.x,p.y,p.z);
    const bool interactive=z==Triage||z==Switch||z==Tap;
    if(lights){
        if(interactive)halo(0,0,1.486f,1.38f,ice,76);
        if(z==Stall)halo(0,0,1.51f,.981f,amber,102);
        return;
    }
    const bool low=a.part==LOT_BENCH||lower(p,{1,0,0},.791f,.78f,3.291f);
    if(interactive){console(z,low);return;}
    if(z==Scar){origin(p.x,p.y,p.z,signedUnit(k)*2.1f);fragment(k,low);return;}
    if(z==Clamp||z==Anchor){clamp(i,low);return;}
    if(z==Coil){transformer(low);return;}
    if(z==Tank){reservoir(low);return;}
    if(z==Garden||z==Stall){plot(z==Stall,low,k);return;}
    if(z==Scanner){
        slab(0,0,.261f,1.426f,.772f,.526f,steel);
        slab(0,0,.546f,1.588f,.939f,.172f,cream);
        slab(0,0,.704f,1.401f,.801f,.17f,teal);
        slab(-.535f,0,.82f,.377f,.78f,.117f,foil);
        for(int t=-1;t<=1;t+=2)slab(.282f,.444f*t,.802f,.167f,.114f,.593f,red);
        slab(.282f,0,1.127f,.18f,1.034f,.096f,cream);
        return;
    }
    if(z==Fracture){
        for(int n=0;n<3;++n)patch((n-1)*.224f,.23f*signedUnit(k>>n),.19f+n*.221f,1.131f,.696f,.41f*signedUnit(k>>n),n==1?ironwork:0xb89c86);
        for(int n=0;n<4;++n)ball(.176f*(n-2),-.187f,.292f,.541f,.418f,.417f,0x897160,5);
        pipe({-.591f,.315f,.319f},{.434f,.117f,.821f},.068f,umber);
    }else if(z==Cask||z==Boiler){
        const float h=low?.889f:z==Boiler?1.917f:1.415f;
        drum(0,0,.5f*h,.55f,h,z==Boiler?0xa56845:teal);
        for(int j=-1;j<=1;j+=2)drum(0,0,h*(.5f+.372f*j),.585f,.096f,ironwork);
        drum(0,0,h+.062f,.476f,.121f,cream,.301f);
        if(room())pipe({.39f,0,h+.079f},{.513f,.394f,.312f},.043f,lead);
    }else if(z==Bed){
        slab(0,0,.297f,1.472f,.79f,.526f,ironwork);
        slab(0,0,.591f,1.586f,.899f,.169f,cream);
        slab(-.472f,0,.74f,.447f,.761f,.155f,foil);
        slab(.251f,0,.683f,.956f,.926f,.129f,k%2?teal:umber);
        slab(.602f,0,.734f,.112f,.932f,.048f,cream);
    }else if(z==Basin){
        slab(0,0,.327f,1.514f,1.169f,.66f,cream);
        slab(0,0,.677f,1.317f,.977f,.051f,glassBlue);
        slab(0,0,.707f,1.279f,.925f,.037f,teal);
    }else{
        float h=low?.779f:z==Lift?2.283f:1.493f;
        slab(0,0,h*.5f,1.363f,1.238f,h,z==Lift?lead:z==Bin?steel:0x9e623b);
        for(int s=-1;s<=1;s+=2)
            slab(.461f*s,0,.503f*h,.151f,1.321f,h*1.048f,dark);
        if(z==Lift){
            slab(0,0,.492f*h,.699f,1.269f,.83f*h,dark);
            for(int n=0;n<4;++n)slab(0,0,(.331f+n*.148f)*h,.601f,1.286f,.11f,steel);
            slab(0,0,h+.045f,1.411f,1.316f,.091f,brass);
        }else slab(0,0,.678f*h,.447f,1.266f,.191f,cream);
    }
}
static void scene(int kind,bool pass){
    goal=int(readGame(GAME,0,URBAN_GOAL));
    selected=int(readGame(GAME,0,SELECTED));
    cameraData[39]=5;
    if(!pass){
        for(int q=0;q<count;++q)floor(visible[q],kind);
        if(dock){
            origin(-30.873f,gateY);
            pavement(0,0,-.004f,5.575f,8.981f,kind==3?0x79594b:0x525961);
            for(int t=-1;t<=1;t+=2){
                pavement(0,t*4.268f,.002f,5.53f,.104f,cream);
                hazard(-1.217f,t*3.86f,.002f,2.53f,.297f,brass);
            }
            numeral(-1.821f,0,.004f,1.161f,kind,cream);
        }
        for(int i=0;i<samples;++i)if(map[i].wall())wall(i,kind);
    }
    for(int i=0;i<samples;++i){
        int z=map[i].zone;
        if(!z)continue;
        float range=z==Cradle||z==LargeImpact?6.92f:z==Wreck?5.39f:3.85f;
        if(inRange(map[i].p,range))item(i);
    }
}
}

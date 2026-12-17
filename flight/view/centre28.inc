#include "../core/avenue28.h"
namespace centre28 {
using namespace avenue28;
constexpr Color trim=0xefe3cb,frame=0x263344,glaze=0x386281,blue=0x226681,
    coral=0xca5542,sun=0xffbb60,lime=0x6bb78d;
constexpr Color faces[]={0,0xf4deba,0xb6d0d6,0xc7976c,0xcc7655,0xe5cfaa,0x6f8393};
constexpr Color bands[]={0,0xd95647,0x1d7f91,0x547a69,0xb24737,0x915e40,0xb59048};
static int selected;
static bool building(int i){
    return i>=0&&i<samples&&map[i].zone>=Clinic&&map[i].zone<=Garage;
}
static bool horizontal(int i){
    if(!building(i))return false;
    for(int s=-1;s<=1;s+=2){
        int j=i+s;
        if(j>=0&&j<samples&&j/columns==i/columns&&map[j].zone==map[i].zone&&
           (map[j].wall()||map[j].part==LOT_GATE||coord(j,PROP_KIND)>0))return true;
    }
    return false;
}
#include "transit28.inc"
// Unbroken piers belong to the same bay. Local Y is the street side.
// Drop the upper floors on the camera side of a room being entered,
// but leave its footprint, glazing sill and the opposite skyline intact.
static void facade(int i){
    const auto& a=map[i];
    const int zone=a.zone;
    const bool across=horizontal(i);
    const int step=across?1:columns;
    auto joins=[&](int j){
        return building(j)&&map[j].wall()&&map[j].zone==zone&&horizontal(j)==across&&
            (!across||i/columns==j/columns);
    };
    if(joins(i-step))return;
    int j=i;
    while(joins(j+step))j+=step;
    const auto run=streetWall(i,j,across,.355f,horizontal);
    const float w=run.span,x=run.p.x,y=run.p.y;
    if(!onscreen(x,y,1,w*.5f+6))return;
    const bool street=across&&fabsf(y)<10;
    const bool rear=across&&fabsf(y)>13;
    const float angle=across?(y>0?PI:0):halfPi;
    origin(x,y,0,angle);
    const float front=rx*rc-ry*rs;
    const bool inside=building(selected)&&map[selected].zone==zone;
    const float top=rear?6.06f:street?4.7f:2.86f;
    bool low=cut({x,y,0},{rc,rs,0},w*.5f,.42f,top+.23f,false);
    // A held point and a selected route must never be hidden by an
    // uncut wall even when none of our figures have reached it yet.
    const V centre={x,y,0},axis={rc,rs,0};
    const int points[]={selected,int(readGame(GAME,0,URBAN_GOAL))};
    for(int cell:points){
        if(cell>=0&&cell<samples&&crosses(map[cell].p,centre,axis,w*.5f,.5f,top+.41f,.59f))low=true;
    }
    if(across && front<-.05f)low=true;
    if(inside&&front>.01f&&!rear)low=true;
    if(!across && fabsf(ry)<.18f)low=true;
    const float h=low?.71f:top;
    const Color face=faces[zone],band=bands[zone];
    const int bays=int(w/1.53f)+1;
    const float width=w/bays;
    if(lights){
        if(!low&&room(2)&&street)halo(0,.41f,2.41f,1.7f,zone==Transit?ice:sun,60);
        return;
    }
    run.course(h*.5f,.71f,h,face);
    run.course(.21f,.83f,.42f,frame);
    run.course(h-.071f,.88f,.161f,low?band:trim);
    if(low){
        if(room(1))for(int j=0;j<bays;++j)
            slab((j+.5f)*width-.5f*w,0,h+.029f,width-.19f,.43f,.07f,glaze);
        return;
    }
    const float dir=front>0?1:-1;
    const int levels=rear?3:street?2:1;
    const float stride=top/levels;
    for(int level=0;level<levels;++level){
        const float base=stride*level;
        const float high=stride-.66f;
        const bool balcony=level&&zone==Hotel;
        slab(0,dir*.41f,base+.397f+.5f*high,w-.13f,.13f,high,frame);
        run.course(base+stride-.201f,1.02f,.213f,band);
        if(quality==0 && !street)continue;
        for(int b=0;b<bays;++b){
            const float dx=(b+.5f)*width-.5f*w;
            unsigned key=hash(seed+unsigned(i*79+level*13+b));
            const Color tint=key%9==1?0xe2aa71:key%5?glaze:0x6b919e;
            slab(dx,.492f*dir,base+.41f+.5f*high,width-.127f,.052f,high-.158f,tint);
            if(!room(1))continue;
            slab(dx-width*.47f,.49f*dir,base+.41f+.5f*high,.087f,.164f,high,face);
            if(room(2)){
                glass(dx,.519f*dir,base+.21f+high,width-.187f,.049f,.052f,key%3?0x89bdc1:0xefbb8a);
                slab(dx+.24f*width,.538f*dir,base+.359f+.5f*high,.032f,.071f,high-.12f,frame);
            }
        }
        if(balcony&&room(1)){
            slab(0,.65f*dir,base+.31f,w,.92f,.153f,trim);
            slab(0,1.031f*dir,base+.74f,w,.067f,.71f,band);
            slab(0,1.031f*dir,base+1.12f,w,.089f,.079f,frame);
        }
    }
    if(room(1)){
        // Window columns stand proud of the curtain wall. The cornice
        // ties adjacent spans together over their continuous footing.
        for(int s=-1;s<=1;s+=2){
            slab(s*(w*.5f-.092f),0,h*.48f,.184f,1.04f,h*.98f,face);
            slab(s*(w*.5f-.088f),.529f*dir,h*.56f,.063f,.051f,h*.61f,band);
        }
        run.course(h+.053f,1.011f,.109f,frame);
        run.course(h+.122f,.788f,.063f,face);
    }
    if(!street||front<=.01f)return;
    slab(0,.644f,2.08f,w+.08f,1.03f,.175f,zone==Cafe?coral:band);
    slab(0,1.131f,2.04f,w+.041f,.12f,.231f,zone==Cafe?trim:frame);
    glass(0,1.198f,2.087f,w*.91f,.033f,.062f,zone==Transit?ice:sun);
    if(zone==Cafe&&room(1)){
        const int n=int(w/.41f);
        const float width=w/n;
        for(int j=0;j<n;j+=2){
            float dx=(j+.5f)*width-.5f*w;
            slab(dx,.817f,2.174f,width,.751f,.046f,trim);
            slab(dx,1.22f,2.031f,width,.114f,.236f,coral);
        }
    }
    if(zone==Clinic){
        slab(0,.58f,3.18f,1.127f,.21f,1.24f,coral);
        glass(0,.708f,3.18f,.24f,.11f,.88f,trim);
        glass(0,.708f,3.18f,.83f,.11f,.24f,trim);
    }
    if(zone==Transit){
        slab(0,.61f,3.18f,1.33f,.21f,1.17f,frame);
        glass(0,.75f,3.47f,.84f,.12f,.168f,ice);
        glass(0,.75f,3.08f,.184f,.12f,.78f,ice);
    }
}
// Connect the shopfront above the clear opening. Cut the whole lintel
// when a figure moves underneath it, leaving the jambs and guide strip.
static void portal(int i){
    const auto& a=map[i];
    if(!horizontal(i)||fabsf(a.p.y)>10.f){gantry(i);return;}
    if(i%columns&&part(i-1,LOT_GATE)&&map[i-1].zone==a.zone)return;
    int j=i;
    while(j%columns<columns-1&&part(j+1,LOT_GATE)&&map[j+1].zone==a.zone)++j;
    const V p=middle(a.p,map[j].p),axis={1,0,0};
    const int z=a.zone;
    const float w=pitch*(j-i+1);
    origin(p.x,p.y,0,p.y>0?PI:0);
    const int goal=int(readGame(GAME,0,URBAN_GOAL));
    const bool low=rx*rc-ry*rs<.08f||cut(p,axis,w*.5f,.69f,4.76f,false)||
        crosses(map[goal].p,p,axis,w*.5f,.77f,4.76f,.63f)||
        (selected>=0&&selected<samples&&crosses(map[selected].p,p,axis,w*.5f,.77f,4.76f,.63f));
    if(lights){
        if(!low&&room(2))halo(0,.71f,2.067f,1.3f,z==Transit?ice:sun,61);
        return;
    }
    pavement(0,0,.001f,w,.81f,frame);
    pavement(0,.32f,.006f,w-.086f,.063f,z==Transit?ice:sun);
    const float h=low?.63f:2.26f;
    for(int s=-1;s<=1;s+=2){
        slab(s*(w*.5f-.072f),0,h*.5f,.152f,.76f,h,faces[z]);
        glass(s*(w*.5f-.072f),.39f,h*.53f,.039f,.046f,.76f*h,z==Transit?ice:sun);
    }
    if(low)return;
    slab(0,0,3.407f,w+.031f,.704f,2.56f,faces[z]);
    slab(0,.394f,3.52f,w-.131f,.19f,1.99f,frame);
    slab(0,.507f,3.54f,w-.25f,.066f,1.824f,glaze);
    slab(0,.56f,3.54f,.074f,.112f,1.957f,trim);
    slab(0,0,4.59f,w+.041f,1.019f,.206f,bands[z]);
    slab(0,0,4.742f,w+.014f,1.021f,.088f,frame);
    slab(0,.613f,2.127f,w+.113f,1.223f,.271f,bands[z]);
    glass(0,1.233f,2.081f,w-.098f,.034f,.062f,z==Transit?ice:sun);
}
static void work(int i){
    const auto& a=map[i];
    const V p=a.p;
    const int z=a.zone;
    if(a.part==LOT_LANE||a.part==LOT_DOCK||a.part==LOT_COURT)return;
    if(z==CargoLift){apron::lift(p);return;}
    origin(p.x,p.y);
    if(a.part==LOT_GATE){portal(i);return;}
    if(lights){
        if(z==Lamp||z==Kiosk)halo(0,0,1.97f,1.42f,sun,108);
        return;
    }
    const bool low=cut(p,{1,0,0},.81f,.82f,3.8f,false)||
        (z==Screen&&crosses(map[int(readGame(GAME,0,URBAN_GOAL))].p,p,{1,0,0},.84f,.76f,2.51f,.54f));
    switch(z){
        case Tree:case Planter:{
            slab(0,0,.32f,1.58f,1.22f,.64f,0x948677);
            slab(0,0,.633f,1.62f,1.28f,.105f,trim);
            slab(0,0,.701f,1.39f,1.05f,.078f,0x453533);
            if(z==Tree&&!low){
                cyl(0,0,1.57f,.116f,1.94f,0x664c39,6,.067f);
                for(int n=0;n<(room(1)?7:3);++n){
                    const float t=n*2.39f,d=.594f-.074f*n;
                    ball(d*fcos(t),d*fsin(t),2.38f+.18f*n,.83f,.77f,.817f,
                         n<2?0x305345:n<5?0x537a4d:0x91aa58,6);
                }
            }else for(int n=0;n<3;++n)
                ball(.43f*(n-1),0,.831f,.442f,.472f,.24f,n%2?lime:0x56815d,6);
            break;
        }
        case Seat:{
            slab(0,0,.28f,1.13f,.423f,.48f,frame);
            slab(0,0,.521f,1.68f,.678f,.143f,0xbc8053);
            float s=p.y>0?1:-1;
            slab(0,.29f*s,.76f,1.68f,.12f,.433f,0xb47d4d);
            break;
        }
        case Lamp:case Kiosk:{
            const float top=low?.987f:z==Lamp?3.11f:2.26f;
            slab(0,0,top*.47f,.79f,.84f,top*.92f,frame);
            slab(0,0,top*.62f,.86f,.91f,top*.46f,blue);
            glass(0,0,top*.75f,.91f,.93f,.108f,ice);
            slab(0,0,top-.12f,1.18f,1.23f,.191f,trim);
            if(z==Lamp)glass(0,0,top,.761f,.824f,.121f,sun);
            break;
        }
        case Basin:case Island:
            slab(0,0,.37f,1.7321f,1.38f,.74f,trim);
            slab(0,0,.753f,1.66f,1.154f,.054f,blue);
            if(z==Island){
                cyl(0,0,1.09f,.48f,.78f,steel,8,.159f);
                if(!low)cyl(0,0,1.64f,.18f,.81f,0x68cbd2,8,.04f);
            }
            break;
        case Medpod:{
            // The bed, scanner ring and side rails share a low base.
            slab(0,0,.252f,1.357f,.738f,.477f,steel);
            slab(0,0,.516f,1.638f,.934f,.179f,trim);
            slab(0,0,.659f,1.479f,.773f,.147f,0x68b4be);
            slab(-.499f,0,.796f,.416f,.693f,.139f,0xf6f1dc);
            slab(-.772f,0,.793f,.109f,.981f,.628f,coral);
            if(!room(1))break;
            for(int s=-1;s<=1;s+=2){
                slab(.216f,s*.439f,.774f,1.078f,.075f,.125f,trim);
                slab(.233f,s*.467f,.828f,.212f,.102f,.554f,blue);
                glass(.233f,s*.524f,.719f,.125f,.033f,.067f,ice);
            }
            slab(.233f,0,1.123f,.217f,1.032f,.143f,trim);
            glass(.249f,0,1.201f,.094f,.671f,.036f,ice);
            break;
        }
        case Desk:case Rack:case Table:{
            slab(0,0,.427f,1.41f,.916f,.824f,z==Desk?blue:0x7f5744);
            slab(0,0,.872f,1.712f,1.051f,.131f,trim);
            if(!room(1))break;
            if(z==Desk){
                slab(.12f,-.12f,1.092f,.076f,.075f,.412f,frame);
                slab(.12f,-.12f,1.26f,.749f,.134f,.451f,frame);
                glass(.12f,-.113f,1.26f,.667f,.16f,.313f,0x568790);
                tile(.04f,.25f,.944f,.672f,.235f,steel);
            }else if(z==Table){
                cyl(-.36f,.134f,1.021f,.121f,.18f,sun,7);
                cyl(.21f,-.04f,.961f,.244f,.05f,trim,10);
            }else{
                for(int m=0;m<3;++m)slab(.46f*(m-1),0,1.074f,.421f,.676f,.281f,m==1?coral:lime);
            }
            break;
        }
        case Power:case Stock:case Lift:case Screen:{
            const float h=low?1.06f:z==Stock?1.51f:2.37f;
            slab(0,0,h*.5f,1.43f,1.27f,h,z==Stock?0xa57441:steel);
            slab(0,0,h*.65f,1.48f,1.32f,h*.366f,frame);
            if(z==Screen){
                glass(0,0,h*.65f,1.343f,1.36f,h*.257f,0x24758b);
                if(room(1)){
                    // Flight paths and landing lights on the rear console.
                    for(int j=0;j<3;++j)glass(.36f*j-.36f,-.127f,h*.65f,.033f,1.14f,h*.20f,ice);
                    for(int j=0;j<2;++j)glass(0,-.128f,h*(.607f+j*.094f),1.21f,1.14f,.041f,sun);
                    for(int j=0;j<4;++j)slab(.29f*j-.46f,0,h+.042f,.102f,.79f,.087f,frame);
                }
            }
            else for(int s=-1;s<=1;s+=2)slab(.491f*s,0,h*.508f,.098f,1.361f,h*1.03f,trim);
            break;
        }
    }
}
static void scene(int,bool pass){
    cameraData[39]=5;
    selected=int(readGame(GAME,0,SELECTED));
    apron::scene();
    if(!pass){
        // Full-width floor plates under the counters. Each is clipped by
        // actual walls, with two distinct finishes on either side.
        for(int i=0;i<count;++i){
            const auto& a=map[visible[i]];
            if(a.part!=LOT_HALL)continue;
            origin(a.p.x,a.p.y);
            pavement(0,0,-.006f,1.746f,1.512f,a.zone==Transit||a.zone==Clinic?0x77919a:0xb59a78);
        }
    }
    for(int i=0;i<samples;++i)if(map[i].wall())facade(i);
    for(int i=0;i<count;++i)work(visible[i]);
}
}

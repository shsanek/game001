#include "../core/outskirts28.h"
namespace outskirts28 {
using namespace parcels28;
constexpr Color enamel=0xeedcad,red=0xb84732,green=0x48835e,leaf=0xb8c968,
    pine=0x24574e,sea=0x237485,sky=0x4583a6,charcoal=0x263346,
    clayTile=0xb65f37,stone=0xbba78d,rust=0x8e452b,solar=0x314962,
    ochre=0xe49d31,signal=0xffd25c,slate=0x495870;
static int focus,target;
static bool masking(V p,float w,float d,float h,V axis={1,0,0}){
    if(cut(p,axis,w,d,h,false))return true;
    return crosses(map[target].p,p,axis,w,d,h,.56f) ||
        (focus>=0&&focus<samples&&crosses(map[focus].p,p,axis,w,d,h,.56f));
}
static int zoneAt(int i){return i>=0&&i<samples?map[i].zone:0;}
static bool isRoom(int z){return z==House||z==PumpHouse||z==Office;}
static bool partition(int i,int zone){
    return zoneAt(i)==zone&&(map[i].wall()||map[i].part==LOT_GATE||map[i].part==LOT_LANE);
}
static bool horizontal(int i,int z){
    return partition(i-1,z)||partition(i+1,z);
}
// Rectangular walls run from post to post. End panels project into the
// corners. The door cells stay the full width of a single opening.
static void cottage(int i){
    const int z=map[i].zone;
    const bool across=horizontal(i,z),gate=map[i].part==LOT_GATE;
    const int step=across?1:columns;
    auto joins=[&](int j){return zoneAt(j)==z&&map[j].wall()&&horizontal(j,z)==across;};
    if(!gate&&joins(i-step))return;
    int j=i;
    if(!gate)while(joins(j+step))j+=step;
    const auto run=streetWall(i,j,across,.365f,[](int k){return horizontal(k,map[k].zone);});
    const float w=run.span;
    const V p=run.p;
    if(!onscreen(p.x,p.y,1,w*.5f+4))return;
    origin(p.x,p.y,0,across?0:halfPi);
    const float dir=rx*rc-ry*rs>0?1:-1;
    const bool house=z==House;
    const Color coat=house?enamel:z==Office?ochre:0x9fc7bf;
    const Color trim=!house?z==Office?red:sea:p.x< -16?clayTile:pine;
    // Leave the far pitch of the roof and the side returns visible.
    const bool low=masking(p,w*.5f,.64f,3.54f,{rc,rs,0}) ||
        (across&&zoneAt(i+(j-i)/2-int(dir)*columns)==z&&
         zoneAt(i+(j-i)/2+int(dir)*columns)!=z);
    const float h=low?.63f:house?2.45f:2.86f;
    if(lights){
        if(!low&&gate&&room(2))halo(0,.327f*dir,2.14f,.82f,signal,88);
        return;
    }
    const float width=w;
    if(gate){
        pavement(0,0,.001f,w,1.26f,slate);
        for(int s=-1;s<=1;s+=2){
            float x=s*(w*.5f-.069f);
            slab(x,0,h*.5f,.142f,.91f,h,trim);
            glass(x,.473f*dir,h*.56f,.041f,.076f,h*.52f,signal);
        }
        if(low)return;
        slab(0,0,(h+2.01f)*.5f,w,.85f,h-2.01f,coat);
        slab(0,.293f*dir,2.11f,w+.11f,1.524f,.18f,trim);
        glass(0,1.061f*dir,2.104f,.89f,.06f,.058f,signal);
    }else{
        run.course(.22f,.94f,.44f,charcoal);
        run.course((h+.39f)*.5f,.73f,h-.39f,coat);
        if(!low){
            const int bays=int(w/1.76f)+1;
            const float dx=w/bays;
            for(int k=0;k<bays;++k){
                const float x=dx*(k+.5f)-w*.5f;
                const bool lit=hash(seed+i*13+k)%6==0;
                slab(x,.397f*dir,1.38f,dx*.81f,.13f,1.094f,trim);
                slab(x,.476f*dir,1.39f,dx*.672f,.069f,.893f,lit?0xebaa65:solar);
                if(!room(1))continue;
                slab(x-dx*.09f,.517f*dir,1.393f,.062f,.082f,.927f,stone);
                slab(x,.533f*dir,.823f,dx*.89f,.37f,.118f,enamel);
                if(k%2==0){
                    slab(x,.553f*dir,1.753f,dx*.78f,.364f,.09f,trim);
                    if(room(2))for(int n=0;n<3;++n)
                        slab(x,.579f*dir,1.694f-n*.093f,dx*.73f,.074f,.048f,coat);
                }
            }
        }
    }
    run.course(h,1.06f,.174f,trim);
    if(low)return;
    if(house){
        // Folded rain collectors with dark photovoltaic strips. In a
        // cutaway only the narrow roof sections over solid walls remain.
        for(int s=-1;s<=1;s+=2){
            int start=countV;
            const float u=width*.5f,t=h+.58f;
            quad({-u,0,t},{u,0,t},{u,s*.76f,h+.065f},{-u,s*.76f,h+.065f},trim);
            tri({s*u,0,t},{s*u,.76f,h+.065f},{s*u,-.76f,h+.065f},coat);
            if(across&&dir==s&&!gate){
                const int n=int(w/1.1f)+1;
                for(int m=0;m<n;++m){
                    const float left=w*(float(m)/n-.5f)+.048f,right=left+w/n-.096f;
                    quad({left,s*.061f,h+.562f},{right,s*.061f,h+.562f},
                         {right,s*.692f,h+.135f},{left,s*.692f,h+.135f},solar);
                }
            }
            finish(start);
        }
        slab(0,0,h+.576f,width,.169f,.105f,trim);
    }else{
        run.course(h+.101f,1.189f,.169f,charcoal);
        run.course(h+.211f,.878f,.059f,coat);
    }
}
static void controls(bool pump,bool low){
    const float h=low?.87f:1.86f;
    slab(0,0,h*.5f,1.49f,1.03f,h,slate);
    slab(0,0,h*.62f,1.58f,1.119f,h*.64f,pump?sea:ochre);
    slab(0,0,h*.68f,1.357f,1.173f,h*.347f,charcoal);
    for(int k=-1;k<=1;++k)
        glass(k*.388f,0,h*.66f,.243f,1.206f,h*(.172f-.053f*k),pump?ice:signal);
    slab(0,0,h+.034f,1.696f,1.219f,.117f,enamel);
    if(!room(1))return;
    for(int s=-1;s<=1;s+=2){
        slab(0,s*.619f,h*.444f,1.481f,.259f,.122f,charcoal);
        for(int k=0;k<4;++k)
            glass(-.46f+.19f*k,s*.677f,h*.444f+.078f,.105f,.096f,.041f,k==0?red:ice);
        cyl(.479f,s*.658f,h*.444f+.151f,.049f,.22f,steel,6);
        ball(.479f,s*.658f,h*.444f+.265f,.091f,.091f,.091f,red,6);
    }
}
static void storage(int z,bool low){
    if(z==Hearth||z==Basin){
        const bool kitchen=z==Hearth;
        slab(0,0,.346f,1.464f,1.087f,.694f,kitchen?clayTile:steel);
        slab(0,0,.715f,1.62f,1.184f,.117f,enamel);
        slab(.213f,.046f,.779f,.948f,.819f,.026f,kitchen?seal:sea);
        for(int s=-1;s<=1;s+=2){
            if(kitchen)cyl(.197f+s*.215f,.061f,.823f,.17f,.067f,steel,8);
            else slab(.127f,s*.482f,.88f,1.171f,.086f,.206f,steel);
        }
        cyl(-.574f,-.024f,.949f,.129f,.342f,kitchen?green:sea,7);
        cyl(-.574f,-.024f,1.136f,.147f,.079f,brass,7);
        if(!kitchen)pipe({-.593f,-.024f,1.09f},{.025f,-.024f,1.09f},.069f,sea);
    }else if(z==Solar){
        slab(0,0,.268f,1.498f,1.123f,.527f,red);
        const float h=low?.819f:2.461f;
        slab(0,0,h*.5f,.219f,.283f,h,slate);
        girder(-.611f,h-.152f,.629f,h+.094f,.115f,.131f,.222f,enamel);
        for(int j=0;j<4;++j){
            float x=.425f*j-.639f;
            for(int k=-1;k<=1;++k){
                float y=k*.468f;
                quad({x-.194f,y-.219f,h+.204f*x+.067f},{x+.194f,y-.219f,h+.204f*x+.149f},
                     {x+.194f,y+.219f,h+.204f*x+.149f},{x-.194f,y+.219f,h+.204f*x+.067f},sky);
            }
        }
        girder(-.86f,h-.147f,.86f,h+.197f,.733f,.122f,1.469f,solar);
    }else if(z==Cot){
        slab(0,0,.25f,1.479f,.898f,.5f,clayTile);
        slab(0,0,.531f,1.547f,.914f,.154f,enamel);
        slab(.247f,0,.639f,1.021f,.948f,.089f,green);
        slab(-.534f,0,.67f,.342f,.743f,.111f,0xffedc4);
    }else{
        float h=low?.81f:z==Pack?1.38f:1.86f;
        slab(0,0,h*.5f,1.44f,1.184f,h,z==Pack?rust:sea);
        slab(0,0,h-.022f,1.541f,1.256f,.132f,z==Pack?brass:enamel);
        for(int s=-1;s<=1;s+=2){
            slab(s*.517f,0,h*.513f,.132f,1.317f,h*1.034f,seal);
            if(room(1))slab(0,s*.601f,h*.648f,.417f,.054f,.172f,enamel);
        }
    }
}
static void orchard(int i,int z,bool low){
    const bool tree=z==Orchard;
    slab(0,0,.203f,pitch,1.206f,.411f,tree?clayTile:0x876338);
    slab(0,0,.417f,pitch-.106f,1.023f,.067f,0x453531);
    if(tree&&!low){
        const float h=2.465f+jitter(seed+i);
        cyl(0,0,h*.48f,.147f,h*.963f,0x75452f,6,.086f);
        for(int j=0;j<(room(1)?9:4);++j){
            float a=j*2.39f,r=.694f-.069f*j;
            float x=r*fcos(a),y=r*fsin(a),t=h+.132f*j;
            if(j<3)pipe({0,0,h-.88f},{x,y,t},.063f,0x6a4832);
            ball(x,y,t,.861f,.795f,.774f,j<2?pine:j<5?green:0x8aa955,6);
            if(room(2))ball(1.59f*x,1.59f*y,t-.334f,.135f,.135f,.195f,amber,5);
        }
        return;
    }
    if(!room(1)){
        slab(0,0,.595f,pitch-.077f,.91f,.317f,green);
        slab(0,0,.766f,pitch-.211f,.385f,.126f,leaf);
        return;
    }
    for(int j=-1;j<=1;++j){
        const float x=j*.525f;
        for(int s=-1;s<=1;s+=2){
            ball(x,s*.164f,.599f,.297f,.292f,.236f,green,5);
            ball(x,s*.251f,.744f,.244f,.188f,.173f,(i+j)%3?leaf:0x84b17a,5);
        }
        if(room(2))ball(x,0,.86f,.087f,.087f,.128f,0xe68843,5);
    }
    pipe({-.866f,-.484f,.462f},{.866f,-.484f,.462f},.046f,sea);
}
static void pump(int z,bool low){
    const bool drip=z==Irrigator;
    const float h=low?.74f:drip?1.58f:2.292f;
    cyl(0,0,h*.432f,drip?.487f:.651f,h*.864f,sea,10);
    cyl(0,0,h*.862f,drip?.514f:.697f,h*.13f,enamel,10);
    cyl(0,0,h*.965f,drip?.484f:.643f,h*.167f,steel,10,.302f);
    if(!room(1))return;
    for(int s=-1;s<=1;s+=2){
        pipe({s*.693f,0,.06f},{s*.693f,0,h*.667f},.094f,charcoal);
        pipe({s*.693f,0,h*.667f},{0,0,h*.667f},.108f,brass);
        glass(0,s*(drip?.487f:.651f),h*.491f,.106f,.079f,h*.557f,ice);
    }
    if(!drip||low)return;
    float a=.83f*fsin(time);
    for(int s=-1;s<=1;s+=2){
        V tip={.677f*s*fcos(a),.677f*s*fsin(a),h+.339f};
        pipe({0,0,h},tip,.067f,brass);
        ball(tip.x,tip.y,tip.z,.109f,.109f,.106f,ice,6);
    }
}
// The farm service craft has twin chemical tanks, spray bars, a glazed
// one-seat cockpit and four vertical lift ducts. Its shoes land entirely
// on the seven reserved cells of the small landing apron.
static void sprayer(int i){
    if(zoneAt(i-1)!=Sprayer||zoneAt(i+1)!=Sprayer)return;
    const V p=map[i].p;
    const float h=masking(p,2.56f,2.08f,2.18f)?.41f:1;
    if(lights){
        for(int s=-1;s<=1;s+=2)halo(-2.234f,s*.378f,.774f*h,.61f,ice,106);
        return;
    }
    centre28::apron::pad(3.69f,green,4);
    slab(0,0,.582f*h,4.36f,1.146f,.536f*h,charcoal);
    slab(-1.419f,0,1.014f*h,1.79f,1.369f,.589f*h,ochre);
    slab(-.534f,0,1.236f*h,.174f,1.526f,1.307f*h,enamel);
    ship::web({-2.193f,.599f,1.303f*h},{-1.319f,.599f,2.026f*h},
              {-.617f,.599f,2.013f*h},{-.617f,.599f,1.302f*h},1.198f,solar);
    slab(-.924f,0,2.034f*h,.736f,1.321f,.093f*h,ochre);
    for(int s=-1;s<=1;s+=2){
        pipe({-2.176f,.596f*s,1.318f*h},{-1.328f,.596f*s,2.052f*h},.064f,green);
        pipe({-1.328f,.596f*s,2.052f*h},{-.626f,.596f*s,2.052f*h},.068f,green);
        glass(-2.322f,.423f*s,.968f*h,.072f,.343f,.094f*h,ice);
        // Longitudinal tanks with a common rear pump and fold-out nozzles.
        const float y=s*.398f,z=1.334f*h;
        rod({-.403f,y,z},{1.941f,y,z},h*.43f,enamel,12);
        const float bands[]={-.213f,1.435f,1.883f}; for(float x:bands)
            rod({x,y,z},{x+.12f,y,z},h*.454f,green,12);
        pipe({1.996f,y,z},{2.219f,y,z},.106f,steel);
        pipe({2.219f,y,z},{2.219f,y,.594f*h},.102f,brass);
        pipe({2.219f,y,.594f*h},{1.573f,s*1.485f,.594f*h},.089f,green);
        for(int j=-1;j<=1;j+=2){
            float x=j*.5f*pitch;
            slab(x,s*.843f,.937f*h,.829f,.846f,.169f*h,green);
            centre28::apron::nacelle(x,s*1.5f,h,.617f,green);
        }
        slab(1.522f,s*1.522f,.583f*h,.139f,1.048f,.126f*h,ochre);
        for(int j=0;j<3;++j)cyl(1.522f,s*(1.182f+j*.347f),.449f*h,.105f,.173f*h,steel,6,.063f);
    }
    slab(-.398f,0,1.791f*h,.437f,1.569f,.173f*h,green);
    cyl(-.352f,0,1.973f*h,.189f,.238f*h,signal,8);
}
// Exposed reinforced columns carry pairs of beams. A staggered run of
// narrow floor plates leaves the outer edge and the inner bays unfinished.
static bool pier(int i){return zoneAt(i)==ShortPier||zoneAt(i)==TallPier;}
static void post(int i){
    const V p=map[i].p;
    const bool tall=map[i].zone==TallPier;
    const bool bay=fabsf(p.y)<.1f;
    const float top=tall?6.46f:3.62f;
    const bool low=masking(p,.52f,.52f,top+.48f);
    const float h=low?.694f:top;
    slab(0,0,.209f,1.27f,1.27f,.423f,slate);
    slab(0,0,h*.5f,.629f,.657f,h,stone);
    slab(0,0,.566f,.738f,.746f,.224f,ochre);
    if(!low&&room(1)){
        for(int s=-1;s<=1;s+=2)for(int j=-1;j<=1;j+=2)
            slab(.213f*s,.217f*j,h+.239f,.047f,.048f,.516f,rust);
        for(int j=0;j<2;++j)slab(0,0,h+.317f*j,.519f,.526f,.038f,steel);
        slab(0,0,1.307f,.651f,.682f,.076f,seal);
    }
    if(low)return;
    for(int dir=0;dir<2;++dir){
        const int to=i+(dir?4*columns:4);
        if(!pier(to)||(!dir&&(bay||i/columns!=to/columns)))continue;
        // Only bridge columns on the same foundation. A materials aisle
        // four rows wide must stay open above the stacks.
        bool linked=true;
        for(int j=1;j<=3;++j){
            int zone=zoneAt(i+j*(dir?columns:1));
            if(zone!=Pour&&zone!=Screen&&zone!=Brace&&zone!=Bar)linked=false;
        }
        if(!linked)continue;
        const V axis=dir?V{0,1,0}:V{1,0,0},q=map[to].p;
        if(masking(q,.52f,.52f,top+.48f))continue;
        const V mid=middle(p,q);
        const float span=dir?6:4*pitch;
        origin(mid.x,mid.y,0,dir?halfPi:0);
        const int tiers=tall&&zoneAt(to)==TallPier?2:1;
        for(int k=0;k<tiers;++k){
            const float floor=2.86f+2.84f*k;
            if(masking(mid,.5f*span,.43f,floor+.29f,axis))break;
            slab(0,0,floor,span,.53f,.316f,stone);
            slab(0,0,floor-.196f,span,.672f,.127f,rust);
            // The hoist occupies the open east-west bay at the crane.
            // Decking projects inward on the other spans only.
            if(dir || (k==0&&(!pier(i+4*columns)||i/columns==10)) ||
               (k==1&&(!pier(i-4*columns)||i/columns==18)))continue;
            const int s=k?-1:1;
            const int other=i+4*s*columns;
            if(!pier(other)||!pier(other+4)||(zoneAt(other)==TallPier)!=tall)continue;
            if(masking({mid.x,mid.y+s,0},span*.5f,1.36f,floor+.94f))continue;
            int n=2+int(hash(seed+i+k)%3);
            float width=span*.25f;
            for(int j=0;j<n;++j){
                float x=(j+.5f)*width-.5f*span;
                slab(x,.863f*s,floor+.196f,width-.034f,2.073f,.171f,0xc0ad8e);
                if(room(1))slab(x,.142f*s,floor+.293f,width-.191f,.087f,.039f,slate);
            }
            if(room(1)){
                for(int j=0;j<=n;++j)slab(j*width-.5f*span,1.806f*s,floor+.625f,.058f,.087f,.876f,rust);
                slab((n-4)*width*.5f,1.806f*s,floor+1.052f,width*n,.089f,.096f,ochre);
            }
        }
        origin(p.x,p.y);
    }
}
static void materials(int i,int z,bool low){
    if(z==Bar||z==Rack){
        const int n=z==Bar?2:low?2:5;
        slab(0,0,.109f,1.517f,1.238f,.22f,steel);
        for(int j=0;j<n;++j)
            slab(0,0,.327f+j*.244f,pitch-.016f,.998f,.209f,j%2?stone:0xc2b393);
        for(int s=-1;s<=1;s+=2)slab(s*.569f,0,.136f+n*.125f,.103f,1.147f,.271f+n*.248f,rust);
        return;
    }
    if(z==Brace){
        if(zoneAt(i-columns)==Brace)return;
        // Diagonal temporary braces sit between real piers.
        const V p=map[i+columns].p;
        if(masking(p,.37f,2.49f,2.972f)){
            origin(p.x,p.y);
            slab(0,0,.346f,.533f,4.732f,.691f,rust);
            return;
        }
        origin(p.x,p.y,0,halfPi);
        for(int s=-1;s<=1;s+=2)
            girder(-2.844f*s,.294f,2.844f*s,2.78f,.103f*s+.083f,.147f,.172f,rust);
        slab(0,0,1.587f,.489f,.558f,.452f,steel);
        return;
    }
}
static void fence(int i){
    const SiteCell &a=map[i];
    auto same=[&](int j){
        return part(j,LOT_WALL)&&map[j].zone==a.zone&&map[j].p.z==a.p.z;
    };
    if(same(a.to[3]))return;
    int last=i;
    while(same(map[last].to[0]))last=map[last].to[0];
    const V p=middle(a.p,map[last].p);
    const float w=pitch*(last-i+1);
    if(!inRange(p,w*.5f+3))return;
    origin(p.x,p.y);
    const bool sheet=a.zone==Hoarding;
    const float h=masking(p,w*.5f,.31f,2.64f)?.65f:sheet?1.86f:2.536f;
    slab(0,0,h*.5f,w,.476f,h,sheet?sky:stone);
    slab(0,0,h-.097f,w,.584f,.201f,sheet?seal:ochre);
    for(int s=-1;s<=1;s+=2)slab(s*(w*.5f-.092f),0,h*.5f,.183f,.591f,h+.083f,steel);
    for(int k=i;k<=last&&room(1);++k){
        float x=map[k].p.x-p.x;
        for(int j=0;j<4;++j)slab(x-.681f+j*.372f,0,h*.427f,.075f,.551f,h*.77f,sheet?sea:0xa29580);
        if(k%3==1)slab(x,0,h*.49f,.622f,.595f,.311f,sheet?enamel:ochre);
    }
}
// The machine carries one rigid prefabricated wall from a feed slot
// across the aisle, lowers it into the open bay and returns empty. The
// clamp, ropes and panel share a single attachment point throughout.
static void gantryCrane(int i){
    const V p=map[i].p;
    const bool low=masking({p.x+pitch,p.y,0},7.64f,.75f,8.75f);
    const float t=time-14*__builtin_floorf(time/14);
    const float out=ramp(3,6,t),back=ramp(10,13,t);
    const float rise=ramp(.5f,3,t)-ramp(6,8.5f,t);
    const float x=pitch*(-2+5*(out-back));
    const float height=(2.596f+4.064f*(rise+ramp(8.7f,10,t)-ramp(13,14,t)));
    if(lights){
        if(low)return;
        halo(x,-.081f,7.776f,.693f,signal,123);
        if(room(1))halo(.38f,.278f,8.466f,.793f,red,118);
        return;
    }
    constexpr float w=pitch*3;
    for(int j=0;j<2;++j){
        const float u=j?w:-pitch*2;
        slab(u,0,.236f,w-.079f,1.368f,.471f,slate);
        slab(u,0,.49f,w-.489f,.646f,.083f,black);
        for(int s=-1;s<=1;s+=2){
            slab(u,s*.489f,.538f,w-.181f,.263f,.253f,ochre);
            if(room(1))hazard(u,s*.528f,.666f,w-.311f,.193f,signal);
        }
    }
    if(low){
        // Section through the mast just above its foot. The overhead
        // trolley and panel disappear together on the camera side.
        slab(0,0,.32f,1.35f,1.32f,.64f,slate);
        slab(0,0,.65f,1.27f,1.27f,.096f,ochre);
        return;
    }
    // A laced mast, counterweight and rear braces all stand behind the
    // cargo path. Each mast shoe is bolted into the centre pedestal.
    slab(0,.27f,.281f,1.51f,.98f,.56f,seal);
    for(int s=-1;s<=1;s+=2){
        float u=s*.564f;
        slab(u,.53f,3.996f,.215f,.274f,7.387f,ochre);
        slab(u,.518f,1.01f,.368f,.363f,1.27f,rust);
        if(room(1))slab(u,.52f,.597f,.52f,.455f,.19f,slate);
    }
    for(int j=0;j<7;++j){
        const float u=j%2?.54f:-.54f;
        girder(u,(.548f+j*1.015f),-u,(1.563f+j*1.015f),.572f,.137f,.158f,ochre);
    }
    slab(.667f,.212f,7.471f,13.964f,.703f,.264f,rust);
    for(int s=-1;s<=1;s+=2)
        slab(.667f,.212f+s*.334f,8.335f,13.964f,.147f,.197f,ochre);
    for(int j=0;j<=14;++j)slab(-5.641f+j*.922f,.212f,8.335f,.089f,.651f,.112f,rust);
    slab(-5.605f,.152f,7.641f,1.215f,1.061f,1.559f,slate);
    for(int j=0;j<14;++j){
        float u=-4.988f+j*.894f;
        girder(u,(j%2?8.347f:7.488f),u+.894f,(j%2?7.488f:8.347f),.394f,.149f,.414f,ochre);
    }
    for(int s=-1;s<=1;s+=2){
        const float u=s*1.103f+x;
        slab(u,.038f,7.334f,.765f,.901f,.371f,steel);
        slab(u,-.319f,7.264f,.468f,.457f,.163f,signal);
        pipe({u,-.091f,7.277f},{u,-.091f,height},.032f,seal);
    }
    slab(x,-.091f,height+.094f,3.479f,.591f,.188f,ochre);
    if(room(1))hazard(x,-.091f,height+.19f,3.324f,.414f,seal);
    glass(.469f,.161f,8.536f,.202f,.241f,.202f,red);
    const float down=ramp(8.7f,11,t),next=ramp(11,13.5f,t);
    const float u=t<11?pitch*(-2+5*out):-2*pitch;
    const float top=(2.596f+4.064f*rise-2.641f*(down-next));
    // Flanged panel with a rectangular window opening and two clamps.
    if(top<=0)return;
    const Color face=0xe6c49c;
    slab(u,-.091f,top-1.719f,4.314f,.331f,.649f,face);
    slab(u,-.091f,top-.189f,4.314f,.331f,.378f,face);
    for(int s=-1;s<=1;s+=2){
        slab(u+s*1.535f,-.091f,top-.879f,1.244f,.331f,1.043f,face);
        slab(u+s*2.091f,-.091f,top-1.012f,.096f,.381f,2.024f,red);
        if(room(1))slab(u+s*1.103f,-.091f,top-.139f,.304f,.431f,.276f,charcoal);
    }
}
constexpr Color indigo=0x332753,iris=0x6d4c92,teal=0x277278,lichen=0x83dbc5,
    orchid=0xea95ff,husk=0xb3aad2,corona=0xffc478;
// The receiver stands against the same edge as the neighbouring fork.
// DataPost draws the common capture ring and confirmation lights.
static void crystalKey(float t){
    cyl(0,-.669f,.119f,.286f,.238f,indigo,7,.241f);
    cyl(0,-.669f,.283f,.249f,.089f,nacre,7,.314f);
    for(int s=-1;s<=1;s+=2){
        V a={s*.193f,-.669f,.307f},b={s*.372f,-.721f,.607f},c={s*.245f,-.642f,1.091f};
        rod(a,b,.059f,lichen,6);
        rod(b,c,.051f,orchid,6);
    }
    lum=1.6f;
    ball(0,-.653f,.749f+.068f*fsin(3*t),.201f,.156f,.384f,mint,7);
    lum=1;
}
static V radial(float a,float r,float w,float z){
    float c=fcos(a),s=fsin(a);
    return {r*c-w*s,r*s+w*c,z};
}
// Continuous growth bands follow the actual shell from vertex to vertex.
// Each half of a band terminates at the midpoint between two solid cells.
static void carapace(int i,bool low){
    const auto& a=map[i];
    const bool screen=a.zone==Veil;
    const float h=low?.677f:screen?1.87f:2.432f+.76f*jitter(seed+i);
    const bool near=room(1);
    cyl(0,0,.224f,.786f,.454f,indigo,6,.623f);
    cyl(0,0,.454f+.369f*h,.597f,.747f*h,screen?iris:teal,6,.247f);
    for(int n=0;n<6;++n){
        int next=a.to[n];
        if(!part(next,LOT_WALL)&&zoneAt(next)!=Nest)continue;
        float angle=n*PI/3;
        const V axis=radial(angle,1,0,0);
        const V mid=middle(a.p,map[next].p);
        const float k=masking(mid,.867f,.482f,2.52f,axis)?.662f:2.16f;
        for(int s=-1;s<=1;s+=2){
            auto pt=[&](float x,float y,float z){return radial(angle,x,s*y,z);};
            V A=pt(0,.563f,.219f),B=pt(.869f,.461f,.219f);
            V C=pt(.869f,.176f,k*.839f),D=pt(0,.218f,h*.998f);
            quad(A,B,C,D,s>0?0x386081:0x336a77);
            quad(C,D,pt(0,0,h*1.116f),pt(.869f,0,k*.967f),lichen);
            if(near){
                V arch=pt(.412f,.532f,k*.692f);
                rod(A,arch,.061f,nacre,5);
                rod(arch,C,.045f,orchid,4);
                rod(D,arch,.037f,husk,4);
                rod(C,D,.062f,nacre,5);
            }
        }
    }
    ball(0,0,h*1.02f,.237f,.237f,h*.205f,screen?orchid:mint,5);
    if(near){
        ring(.51f,h*.54f,orchid,12,.06f,true);
        cyl(0,0,h*.82f,.412f,.091f,lichen,6);
    }
}
// The airborne skiff enters from above. Three recurved keels open around
// its vertical axis. Empty nests have a dark throat and no luminous keel.
static void socket(int i,bool low){
    const bool main=map[i].zone==Nest,fork=map[i].zone==Fork,pearl=map[i].zone==Pearl;
    unsigned k=hash(seed+unsigned(i)*37);
    const bool filled=main&&k%3;
    float h=pearl?.738f:low?.881f:fork?4.837f:main?3.891f+1.482f*jitter(k):1.86f;
    const float rest=.07f*fsin(time*1.64f+i)*h;
    const Color locus=fork?corona:pearl?orchid:mint;
    const bool near=room(1);
    if(lights){
        if(fork||(near&&(filled||pearl)))halo(0,0,h*.754f,pearl?.557f:1.393f,locus,fork?157:96);
        return;
    }
    const int n=near?12:6;
    cyl(0,0,.16f,.841f,.331f,abyss,n,.696f);
    cyl(0,0,.341f,.681f,.092f,lichen,n,.712f);
    if(pearl||(low&&!fork)){
        ball(0,0,h*.742f,.514f,.497f,h*.447f,locus,n);
        return;
    }
    if(fork){
        if(low){
            for(int s=-1;s<=1;s+=2)
                rod({s*.527f,0,.264f},{s*.433f,0,1.214f},.103f,mint,6);
            ball(0,0,.861f,.284f,.284f,.536f,corona,8);
            ring(.707f,.702f,orchid,16,.077f,true);
            return;
        }
        // Paired tuning vanes and a suspended amber heart distinguish the
        // district resonator from the smaller blue landing sockets.
        for(int s=-1;s<=1;s+=2){
            for(int d=-1;d<=1;d+=2){
                V a={0,d*.471f,.33f},b={s*.762f,d*.243f,1.76f};
                V c={s*.683f,d*.138f,3.892f},e={s*.324f,0,h};
                V f={s*.408f,d*.168f,1.986f},g={s*.493f,d*.106f,3.519f};
                tri(a,b,f,teal);
                quad(b,c,g,f,iris);
                tri(c,e,g,husk);
                rod(a,b,.086f,nacre);rod(b,c,.066f,mint);rod(c,e,.043f,corona);
            }
        }
        ball(0,0,2.759f+rest,.43f,.432f,1.184f,corona,9);
        for(int r=0;r<3;++r){
            float d=1.169f+.188f*r,z=1.439f+r*1.178f+.162f*fsin(time+r);
            ring(d,z,r%2?orchid:mint,36,.051f,true);
        }
        return;
    }
    if(filled){
        // Small faceted pressure vessel: dark swallowtail, twin slit
        // windows, nacre skin and a luminous docking spine in its cradle.
        float base=h*.284f;
        cyl(0,0,base+h*.311f,.113f,h*.622f,indigo,n,.398f);
        cyl(0,0,base+h*.716f,.397f,h*.191f,nacre,n,.242f);
        cyl(0,0,base+h*.916f,.244f,h*.21f,abyss,n,.019f);
        for(int j=0;j<3;++j){
            float a=j*2*PI/3;
            V root=radial(a,.292f,0,h*.78f),tip=radial(a,.497f,.093f,h*1.247f);
            tri(root,radial(a,.514f,-.156f,h*.936f),tip,orchid);
            if(!near)continue;
            rod(radial(a,.403f,0,base+h*.62f),radial(a,.239f,0,base+h*.817f),.042f,mint);
        }
    }
    for(int j=0;j<3;++j){
        float a=j*2*PI/3+(k%7)*.352f;
        const V foot=radial(a,.424f,0,.334f),middle=radial(a,.647f,0,h*.621f);
        const V tip=radial(a,main?.587f:.213f,.236f,h);
        for(int s=-1;s<=1;s+=2){
            V b=radial(a,.59f,s*.456f,h*.444f),c=radial(a,.621f,s*.263f+.112f,h*.753f);
            tri(foot,b,middle,s>0?teal:iris);
            quad(b,c,tip,middle,s>0?0x4ab6b0:0x766bb6);
            if(near){
                rod(foot,b,.058f,nacre,5);
                rod(b,c,.043f,husk,5);
                rod(c,tip,.037f,mint,5);
            }
        }
        rod(middle,tip,.049f,main?mint:husk,4);
        if(near)ball(tip.x,tip.y,tip.z,.093f,.093f,.153f,main?orchid:mint,6);
    }
    if(!main)ball(0,0,h*.635f+rest,.297f,.297f,h*.291f,orchid,6);
    else if(near){
        ring(.597f,.402f,lichen,19,.058f);
        ring(.556f,.451f,indigo,19,.366f);
        ring(.921f,h*.344f,orchid,24,.051f,true);
    }
}
static void channel(int i){
    const bool bank=i%columns==35;
    if(bank)origin((35-19)*pitch,map[i].p.y,0,halfPi);
    const float w=bank?1.505f:pitch+.005f;
    pavement(0,0,-.002f,w,1.436f,sea);
    for(int s=-1;s<=1;s+=2){
        if(map[i].zone==Grate){
            pavement(0,s*.724f,.003f,w,.092f,enamel);
            for(int j=0;j<4;++j)pavement((j-1.5f)*w*.25f,s*.36f,.001f,.192f,.72f,steel);
        }else{
            slab(0,s*.586f,.252f,w,.204f,.507f,stone);
            slab(0,s*.586f,.553f,w,.251f,.106f,enamel);
            pavement(.411f*s,.263f*s,.004f,.487f,.058f,0x68b6bd);
        }
    }
}
// Floor finishes and collars are placed before the buildings, below path
// overlays and the common contact shadows. Roads follow the actual forks.
static void paving(int kind){
    if(kind==6){
        for(int j=0;j<count;++j){
            const int i=visible[j],z=map[i].zone;
            const auto& a=map[i];
            if(z==Tide||!a.open())continue;
            origin(a.p.x,a.p.y);
            lum=1.27f;
            for(int k=0;k<6;++k){
                int b=a.to[k];
                if(z==Strand&&zoneAt(b)==Strand&&k<3){
                    V v=offset(map[b].p,a.p);
                    const V d={v.y*.071f,-v.x*.071f,0},e={-d.x,-d.y,0};
                    quad(e,d,sumV(v,d),sumV(v,e),0x6b96b5);
                }
                if(z==Chamber||z==Choir){
                    // The same faceted floor continues under equipment,
                    // while each junction keeps the tactical survey lines.
                    const int start=countV;
                    tri({0,0,-.006f},corner(k,1.002f,-.006f),corner(k+1,1.002f,-.006f),
                        z==Choir?0xdf94ff:0x5fffee);
                    for(int n=start;n<countV;++n)
                        vertices[n].rgba=(vertices[n].rgba&0xffffff)|(242u<<24);
                    if(z==Choir)quad(corner(k,.914f,.001f),corner(k+1,.914f,.001f),
                                    corner(k+1,.881f,.001f),corner(k,.881f,.001f),iris);
                }
            }
            if(a.part==LOT_GATE)ring(.729f,.004f,mint,16,.077f,true);
            if(i==target)for(int k=0;k<4;++k)ring(1.37f+k*1.507f,.001f,orchid,48,.047f,k%2);
        }
        return;
    }
    // A continuous surface under the survey. Keep the entrance level
    // with the surrounding plots and leave room for the drop shuttle.
    origin();
    pavement(0,0,-.011f,67.66f,43.53f,kind==4?0x717e4b:0x967652);
    for(int j=0;j<count;++j){
        const int i=visible[j],z=map[i].zone;
        const auto& a=map[i];
        if(z==Meadow||z==Gravel)continue;
        float x=a.p.x,y=a.p.y;
        origin(x,y);
        if(z==Grate||z==Waterway){channel(i);continue;}
        if(a.part==LOT_DOCK){
            pavement(0,0,-.008f,1.761f,1.517f,slate);
            if(i%columns==3)pavement(.696f,0,-.005f,.101f,1.336f,ochre);
            continue;
        }
        if(z==Drive||z==Haul){
            const bool road=z==Drive;
            pavement(0,0,-.008f,1.769f,1.531f,road?0xb49b6a:0x56545a);
            for(int s=-1;s<=1;s+=2){
                if(zoneAt(i+s*columns)!=z&&zoneAt(i+1)==z&&zoneAt(i-1)==z)
                    pavement(0,s*.64f,-.003f,pitch,.093f,road?stone:ochre);
            }
        }else if(z==Pour||z==Screen||pier(i)||z==Brace||z==Bar)
            pavement(0,0,-.007f,1.748f,1.537f,0x968d83);
        else if(z==FarmPad||z==Basin||z==Solar)pavement(0,0,-.007f,1.747f,1.516f,0x927c5d);
        else if(isRoom(z)||a.part==LOT_HALL||z==Hearth||z==Cabinet||z==Cot||z==Tank||z==Winch||z==Sluice)
            pavement(0,0,-.007f,1.754f,1.536f,z==House||z==Cot?0xc99f71:0x799397);
        if(a.part==LOT_GATE&&!isRoom(z))hazard(0,0,.003f,1.643f,.214f,signal);
    }
}
static void scene(int kind,bool pass){
    cameraData[39]=kind==6?4:5;
    focus=int(readGame(GAME,0,SELECTED));
    target=int(readGame(GAME,0,URBAN_GOAL));
    if(!pass)paving(kind);
    // Keep silhouettes that project above the viewport even when their
    // feet have gone out of view. Long walls are culled by their span.
    for(int i=0;i<samples;++i){
        const auto& a=map[i];
        const int z=a.zone;
        if(a.part==LOT_LANE||a.part==LOT_COURT||a.part==LOT_HALL||a.part==LOT_DOCK)continue;
        if(isRoom(z)){cottage(i);continue;}
        if(a.part==LOT_GATE||z==Waterway)continue;
        if(z==Screen||z==Hoarding){if(!pass&&a.wall())fence(i);continue;}
        const V p=a.p;
        if(!inRange({p.x,p.y,1.56f},z==Crane?11:z==Sprayer||z==Brace||pier(i)?7:4))continue;
        origin(p.x,p.y);
        if(kind==6)lum=1.457f;
        if(z==Sprayer){sprayer(i);continue;}
        if(z==Crane){gantryCrane(i);continue;}
        if(pass&&kind!=6){
            if(z==Sluice||z==Winch)halo(0,0,1.271f,1.172f,z==Sluice?ice:signal,102);
            continue;
        }
        const bool low=a.part==LOT_BENCH||masking(p,.829f,.842f,kind==6?5.76f:3.74f);
        switch(z){
            case Fork:case Pearl:case Reed:case Nest:socket(i,low);break;
            case Shell:case Veil:if(!pass)carapace(i,low);break;
            case Hearth:case Solar:case Basin:case Cot:case Pack:case Cabinet:storage(z,low);break;
            case Orchard:case Crop:orchard(i,z,low);break;
            case Tank:case Irrigator:pump(z,low);break;
            case Sluice:case Winch:controls(z==Sluice,low);break;
            case ShortPier:case TallPier:post(i);break;
            case Rack:case Bar:case Brace:materials(i,z,low);break;
        }
    }
}
}

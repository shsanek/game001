#include "../core/spire28.h"
namespace tower28 {
using namespace spire28;
constexpr Color brim=0x203142,ivory=0xe6d7b8,rust=0xba5737,azure=0x247591,
    beacon=0x6effd8,caution=0xffb03f,lead=0x394857,night=0x162332;
static Color band;
static float floorZ;
static void material(int start,unsigned tag){
    for(int i=start;i<countV;++i)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(tag<<24);
}
// Sector below the lift terminal. Roof gardens and condensers break up
// the gridded habitation blocks. A few radio masts survived the war.
static void skyline(){
    int first=countV;
    origin();
    tile(0,0,-14.88f,176,160,0x243b51);
    for(int i=-8;i<=8;++i){
        float road=i*7.9f+3.95f;
        tile(road,0,-14.8f,1.15f,142,0x41566a);
        tile(0,road,-14.79f,145,1.12f,0x435769);
        tile(road-.36f,0,-14.74f,.042f,142,0x9f8968);
        tile(0,road+.41f,-14.73f,145,.056f,0x62828d);
    }
    for(int x=-8;x<=8;++x)for(int y=-8;y<=8;++y){
        if(x>-3 && x<3 && y>-2 && y<2)continue;
        float px=x*7.9f,py=y*7.9f;
        if(!onscreen(px,py,-9,10))continue;
        unsigned k=hash(seed+unsigned(x*103+y)*53);
        float w=4.26f+jitter(k)*3,d=4.35f+jitter(k+2)*3;
        float h=2+float(k%8);
        if(k%7==2)h=11;
        Color stone=k%3?0x3e5b72:0x5e677c;
        origin(px,py,-14.6f);
        slab(0,0,h*.5f,w,d,h,stone);
        slab(0,0,h-.3f,w+.22f,d+.22f,.28f,0x38505f);
        slab(-.21f,.31f,h+.33f,w*.59f,d*.42f,.66f,0x49667a);
        if(countV-first>44000)continue;
        for(int j=1;j<h;j+=2){
            float lit=rx<0?-.5f*d-.01f:.5f*d+.01f;
            float side=ry<0?-.5f*w-.01f:.5f*w+.01f;
            slab(0,lit,j,w*.94f,.027f,.412f,night);
            slab(side,0,j,.026f,d*.92f,.38f,night);
            Color glow=k%5?0xc99a69:0x7dbcca;
            for(int t=0;t<3;++t){
                if(!((k>>(j+t*4))&1u))continue;
                slab(w*(t-1)*.28f,lit*1.013f,j,w*.19f,.032f,.181f,glow);
                slab(side*1.016f,d*(t-1)*.31f,j,.025f,d*.14f,.181f,glow);
            }
        }
        if(k%4==2){
            cyl(.33f,.51f,h+1.45f,.13f,2.56f,0x476879,5,.06f);
            slab(.33f,.51f,h+2.7f,.184f,.183f,.237f,0xff653e);
            slab(.33f,.51f,h+1.91f,1.36f,.063f,.15f,0x7094a1);
        }else if(k%4==1){
            for(int k=-1;k<=1;++k)slab(.71f*k,.32f,h+.711f,.46f,1.04f,.131f,brim);
        }
    }
    // Cargo traffic follows two marked air lanes well below the pads.
    for(int i=0;i<8;++i){
        float u=time*.05f+i*.239f;
        float x=82*(u-__builtin_floorf(u)-.5f);
        float y=i%2?13.5f:-13.5f;
        float z=-2.9f+.31f*fsin(time+i);
        origin(y>0?x:-x,y,z,y>0?0:PI);
        slab(0,0,0,1.7f,.64f,.35f,i%3?0x9b7955:0x7c9da7);
        slab(.49f,0,.159f,.52f,.61f,.138f,0x174d69);
        for(int s=-1;s<=1;s+=2){
            slab(-.38f,s*.478f,0,.85f,.37f,.36f,0x62829a);
            slab(-.83f,s*.478f,0,.13f,.29f,.22f,ice);
        }
    }
    material(first,239);
}
// The cut is through one full level at a time. Repeat the curtain wall
// beneath its floor so that even a tight shot shows the shaft continuing.
static void foundation(){
    const int first=countV;
    const float w=29.2f,d=16.f;
    origin(0,0,floorZ);
    slab(0,0,-9.6f,w,d,19.1f,0x1d3448);
    for(int side=0;side<2;++side){
        const float span=side?d:w;
        const int n=side?9:17;
        const int sign=(side?ry:rx)>0?1:-1;
        const float half=(side?w:d)*.5f;
        origin(side?half*sign:0,side?0:half*sign,floorZ,(side?-halfPi:0)+(sign<0?PI:0));
        for(int j=0;j<7;++j){
            float z=-2.56f*j;
            slab(0,.044f,z-.273f,span,.41f,.447f,0x526576);
            slab(0,.22f,z-.48f,span,.129f,.092f,0x8c7661);
            for(int i=0;i<n;++i){
                const unsigned k=hash(seed+j*51+i+side*24);
                float x=((i+.5f)/n-.5f)*span;
                slab(x,.035f,z-1.42f,span/n-.176f,.137f,1.4f,k%6?0x32516c:0xb99769);
                if(k%4==2)slab(x,.132f,z-1.83f,span/n-.314f,.091f,.147f,0xc3ac77);
            }
        }
        for(int i=0;i<=n;++i)
            slab((float(i)/n-.5f)*span,.176f,-8.97f,i%4?.135f:.362f,.377f,17.83f,0x657387);
    }
    if(towerFloor!=1){
        // Cantilevered blast shield. The radial trusses return to two
        // lower belt courses rather than hanging under the outer rail.
        origin(towerFloor?w*.5f:-w*.5f,0,floorZ,towerFloor?0:PI);
        slab(4.77f,0,-.415f,9.7f,11.67f,.524f,lead);
        for(int beam=-2;beam<=2;++beam){
            float y=beam*2.7f;
            girder(.05f,-5.24f,9.28f,-.562f,y,.34f,.282f,steel);
            girder(.14f,-4.88f,9.15f,-.44f,y,.134f,.32f,brass);
            for(int j=0;j<4;++j){
                float x=.83f+2.f*j;
                girder(x,-4.68f+1.01f*j,x+1.96f,-.44f,y,.182f,.181f,steel);
                girder(x,-4.68f+1.01f*j,x,-.49f,y,.15f,.15f,steel);
            }
        }
        slab(9.27f,0,-.752f,.195f,11.41f,.319f,brass);
    }
    material(first,239);
}
// Deck plates and the side girders of the exposed pads and service ways.
static void plate(int i){
    const SiteCell& a=map[i];
    const V p=a.p;
    origin(p.x,p.y,p.z);
    const int start=countV;
    Color floor=a.zone==Ward?0x90a7a4:a.zone==Control?0xb39c71:a.zone==Lobby?0xad9479:
        a.zone==Relay?0x597789:a.zone==Stair?0x6c7780:0x687889;
    if(a.part==LOT_DOCK||a.zone==Terrace||a.zone==Turbine||a.zone==Tender)floor=0x445667;
    for(int k=0;k<6;++k)
        tri({0,0,-.013f},corner(k,1.004f,-.013f),corner(k+1,1.004f,-.013f),floor);
    material(start,242);
    if(a.zone==Beacon){
        origin(p.x,p.y,p.z,towerFloor?0:PI);
        for(int s=-1;s<=1;s+=2)glass(.36f,s*.41f,.036f,.1f,.33f,.032f,beacon);
        arrow(-.07f,0,.038f,.61f,beacon);
    }
    if(a.part!=LOT_DOCK&&a.zone!=Terrace)return;
    for(int k=0;k<6;++k){
        if(seen(a.to[k]))continue;
        V a=corner(k,1,0),b=corner(k+1,1,0);
        origin(p.x+(a.x+b.x)*.5f,p.y+(a.y+b.y)*.5f,p.z);
        rc=b.x-a.x;rs=b.y-a.y;
        slab(0,0,-.238f,1.07f,.231f,.46f,lead);
        glass(0,0,.016f,.817f,.077f,.052f,i%3?caution:ice);
        if(map[i].zone==Beacon)continue;
        slab(0,0,.321f,.069f,.071f,.623f,steel);
        slab(0,0,.652f,1.032f,.071f,.071f,brass);
    }
}
static bool horizontalWall(int i){
    const int y=i/columns%rows;
    return y==1||y==11||(map[i].zone==Ward&&i%columns>=18);
}
static void wall(int i){
    const SiteCell& a=map[i];
    const bool horizontal=horizontalWall(i);
    const int step=horizontal?1:columns;
    auto joint=[&](int j){
        return part(j,LOT_WALL)&&map[j].zone==a.zone&&horizontalWall(j)==horizontal;
    };
    if(joint(i-step))return;
    int j=i;
    while(joint(j+step))j+=step;
    const int bays=(j-i)/step+1;
    const auto run=streetWall(i,j,horizontal,.291f,horizontalWall);
    const float width=run.span,span=width/bays;
    const V p=run.p;
    if(!onscreen(p.x,p.y,p.z,width*.5f+3))return;
    origin(p.x,p.y,p.z,horizontal?0:halfPi);
    const int face=rx*rc-ry*rs>0?1:-1;
    bool low=cut(p,{rc,rs,0},width*.5f,.39f,p.z+2.48f);
    if(a.zone==Window&&((horizontal?p.y:-p.x)*face>0))low=true;
    const float h=low?.547f:2.41f;
    const Color c=a.zone==Ward?rust:a.zone==Window?band:steel;
    run.course(h*.5f,.582f,h,brim);
    run.course(.16f,.74f,.321f,c);
    run.course(h-.118f,.706f,.193f,ivory);
    run.course(h-.022f,.371f,.086f,c);
    if(low)return;
    for(int b=0;b<bays;++b){
        const float u=span*(b+.5f)-width*.5f;
        const unsigned k=hash(seed+i+b);
        slab(u,.325f*face,1.32f,span-.13f,.086f,1.598f,
            a.zone==Window?(k%9?0x306784:0x907867):0xa9a498);
        slab(u-.49f*span,0,1.267f,.132f,.804f,2.312f,steel);
        slab(u,.397f*face,.918f,span,.071f,.124f,c);
        if(k%4==1&&a.zone==Window){
            girder(u-.68f,.53f,u+.68f,2.16f,.405f*face,.157f,.06f,brass);
        }else if(room(1))glass(u,.39f*face,2.074f,span-.361f,.074f,.046f,k%4?ice:caution);
    }
}
// The upper view looks into the stairwell. Its matching lower view
// shows the rising treads. Both reserve the occupied riser hex.
static void stair(int i){
    V p=map[i].p;
    const int other=int(coord(i,STAIR_TO));
    bool up=coord(other,Y)>p.z;
    float sign=up?1:-1;
    origin(p.x,p.y,p.z,up?0:PI);
    if(lights){
        halo(.563f,0,.138f,.958f,caution,117);
        return;
    }
    const Color mark=up?caution:ice;
    const int start=countV;
    stripe(.959f,.909f,.051f,mark);
    for(int j=0;j<2;++j)for(int s=-1;s<=1;s+=2){
        float x=.177f-j*.271f;
        quad({x,0,.067f},{x-.241f,s*.318f,.067f},
             {x-.383f,s*.318f,.067f},{x-.142f,0,.067f},mark);
    }
    material(start,239);
    tile(pitch,0,.012f,1.638f,1.28f,night);
    for(int j=0;j<9;++j){
        float z=up?.193f*(j+1):.035f;
        if(!up)lum=1-j*.081f;
        slab(.794f+j*.179f,0,z-.096f,.185f,1.09f,.195f,lead);
        glass(.723f+j*.179f,0,z+.022f,.037f,1.067f,.041f,j%3?ivory:mark);
    }
    lum=1;
    for(int side=-1;side<=1;side+=2){
        float y=side*.569f;
        float h=up?2.16f:.24f;
        slab(.721f,y,.276f,.107f,.119f,.551f,steel);
        girder(.723f,.532f,2.36f,h,y+.053f,.103f,.103f,mark);
        slab(2.36f,y,h*.5f,.117f,.124f,h,steel);
        slab(.49f,y,.084f,.391f,.088f,.148f,mark);
    }
    // A legible destination numeral on the approach side of the
    // stair. The landing itself remains clear for the route cost.
    origin(p.x+sign*pitch,p.y,p.z+(up?1.79f:.11f));
    rc=rx;rs=-ry;
    int first=countV;
    tile(0,0,.031f,1.14f,.854f,night);
    numeral(-.254f,0,.051f,.458f,4,ivory);
    numeral(.254f,0,.051f,.458f,1+int(coord(other,STOREY)),mark);
    material(first,239);
}
static void fittings(int i){
    const auto& a=map[i];
    const V p=a.p;
    if(coord(i,STAIR_TO)>=0){stair(i);return;}
    if(a.zone==Tender && i%columns==25){
        origin(p.x,p.y,p.z);
        centre28::apron::shuttle(true,cut(p,{1,0,0},2.64f,1.79f,p.z+2.37f,false),0);
    }
    if(lights||a.wall())return;
    origin(p.x,p.y,p.z);
    const bool low=cut(p,{1,0,0},.882f,.718f,p.z+2.34f);
    switch(a.zone){
        case Door:{
            if(i%columns==6||i%columns==22)origin((i%columns-14)*pitch,p.y,p.z,halfPi);
            pavement(0,0,.011f,1.51f,.69f,night);
            for(int s=-1;s<=1;s+=2){
                slab(s*.651f,0,.32f,.131f,.751f,.648f,ivory);
                glass(s*.651f,0,.661f,.128f,.62f,.063f,ice);
            }
            break;
        }
        case Lift:{
            const float h=low?.783f:2.452f;
            origin((i%columns-14)*pitch,p.y,p.z);
            slab(0,0,h*.5f,pitch,1.5f,h,lead);
            slab(0,0,h-.078f,pitch-.135f,1.34f,.192f,brim);
            for(int s=-1;s<=1;s+=2){
                slab(.617f*s,0,h*.49f,.096f,1.537f,h,steel);
                girder(-.55f,.13f,.55f,h-.28f,s*.816f,.14f,.102f,rust);
            }
            for(int s=-1;s<=1;s+=2){
                slab(.381f*s,0,h+.033f,.715f,1.164f,.044f,steel);
                slab(.381f*s,0,h+.061f,.604f,.987f,.042f,lead);
                for(int j=0;j<3;++j)slab(.381f*s,.25f*(j-1),h+.085f,.453f,.087f,.024f,brim);
            }
            glass(0,-.535f,h+.116f,.719f,.076f,.052f,0xf76244);
            break;
        }
        case Stool:
            slab(0,0,.234f,1.44f,.56f,.435f,lead);
            slab(0,0,.473f,1.613f,.687f,.161f,rust);
            slab(0,-.282f,.68f,1.616f,.147f,.469f,ivory);
            break;
        case Desk:
            slab(0,0,.36f,1.54f,.79f,.723f,band);
            slab(0,0,.784f,1.681f,.94f,.135f,ivory);
            slab(.12f,-.084f,1.028f,.76f,.147f,.394f,brim);
            glass(.12f,-.084f,1.06f,.681f,.162f,.223f,azure);
            break;
        case Cot:
            slab(0,0,.241f,1.624f,.819f,.462f,lead);
            slab(0,0,.517f,1.625f,.821f,.138f,ivory);
            slab(0,0,.628f,1.468f,.711f,.167f,azure);
            slab(.523f,0,.749f,.384f,.631f,.126f,ivory);
            for(int s=-1;s<=1;s+=2)slab(-.22f,s*.376f,.827f,.182f,.138f,.459f,rust);
            glass(-.22f,0,1.055f,.176f,.821f,.093f,ice);
            break;
        case Case:
            centre28::apron::cassette(0,0,1,brass);
            if(a.part==LOT_CRATE)centre28::apron::cassette(0,.77f,1,rust);
            break;
        case Display:case Server:{
            float h=low?.987f:2.2f;
            slab(0,0,h*.5f,1.42f,.921f,h,brim);
            slab(0,0,h*.62f,1.28f,.978f,h*.58f,azure);
            slab(0,0,h-.065f,1.562f,1.12f,.136f,ivory);
            if(a.zone==Display)for(int j=0;j<5;++j)
                glass(.24f*(j-2),0,h*.59f,.087f,1.f,h*(.12f+.07f*j),j%2?ice:beacon);
            else for(int j=0;j<4;++j)
                glass(0,0,h*(.34f+.135f*j),.852f,1.f,.039f,j%2?edge:caution);
            if(a.zone==Server){
                slab(0,0,h+.014f,1.283f,.881f,.064f,brim);
                for(int j=0;j<4;++j)slab(0,j*.199f-.295f,h+.061f,1.09f,.112f,.039f,steel);
                glass(-.528f,-.31f,h+.086f,.156f,.093f,.035f,(i%3)?ice:caution);
            }
            break;
        }
        case Coil:{
            float h=low?.94f:1.88f;
            cyl(0,0,h*.5f,.567f,h,brim,10);
            for(int k=0;k<=4;++k)cyl(0,0,h*(k+.5f)*.2f,.637f,h*.111f,k%2?brass:steel,10);
            cyl(0,0,h+.036f,.46f,.106f,azure);
            ring(.44f,h+.099f,ice,12,.072f);
            break;
        }
    }
}
// Lift bank numbering is painted on the public landing at full scale.
// A broken stripe carries the colour of the floor to its outer gates.
static void wayfinding(){
    origin(-4.14f,0,floorZ,halfPi);
    const int first=countV;
    tile(0,0,.008f,3.8f,1.758f,band);
    numeral(-.597f,0,.025f,1.043f,4,ivory);
    numeral(.597f,0,.025f,1.043f,1+towerFloor,ivory);
    for(int s=-1;s<=1;s+=2)tile(1.678f*s,0,.022f,.075f,1.427f,ivory);
    material(first,242);
    if(!towerFloor){
        origin(-13.38f,0,floorZ);
        for(int s=-1;s<=1;s+=2){
            for(int i=0;i<8;++i){
                float x=-2.847f+i*.894f;
                pavement(x,s*.516f,.011f,.739f,.103f,azure);
                pavement(x,s*.516f,.015f,.431f,.044f,ice);
            }
            for(int j=0;j<6;++j)pavement(j*.119f,-s*4.5f,.014f,.077f,1.112f,brass);
        }
    }
}
static void scene(int,bool pass){
    cameraData[39]=5;
    floorZ=coord(towerFloor*columns*rows,Y);
    band=towerFloor==0?azure:towerFloor==1?rust:0x39726c;
    if(!pass){
        skyline();
        foundation();
        for(int j=0;j<count;++j)plate(visible[j]);
        wayfinding();
        const int base=columns*rows*towerFloor;
        for(int i=base;i<base+columns*rows;++i)if(map[i].wall())wall(i);
        if(!towerFloor){
            origin(coord(6*columns+2,X),0,0);
            centre28::apron::pad(3.92f,ice,1);
        }
    }
    for(int j=0;j<count;++j)fittings(visible[j]);
}
}

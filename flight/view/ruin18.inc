// Static bounce and contact map, four samples per world unit. A room's
// footprint stays in place even when a wall is cut away for the camera.
// These channels never contain units, playable state, or visibility.
namespace ruin {
constexpr Color tar=0x1b1919,iron=0x3c3936,bone=0xb7aa8c,copper=0x9e5930,
    scarlet=0x862d21,coals=0xff7225,azure=0x72d9eb;
constexpr int nx=256,ny=160;
enum Channel{Ash,Warm,Cold,Roof};
alignas(16) static unsigned char bounce[ny][nx][4];
static bool expanded;
static void stain(Channel mask,float x,float y,float a,float b,float reach,float strength=1){
    const float rate=fieldView::precinct?3.f:4.f;
    const int left=int(rate*(x-a-reach)+nx*.5f),right=int(rate*(x+a+reach)+nx*.5f);
    const int top=int(rate*(y-b-reach)+ny*.5f),bottom=int(rate*(y+b+reach)+ny*.5f);
    for(int j=top<0?0:top;j<=bottom&&j<ny;j++){
        float v=max2(0,fabsf((j+.5f-ny*.5f)/rate-y)-b);
        for(int i=left<0?0:left;i<=right&&i<nx;i++){
            float u=max2(0,fabsf((i+.5f-nx*.5f)/rate-x)-a);
            float f=max2(0,1-fsqrt(u*u+v*v)/reach);
            auto &c=bounce[j][i][mask];
            float k=strength*f*(.15f+.85f*f)*255;
            if(k>c)c=(unsigned char)min2(k,255);
        }
    }
}
static void interior(estate::Hall hall,bool small){
    Lot q=hall.lot;
    float x=midX(q),y=midY(q),w=width(q),d=depth(q);
    stain(Roof,x,y,.5f*w-.84f,.5f*d-.78f,1.14f);
    for(int s=-1;s<=1;s+=2){
        float u=x+s*(.5f*w-.866f),v=y+s*(.5f*d-.75f);
        int gate=(s*plan.side>0)==(q.t==2)?hall.street:hall.rear;
        float door=south((s<0?hall.west:hall.east)+.5f);
        for(int k=-1;k<=1;k+=2){
            float dx=x+k*(w*.5f-.59f),dy=y+k*(d*.5f-.77f);
            float lx=gate<0?dx:east(gate+.25f)+k*1.52f;
            float ly=door+k*1.27f;
            if(gate>=0)stain(small?Warm:Cold,lx,v,.02f,.31f,2.93f,.77f);
            stain(small?Warm:Cold,u,ly,.37f,.03f,2.7f,.63f);
            stain(Ash,u,(dy+ly)*.5f,.32f,fabsf(dy-ly)*.5f,1.94f);
            if(gate>=0)stain(Ash,(dx+lx)*.5f,v,fabsf(dx-lx)*.5f,.36f,2.23f);
            stain(Warm,dx,v,0,0,k==s?3.7f:2.72f,.96f);
        }
        float dead=gate<0?x:east(gate+.25f);
        float hearth=gate<0?x:(dead+x+(dead>x?-.5f:.5f)*w)*.5f;
        stain(Warm,hearth,v-s*1.51f,.51f,.09f,3.654f,.99f);
        if(gate<0)stain(Ash,x,v,.5f*w-.56f,.38f,2.2f);
    }
}
static void exposure(){
    static unsigned key;
    static int revision,lastSite;
    int site=town?1:mine?2:3;
    if(lastSite!=site||key!=plan.district||expanded){
        expanded=false;
        ++revision;
        key=plan.district;
        lastSite=site;
        __builtin_memset(bounce,0,sizeof(bounce));
        interior(plan.depot,false);
        interior(plan.office,true);
        for(int i=0;i<plan.count;i++){
            const auto &f=plan.items[i];
            float x=midX(f.lot),y=midY(f.lot);
            float w=width(f.lot)*.5f,d=depth(f.lot)*.5f;
            stain(Ash,x,y,w-.32f,d-.27f,f.tall()?2.28f:1.55f);
            using namespace estate;
            if(f.part==Pallet)continue;
            if(f.part==Barrier)stain(Warm,x,y,w-.64f,0,3.8f,1.18f);
            else if(f.part==Bench)stain(Cold,x,y,w-.61f,0,1.96f,.72f);
            else if(f.part==Hopper||f.part==Tank||f.part==Workshop||f.part==Warehouse)
                stain(f.part==Tank||f.part==Workshop?Cold:Warm,x,y,w-.85f,d-.78f,5.25f,1.17f);
            else stain(f.part==Gantry?Cold:Warm,x-w+.66f,y,0,.54f,3.3f,.93f);
        }
        Lot q=plan.ramp;
        for(int s=-1;s<=1;s+=2)for(int k=-1;k<=1;k+=2)
            stain(Warm,midX(q)+s*(width(q)*.5f-.8f),midY(q)+k*3.43f,0,.69f,2.56f,.67f);
        if(site==3)for(int s=-1;s<=1;s+=2){
            stain(Ash,0,s*16.76f,27,.56f,2.5f);
            stain(Ash,s*26.7f,0,.53f,17,2.2f);
            for(int j=-3;j<=3;j++)stain(j%2?Warm:Cold,j*8.16f,s*16.f,.12f,.25f,4.62f);
        }
    }
    // Three spare floats follow the 29 packed visibility columns. Only
    // WebGL consumes this address in wasm32 linear memory.
    cameraData[37]=float(reinterpret_cast<__UINTPTR_TYPE__>(bounce));
    cameraData[38]=float(revision);
    cameraData[39]=float(site);
}
static bool close;
// A low-sided cable sleeve. Two intersecting ribbons preserve the silhouette
// even when the camera is lined up with the run.
static void wire(V a,V b,float sag,float bend,Color c,float r=.041f,int n=7){
    const int start=countV;
    V p=a;
    V h=unitV({a.y-b.y,b.x-a.x,0},r);
    if(fabsf(h.x)+fabsf(h.y)<.001f)h={r,0,0};
    V up={0,0,r};
    for(int i=1;i<=n;i++){
        float f=float(i)/n,k=4*f*(1-f);
        V q={a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f+k*bend,a.z+(b.z-a.z)*f-k*sag};
        quad(p,q,sumV(q,h),sumV(p,h),c);
        quad(p,q,sumV(q,up),sumV(p,up),c);
        p=q;
    }
    finish(start);
}
static void chain(float x,float y,float top,float length){
    int start=countV;
    const int n=int(length/.166f);
    for(int j=0;j<n;j++){
        float z=top-j*.166f;
        V a{x,y,z},b{x,y,z-.24f};
        for(int s=-1;s<=1;s+=2){
            V t{x+.067f*s,y,z-.109f};
            if(j%2)t={x+.017f*s,y+.062f*s,z-.109f};
            V u=t;
            u.x-=.046f*s;u.y-=.03f*s;
            quad(a,t,b,u,(s>0)^(j%2)?bone:iron);
        }
    }
    finish(start);
}
// The open wheel turns on an axle that stays fixed in its housing.
static void wheel(float x,float y,float z,float r,float angle,Color enamel){
    int start=countV;
    const int n=close?20:12;
    auto tip=[&](float a,float k,float d=0.f){
        return V{x+r*k*fcos(a),y+d*r,z+r*k*fsin(a)};
    };
    float step=2*PI/n;
    for(int i=0;i<n;i++){
        float a=angle+step*i,b=a+step;
        quad(tip(a,1),tip(b,1),tip(b,.78f),tip(a,.78f),enamel);
        quad(tip(a,1),tip(b,1),tip(b,1,-.28f),tip(a,1,-.28f),iron);
        if(close){
            quad(tip(a,.78f),tip(b,.78f),tip(b,.78f,-.21f),tip(a,.78f,-.21f),copper);
            quad(tip(a+.03f,.962f,.017f),tip(b-.03f,.962f,.017f),
                 tip(b-.03f,.883f,.017f),tip(a+.03f,.883f,.017f),bone);
            // A tooth follows the rotation of the wheel. The narrow
            // polished land catches the key above the recessed root.
            float t=step*.31f;
            V p=tip(a-t,.99f),q=tip(a+t,.99f),u=tip(a-t*.66f,1.128f),v=tip(a+t*.66f,1.128f);
            V back={0,-.238f*r,0};
            quad(p,q,v,u,i%3?enamel:steel);
            quad(u,v,sumV(v,back),sumV(u,back),bone);
            quad(v,q,sumV(q,back),sumV(v,back),iron);
            quad(p,u,sumV(u,back),sumV(p,back),copper);
        }
        if(i%(close?4:3)==0){
            V u=tip(a,.19f,-.13f),v=tip(a+.32f,.81f,-.13f);
            girder(u.x,u.z,v.x,v.z,u.y,r*.155f,r*.167f,steel);
        }
    }
    finish(start);
    slab(x,y-.232f*r,z,.456f*r,.611f*r,.456f*r,copper);
    if(close){
        start=countV;
        rod({x,y-.122f*r,z},{x,y+.133f*r,z},.274f*r,steel,10);
        for(int i=0;i<10;i++)
            tri(tip(i*PI*.2f,.274f,.133f),tip((i+1)*PI*.2f,.274f,.133f),{x,y+.133f*r,z},bone);
        finish(start);
        glass(x,y+.148f*r,z,.139f*r,.037f*r,.139f*r,coals);
    }
}
static void beam(float x,float y,float z,float dx,float dy,float width,Color light,int strength){
    const Color c=rgba(light,1)&0xffffff;
    auto band=[&](float f,int power,float g,int end){
        auto point=[&](float t,float k){
            return V{x+t*dx+k*(width+.41f*t),y+t*dy,z*(1-t)+.058f*t};
        };
        for(int s=-1;s<=1&&countV<=MAX_VERTS-6;s+=2){
            Color a=c|(unsigned(power)<<24),b=c|(unsigned(end)<<24);
            vertex(point(f,0),a);vertex(point(f,s),c);vertex(point(g,s),c);
            vertex(point(g,s),c);vertex(point(g,0),b);vertex(point(f,0),a);
        }
    };
    band(0,strength,.27f,strength*2/3);
    band(.27f,strength*2/3,1,0);
}
// Tattered lengths of mourning cloth cut from old shift awnings.
static void streamer(float x,float y,float z,float w,float h,unsigned seed){
    int start=countV;
    auto at=[&](int i,float v){
        float t=i*.125f,k=.074f*fsin(i*2.31f);
        return V{x+w*(t-.5f)+v*.11f,y+k+v*.126f,z-h*v};
    };
    for(int j=0;j<8;j++){
        float t=.81f+jitter(seed+j)*.31f;
        quad(at(j,0),at(j+1,0),at(j+1,t),at(j,t-.13f),j%3?scarlet:0x5d1e16);
        auto trim=[&](int i,float f){return sumV(at(i,f),{0,.023f,0});};
        quad(trim(j,.17f),trim(j+1,.17f),trim(j+1,.214f),trim(j,.214f),bone);
        if(j==3||j==4)quad(trim(j,.21f),trim(j+1,.21f),trim(j+1,.652f),trim(j,.65f),brass);
    }
    finish(start);
}
// One end of the hall has an old bellows gallery, with air drawn through
// tall lancet windows behind the receiving gear. The remaining roof ribs
// terminate over the walls, leaving the central corridor open to the eye.
static void gallery(estate::Hall hall,bool chapel){
    Lot q=hall.lot;
    float x=midX(q),y=midY(q),w=width(q),d=depth(q);
    if(!onscreen(x,y,1,.59f*(w+d)))return;
    const float h=chapel?2.19f:2.41f;
    const int far=rx<0?1:-1;
    for(int s=-1;s<=1;s+=2){
        float v=y+s*(.5f*d-.75f);
        int gate=(s*plan.side>0)==(q.t==2)?hall.street:hall.rear;
        float g=gate<0?0:-s*(east(gate+.25f)-x);
        origin(x,v,.32f,s<0?0:PI);
        // Match wall() before testing the extra height of a single bay.
        const bool cut=s!=far||fabsf(rx)<.07f||occupiedBehind(x,v,(w-1.11f)*.5f,.48f,2.77f);
        int span=gate<0?1:2;
        for(int i=0;i<span;i++){
            float a=i==0?-w*.5f+.55f:g+1.7f,b=gate<0||i==1?w*.5f-.55f:g-1.7f;
            float l=b-a,u=(a+b)*.5f;
            if(l<1.53f)continue;
            bool high=!cut&&fabsf(rx)>.14f&&!occupiedBehind(x-s*u,v,l*.5f,.69f,h+2.55f);
            if(!high){
                if(!lights&&close){
                    float z=cut?1.12f:h;
                    if(cut&&s==far)continue;
                    slab(u,.11f,z+.113f,l-.21f,.164f,.122f,copper);
                    for(int j=1;j<=int(l);j++)slab(a+j-.45f,.13f,z+.121f,.083f,.28f,.213f,tar);
                    wire({a+.09f,-.21f,z+.14f},{u,-.28f,z+.29f},.081f,-.27f,tar,.089f);
                }
                continue;
            }
            int n=int(l/2.63f)+1;
            float bay=l/n;
            for(int j=0;j<n;j++){
                float xx=a+bay*(j+.5f);
                bool broken=(j+int(plan.district%5))%4==0;
                float top=h+(broken?1.19f:1.66f);
                Color lamp=chapel?0xffbe64:0xff9a41;
                if(lights){
                    if(!broken){
                        halo(xx,.338f,h+.641f,.82f,lamp,111);
                        beam(xx,.32f,h+.72f,.91f,3.54f,bay*.23f,lamp,51);
                        spill(xx,1.42f,1.886f,2.77f,lamp,48);
                    }
                    continue;
                }
                slab(xx,-.298f,h+.451f,bay,.595f,.91f,seal);
                slab(xx,.024f,h+.521f,bay*.87f,.194f,.957f,black);
                for(int k=-1;k<=1;k+=2){
                    girder(xx,top,xx+k*bay*.49f,h+.883f,.392f,.195f,.73f,iron);
                    if(close)girder(xx,top-.128f,xx+k*bay*.449f,h+.79f,.413f,.054f,.099f,bone);
                }
                if(!broken){
                    for(int k=-1;k<=1;k++){
                        float hh=k?.673f:.99f;
                        glass(xx+bay*.19f*k,.174f,h+.177f+hh*.5f,bay*.125f,.083f,hh,lamp);
                    }
                    slab(xx,.222f,h+.46f,bay,.067f,.059f,iron);
                }else if(close){
                    girder(xx-.36f,h+.87f,xx+.44f,h+.12f,.31f,.113f,.1f,copper);
                    girder(xx-.39f,h+.67f,xx+.52f,h+.087f,.32f,.111f,.12f,steel);
                }
                if(j==0||j==n-1){
                    int side=j==0?-1:1;
                    float m=xx+side*(bay*.5f-.168f);
                    slab(m,.45f,top*.489f,.373f,1.11f,top,iron);
                    slab(m,1.029f,top*.481f,.16f,.098f,top*.939f,copper);
                    slab(m,.38f,top-.437f,.617f,1.31f,.224f,bone);
                    girder(m,h-.39f,m-side*.68f,top-.39f,.99f,.29f,.19f,iron);
                    if(close){
                        slab(m,.45f,top+.141f,.123f,.44f,.56f,steel);
                        slab(m,1.11f,.523f,.691f,.28f,1.054f,seal);
                        glass(m,1.254f,.942f,.309f,.046f,.16f,lamp);
                    }
                }
            }
            if(lights){
                if(l>3.74f){
                    halo(u,1.628f,h-.53f,1.96f,coals,97);
                    spill(u,1.83f,1.96f,2.179f,coals,68);
                }
                continue;
            }
            slab(u,.367f,h+.114f,l,.679f,.17f,copper);
            if(close){
                wire({a+.22f,.957f,h+1.17f},{b-.22f,.914f,h+.76f},1.42f,.156f,tar,.083f,11);
                wire({a+.22f,.961f,h+1.08f},{b-.22f,.956f,h+.76f},1.14f,.198f,steel,.046f,10);
                chain(b-.664f,1.036f,h+1.09f,2.47f);
                streamer(b-.81f,.72f,h+.16f,.73f,1.81f,plan.district);
            }
            if(l>3.74f){
                for(int s=-1;s<=1;s+=2){
                    slab(u+s*.884f,1.254f,.713f,.296f,.53f,1.424f,iron);
                    slab(u+s*.884f,1.254f,.289f,.41f,.68f,.57f,steel);
                    glass(u+s*.821f,1.542f,.84f,.131f,.071f,.488f,coals);
                }
                slab(u,.81f,h-.738f,2.33f,.361f,1.88f,iron);
                slab(u,1.025f,h-.698f,1.871f,.101f,1.56f,tar);
                for(int k=-2;k<=2;k++)
                    glass(u+k*.311f,1.098f,h-.714f,.118f,.082f,k%2?.881f:1.266f,coals);
                wheel(u,1.532f,h-.53f,1.13f,chapel?.17f:time*.183f,bone);
            }
        }
    }
}
// Steam is depth tested against its own pipes as well as figures.
static void vapor(float x,float y,float z,float seed,Color tone,float drift){
    for(int i=0;i<6;i++){
        float f=time*.31f+.163f*i+seed;
        f-=__builtin_floorf(f);
        halo(x+f*f*drift+.221f*fsin(f*9+seed),y+.116f*fsin(6*f),z+2.17f*f,
             .32f+f*1.14f,tone,int(57*(1-f)*(1-f)));
    }
}
static void wreck(float x,float y,float z,float angle,unsigned seed){
    int start=countV;
    box(x,y,z+.031f,1.016f,.446f,.054f,seal,angle);
    auto point=[&](float u,float v,float h){
        return V{x+u*fcos(angle)-v*fsin(angle),y+u*fsin(angle)+v*fcos(angle),z+h};
    };
    quad(point(-.48f,-.21f,.072f),point(.09f,-.21f,.072f),
         point(.16f,.18f,.186f),point(-.48f,.21f,.173f),steel);
    for(int k=0;k<3;k++){
        float v=.08f-k*.099f;
        V a=point(-.28f,v,.15f-.02f*k),b=point(.39f,v,.081f);
        quad(a,b,sumV(b,{.04f,.04f,0}),sumV(a,{0,.05f,0}),k?tar:brass);
    }
    for(unsigned i=0;i<13;i++){
        float u=jitter(i+seed),v=jitter(i+seed+27);
        float k=.066f+.09f*jitter(i+seed+21);
        V p=point(1.86f*u,1.22f*v,.025f);
        V b=sumV(p,{k,k*.75f,k*.43f}),c=sumV(p,{-.46f*k,k*2,0});
        tri(p,b,c,i%2?edge:copper);
        tri(b,c,sumV(c,{k,.021f,0}),iron);
    }
    finish(start);
}
// One service post per barricade, with a cast hinge, scorched enamel
// and slack power feeds running back into the drain. The lower half is
// the original cover. The broken cap retracts for a crossing silhouette.
static void stop(float w,bool main,bool cut){
    float x=(.5f*w-.292f)*(main?1:-1);
    float h=cut?.93f:main?3.06f:2.73f;
    if(lights){
        halo(x,.182f,h-.27f,.771f,coals,145);
        beam(x,.081f,h-.176f,-1.27f,1.53f,.31f,coals,71);
        if(main&&close) vapor(x-.47f,.226f,h-.49f,.31f,0xbc8e64,-.91f);
        return;
    }
    slab(x,0,h*.5f,.39f,.744f,h,tar);
    slab(x,.364f,h*.59f,.27f,.184f,h*.76f,copper);
    slab(x,0,h+.016f,.627f,.92f,.143f,iron);
    if(cut)return;
    const float k=main?-1:1;
    girder(x,1.033f,x+k*.71f,h+.127f,-.118f,.216f,.212f,steel);
    slab(x+k*.37f,0,h+.11f,1.491f,.397f,.14f,iron);
    slab(x+k*.62f,.071f,h-.063f,.846f,.444f,.163f,bone);
    glass(x+k*.62f,.27f,h-.177f,.677f,.19f,.109f,coals);
    glass(x,.491f,h-.55f,.13f,.069f,.553f,0xffbb60);
    if(!close)return;
    for(int i=0;i<4;i++)slab(x,.524f,h-.823f+i*.183f,.281f,.092f,.041f,tar);
    slab(x,.379f,h+.24f,.13f,.204f,.78f,bone);
    wire({x-.14f,0,h+.117f},{x+k*1.05f,.189f,h+.17f},-.461f,0,tar,.049f);
    chain(x+k*1.01f,.16f,h+.083f,h-.77f);
    if(main&&w>2){
        wheel(x-.552f,.393f,1.13f,.518f,.24f,copper);
        streamer(x-1.024f,.414f,.89f,.549f,.84f,3191);
        wreck(x-2.67f,.42f,.021f,-.65f,plan.district);
        wire({x-.334f,.39f,.111f},{x-3.489f,.432f,.054f},.018f,.491f,tar,.108f,11);
        wire({x-.31f,.411f,.117f},{x-3.41f,.491f,.049f},.014f,.348f,copper,.035f,11);
    }
}
// The remaining lift winds a chain through its upper axle. At the mine,
// slag is still hot in the open sockets. The other end is braced by
// unmatched pilings and a quickly patched flue.
static void hoist(bool hot,bool vent){
    Color lit=hot?coals:azure;
    float base=vent?2.31f:hot?2.418f:2.111f;
    float z=base+1.23f;
    if(lights){
        halo(-.67f,.42f,z,1.57f,lit,86);
        halo(1.49f,.51f,base+.746f,.87f,lit,111);
        if(close)vapor(1.57f,.016f,z+1.34f,.31f,hot?0xfe8a50:0xa1c6df,-1.49f);
        return;
    }
    for(int s=-1;s<=1;s+=2){
        float x=-.499f+1.309f*s;
        slab(x,-.57f,z-.72f,.335f,.483f,2.638f,iron);
        slab(x,-.527f,z+.73f,.524f,.662f,.329f,copper);
        girder(x,base-.366f,-.62f,z+1.31f,-.34f,.25f,.42f,iron);
        girder(x,base-.31f,-.62f,z+1.23f,-.306f,.087f,.053f,bone);
    }
    slab(-.631f,-.416f,z,3.54f,.481f,.371f,seal);
    slab(-.641f,-.159f,z,2.36f,.118f,.518f,iron);
    glass(-.649f,-.074f,z,1.758f,.118f,.261f,lit);
    slab(-.59f,-.452f,z+1.39f,1.135f,.691f,.323f,steel);
    slab(-.59f,-.452f,z+1.602f,.64f,.478f,.231f,iron);
    if(hot)wheel(-.637f,.443f,z,1.262f,time*.241f,bone);
    else {
        // A condenser and two pressure vessels feed the cold workshops.
        // Heat shields are missing from the left-hand cylinder.
        for(int s=-1;s<=1;s+=2){
            float u=-.611f+s*.711f;
            int start=countV;
            cyl(u,.087f,z,.513f,2.14f,s>0?steel:copper,9);
            cyl(u,.087f,z+1.173f,.513f,.248f,bone,9,.227f);
            cyl(u,.087f,z+1.49f,.174f,.488f,iron,7);
            finish(start);
            for(int j=-1;j<=1;j++)
                slab(u,.223f,z+.74f*j,1.071f,.909f,.132f,seal);
            glass(u,.611f,z+.29f,.182f,.087f,.593f,azure);
            if(close)for(int j=0;j<5;j++)
                slab(u-.219f,.616f,z-.562f+j*.094f,.254f,.072f,.033f,bone);
        }
        slab(-.61f,.171f,z+1.73f,1.857f,.328f,.341f,copper);
        wire({-1.618f,.57f,z+1.211f},{1.443f,.412f,z+1.31f},1.438f,.331f,tar,.117f,12);
    }
    for(int j=0;j<2;j++){
        float x=1.462f+j*.521f;
        float h=j?1.884f:2.84f;
        slab(x,0,base-.47f+h*.5f,.41f,.587f,h+.86f,j?seal:iron);
        slab(x,0,base+h-.145f,.523f,.717f,.136f,bone);
        slab(x,0,base+h-.031f,.419f,.521f,.141f,tar);
        glass(x,.316f,base+.736f,.17f,.064f,.829f,lit);
    }
    if(!close)return;
    for(int i=0;i<4;i++)slab(1.465f,0,base+i*.43f,.503f,.725f,.096f,copper);
    wire({-1.894f,-.71f,z+.77f},{1.51f,.394f,z+1.07f},.53f,.12f,tar,.092f);
    chain(.477f,.264f,z+.44f,2.14f);
    chain(-1.718f,.394f,z+.52f,1.66f);
    for(int i=0;i<7;i++)slab(-2.106f,-.316f,base-.8f+i*.282f,.333f,.137f,.072f,steel);
    for(int i=0;i<2;i++)slab(-2.316f+i*.39f,-.332f,base+.074f,.064f,.136f,2.21f,iron);
    if(vent)streamer(1.595f,.347f,base+1.789f,.91f,1.266f,151);
}
// Paper manifests, a tipped stool and a chipped ration cup. All fit on or
// beside an existing desk and remain below its cover height.
static void desk(float width){
    if(lights){
        halo(-.861f,0,.751f,.811f,azure,72);
        return;
    }
    int start=countV;
    box(.612f,-.714f,.168f,.389f,.109f,.394f,copper,-.48f);
    for(int s=-1;s<=1;s+=2)for(int j=0;j<=1;j++){
        float z=j*.204f+.062f;
        rod({.64f+s*.114f,-.689f-s*.059f,z},{.819f+s*.168f,-.421f-s*.087f,z},.023f,black,4);
    }
    for(int j=0;j<9;j++){
        float x=jitter(j+11)*2.34f,y=-.918f+.682f*jitter(j+104);
        if(j<3){x=-.411f+j*.06f;y=-.043f+j*.071f;}
        float z=j<3?.622f+.006f*j:.034f+j*.002f;
        box(x,y,z,.218f,.29f,.007f,j%3?bone:0x9a8b7b,.53f*fsin(float(j)*1.75f));
    }
    cyl(.461f,-.198f,.701f,.104f,.191f,bone,7);
    cyl(.461f,-.198f,.799f,.073f,.009f,tar,7);
    finish(start);
    for(int s=-1;s<=1;s+=2){
        float u=s*width*.289f;
        panel(u,0,.733f,.479f,.318f,0x0d2931);
        for(int i=-2;i<=2;i++){
            float l=.27f+.21f*jitter(55+i+s);
            glass(u-.168f+l*.5f,.054f*i,.741f,l,.022f,.009f,i?0x479aa3:amber);
        }
    }
    wire({-1.27f,0,.61f},{-1.561f,-.28f,.04f},-.063f,-.341f,tar,.046f);
    wire({-1.561f,-.28f,.04f},{-2.19f,.32f,.048f},.0f,-.336f,tar,.047f);
}
// Insulated feeders are hung from the last two working weigh posts.
// Test their projection in short sections so no wire cuts a crew figure.
static void feeder(){
    V a{},b{};
    int found=0;
    for(int i=0;i<plan.count;i++){
        auto item=plan.items[i];
        Lot q=item.lot;
        if(item.part!=estate::Barrier||q.l>=11)continue;
        float w=width(q)-.37f,x=midX(q),y=midY(q),z=coord(plan.cell(q.l,q.t),Y);
        if(occupiedBehind(x,y,w*.5f,.43f,z+3.46f))return;
        if(q.t==6){a={x-w*.5f+.31f,y,z+2.883f};found|=1;}
        else{b={x+w*.5f-.31f,y,z+3.161f};found|=2;}
    }
    if(found!=3||!onscreen((a.x+b.x)*.5f,(a.y+b.y)*.5f,2,8))return;
    auto at=[&](float t){
        return V{a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t-.74f*4*t*(1-t)};
    };
    for(int i=0;i<=12;i++){
        V p=at(i/12.f);
        if(occupiedBehind(p.x,p.y,.54f,.41f,p.z+.46f))return;
    }
    origin();
    V p=at(.43f);
    if(lights){
        halo(p.x,p.y,p.z-.14f,.74f,0xffd49d,131);
        beam(p.x,p.y,p.z-.14f,.17f,1.56f,.29f,0xffc882,65);
        spill(p.x,p.y+.49f,1.21f,1.51f,0xfebb81,76);
        return;
    }
    wire(a,b,.74f,0,tar,.096f,16);
    wire(a,b,.28f,-.16f,copper,.053f,12);
    wire(a,b,1.026f,-.097f,tar,.049f,16);
    slab(p.x,p.y,p.z-.063f,.568f,.27f,.186f,iron);
    glass(p.x,p.y,p.z-.192f,.317f,.289f,.118f,0xffca71);
    if(!close)return;
    for(int i=1;i<8;i++){
        V q=at(i*.125f);
        slab(q.x,q.y,q.z,.069f,.171f,.26f,steel);
        if(i==2||i==6)streamer(q.x,q.y,q.z,i==2?.59f:.886f,i==2?.68f:.91f,plan.district+i);
    }
}
// Cloth folded across the damaged end of a package. A lash, a salvage
// label, snapped strapping and a few metal sample canisters remain.
static void bundle(float w,bool rail){
    float x=rail?w*.243f:w*.5f-.665f,h=rail?1.373f:.68f;
    if(lights)return;
    int start=countV;
    auto at=[&](int i,int j){
        float a=j==0?-.591f:j==1?-.224f:j==2?.241f:j==3?.593f:.627f;
        float t=.048f*fsin(1.47f*i)+.039f*fsin(i*2.88f+j*1.41f);
        float b=j==4?-.24f-.18f*fsin(.77f*i):.097f+t+(j==1&&i<6?.175f:0);
        return V{x+(i-4.5f)*.139f,a+(j>2?t*.42f:0),h+b};
    };
    for(int i=0;i<9;i++)for(int j=0;j<4;j++)
        quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),i==1||i==7?tar:rail?0x764035:0x857550);
    finish(start);
    if(!close)return;
    wire({x-.49f,.541f,h+.034f},{x-.94f,.792f,.046f},.123f,.136f,tar,.047f);
    if(!rail){
        slab(x-.31f,.488f,h+.184f,.379f,.149f,.051f,bone);
        drum(x+.46f,-.218f,h+.275f,.115f,.259f,steel);
        drum(x+.46f,-.218f,h+.417f,.067f,.059f,iron);
    }
}
// The transverse braces are set into the unplayable outer wall. Behind
// them the old roof and its services disappear into the dust.
static void roof(){
    if(town||mine||fabsf(rx)<.18f)return;
    int face=rx<0?1:-1;
    origin(0,face*16.63f,0,face<0?0:PI);
    for(int i=-3;i<=3;i++){
        float x=i*8.16f;
        if(!onscreen(-x*face,16.63f*face,3,7))continue;
        Color lamp=i%2?0xffab56:0x8edee9;
        if(lights){
            halo(x,.24f,3.54f,2.7f,lamp,77);
            beam(x,.204f,4.21f,1.14f,3.14f,1.35f,lamp,61);
            continue;
        }
        bool ruin=i==-2||i==1;
        float peak=ruin?4.69f:6.11f;
        for(int s=-1;s<=1;s+=2){
            float u=x+3.26f*s;
            girder(u,3.5f,x,peak,-.28f,.47f,1.85f,steel);
            girder(u,3.32f,x,peak-.43f,-.13f,.186f,.43f,copper);
            slab(u,-.511f,2.661f,.841f,1.19f,5.47f,black);
            slab(u,.119f,2.719f,.182f,.246f,5.49f,copper);
            slab(u,-.29f,4.811f,1.097f,1.59f,.51f,steel);
            slab(u,-.387f,5.419f,.461f,.63f,1.27f,iron);
            glass(u,.13f,2.826f,.368f,.225f,.923f,lamp);
            girder(u,1.61f,u-s*1.461f,3.57f,.388f,.217f,.44f,iron);
        }
        if(!ruin){
            slab(x,-.947f,4.271f,3.94f,1.09f,.981f,iron);
            slab(x,-.871f,4.906f,2.313f,1.13f,.453f,steel);
            for(int j=-2;j<=2;j++){
                float h=.8f-fabsf(float(j))*.184f;
                glass(x+j*.374f,-.309f,4.487f+h*.39f,.154f,.171f,h,lamp);
            }
        }
        wire({x-3.23f,.291f,4.83f},{x+3.26f,.246f,4.61f},ruin?2.54f:1.31f,.394f,tar,.143f,11);
        if(close){
            chain(x-3.16f,.54f,4.4f,3.014f);
            wire({x-3.25f,.243f,4.81f},{x+3.25f,.271f,4.67f},1.63f,.44f,copper,.076f,15);
            if(ruin)streamer(x+2.981f,.317f,3.881f,1.36f,2.71f,plan.district+i);
        }
    }
}
static void junction(){
    using namespace estate;
    for(int i=0;i<plan.count;i++){
        auto item=plan.items[i];
        Lot q=item.lot;
        float x=midX(q),y=midY(q),w=width(q)-.37f;
        if(!onscreen(x,y,2,6.f))continue;
        origin(x,y,coord(plan.cell(q.l,q.t),Y));
        if(item.part==Barrier){
            stop(w,q.t!=6,occupiedBehind(x,y,w*.5f,.43f,oz+3.46f));
        }else if(item.part<=Workshop){
            if(!occupiedBehind(x,y,w*.5f,depth(q)*.5f,oz+3.03f)&&
               !occupiedBehind(x,y,w*.5f,depth(q)*.5f,oz+5.53f))
                hoist(item.part==Hopper||item.part==Warehouse,item.part==Warehouse||item.part==Workshop);
        }else if(item.part==Bench&&close)desk(w);
        else if(item.part==Pallet||item.part==Freight||(item.part==Hauler&&!mine))
            bundle(w,item.part!=Pallet);
    }
}
static void scene(){
    if(!lights)exposure();
    close=fieldView::count<288;
    gallery(plan.depot,false);
    gallery(plan.office,true);
    junction();
    feeder();
    roof();
}
} // namespace ruin

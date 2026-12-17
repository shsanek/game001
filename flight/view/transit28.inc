// The visible approach, docking gates and machinery all use the same
// parcels as the board. No obstruction is placed over a walkable cell.
namespace apron {
constexpr Color basalt=0x202c3b,scuffed=0xb37145,porcelain=0xe6e1ca,oxide=0xaa4535;

static void causeway(){
    origin();
    pavement(0,0,-.008f,67.56f,7.46f,0x354151);
    for(int s=-1;s<=1;s+=2){
        pavement(0,s*3.59f,-.004f,67.55f,.253f,basalt);
        pavement(0,s*3.71f,-.001f,67.55f,.064f,edge);
        for(int i=-9;i<=9;++i){
            float x=i*2*pitch;
            if(!onscreen(x,s*3,0,4))continue;
            pavement(x,s*3.04f,-.006f,3.396f,.812f,i%4==0?0x4b585c:steel);
            pavement(x-.32f,s*3.604f,.001f,1.67f,.076f,0x69979e);
            if(room(1))for(int j=0;j<4;++j)
                pavement(x+1.12f+.128f*j,s*3.57f,.002f,.065f,.192f,steel);
        }
    }
    for(int x=0;x<columns;++x){
        const auto& a=map[14*columns+x];
        if(a.zone!=avenue28::Crossing)continue;
        float u=a.p.x+.42f;
        pavement(u,0,-.003f,3.1f,7.42f,0x545e68);
        for(int s=-1;s<=1;s+=2){
            int n=0;
            while(n<12&&map[(14+s*(3+n))*columns+x].zone==Junction)++n;
            if(n){
                float y=s*(3.74f+.75f*n);
                pavement(u,y,-.008f,4.7f,n*1.5f,0x404853);
                for(int j=-1;j<=1;j+=2){
                    pavement(u+j*2.22f,y,-.003f,.154f,n*1.5f,basalt);
                    for(int i=1;i<=n;i+=2)pavement(u+j*2.22f,s*(3.41f+i*1.5f),-.001f,.076f,.61f,edge);
                }
            }
            pavement(u+s*1.32f,0,.002f,.135f,7.4f,basalt);
            for(int j=-2;j<=2;++j)pavement(u+s*1.32f,1.5f*j,.004f,.067f,.38f,ice);
        }
    }
}
// Recessed blast plates and segmented touchdown target. The cyan lane
// ends at the two real gate cells in the dispatch hall.
static void pad(float span,Color c,int number,int direction=0){
    const float d=2.92f,bevel=.78f;
    const V q[]={{span,d-bevel,0},{span-bevel,d,0},{bevel-span,d,0},{-span,d-bevel,0},
                 {-span,bevel-d,0},{bevel-span,-d,0},{span-bevel,-d,0},{span,bevel-d,0}};
    int first=countV;
    for(int j=0;j<8;++j){
        V a=q[j],b=q[(j+1)%8];
        V u={.945f*a.x,.94f*a.y,.002f},v={.945f*b.x,.94f*b.y,.002f};
        quad(a,b,v,u,j%2?edge:c);
        tri({0,0,.002f},u,v,j%2?0x2a3642:0x303f4b);
    }
    ring(2.62f,.005f,black,32,.224f);
    ring(2.598f,.008f,number==1?ice:salt,32,.143f,true);
    finish(first);
    for(int s=-1;s<=1;s+=2){
        pavement(s*(span-.61f),0,.005f,.21f,3.98f,black);
        for(int j=-1;j<=1;++j)
            glass(s*(span-.61f),j*1.46f,.018f,.114f,.731f,.019f,number==1?ice:sun);
        if(room(1))hazard(s*1.91f,2.77f,.012f,1.31f,.174f,brass);
    }
    numeral(span-1.22f,1.67f,.012f,.581f,number,salt);
    if(number==1&&direction){
        pavement(-.5f*pitch,direction*4.74f,.009f,2.22f,4.98f,0x57727a);
        for(int s=-1;s<=1;s+=2){
            float x=-.5f*pitch+s*1.03f;
            pavement(x,direction*4.74f,.016f,.088f,4.98f,0xa0e5e9);
            for(int i=0;i<4;i++)glass(x,direction*(2.76f+1.31f*i),.03f,.197f,.239f,.047f,ice);
        }
    }
}
static void nacelle(float x,float y,float h,float r,Color skin){
    const float top=1.73f*h;
    int first=countV;
    const int sides=room(1)?12:8;
    auto shell=[&](float a,float b,float u,float v,Color c){
        cyl(x,y,(a+b)*top*.5f,u*r,(b-a)*top,c,sides,v*r);
    };
    shell(.077f,.315f,.66f,.84f,basalt);
    shell(.315f,.77f,.84f,1,skin);
    shell(.77f,.895f,1,1,frame);
    shell(.895f,.951f,1,.95f,porcelain);
    shell(.951f,.961f,.83f,.83f,black);
    finish(first);
    if(room(1)){
        // Eight stationary vanes inside the annular lift duct.
        first=countV;
        for(int j=0;j<8;++j){
            float a=j*PI*.25f;
            auto at=[&](float t,float f){return V{x+r*f*fcos(t),y+r*f*fsin(t),.968f*top};};
            quad(at(a,.212f),at(a+.293f,.782f),at(a+.528f,.755f),at(a+.436f,.21f),steel);
        }
        finish(first);
    }
    cyl(x,y,top,.26f*r,.109f*h,brass,8,.17f*r);
    glass(x,y,top+.063f*h,.136f,.136f,.037f,ice);
    // Shock shoe and a diagonal brace back to the pressure vessel.
    slab(x,y,.069f,.85f,.42f,.12f,black);
    pipe({x,y,.11f},{x,.81f*y,.416f*h},.108f,steel);
}
// Independent, tapered section rings make the beak, canopy, cabin
// shoulders and aft seal. Leave space alongside the shell for the four
// lift nacelles and for the inclined passenger ramp on the terminal side.
static void shuttle(bool med,bool low,int direction){
    const float h=low?.382f:med?.84f:1;
    const float w=med?2.54f:4.15f;
    const Color coat=med?0xbf4537:0x1d7b8c;
    if(lights){
        for(int s=-1;s<=1;s+=2)halo(-w+.18f,.31f*s,.893f*h,.53f,ice,102);
        if(!med&&direction)spill(-.5f*pitch,1.83f*direction,.786f,1.151f,ice,92,.063f);
        return;
    }
    pad(med?3.868f:5.49f,coat,med?2:1,direction);
    struct Section{float x,r,b,t;};
    const Section shell[]={{-1,.25f,.66f,1.02f},{-.89f,.603f,.49f,1.31f},{-.81f,.691f,.427f,1.42f},
        {-.571f,.822f,.309f,2.14f},{-.5f,.843f,.297f,2.293f},{.41f,.84f,.297f,2.27f},
        {.53f,.841f,.297f,2.23f},{.743f,.77f,.388f,1.83f},{.91f,.64f,.51f,1.63f}};
    int start=countV;
    V old[8];
    for(int i=0;i<9;++i){
        auto q=shell[i];
        float x=w*q.x,r=q.r,m=h*q.b,n=h*q.t;
        V row[]={{x,-.69f*r,m},{x,.69f*r,m},{x,r,m+.213f*h},{x,r,m+(n-m)*.673f},
                 {x,.612f*r,n},{x,-.612f*r,n},{x,-r,m+(n-m)*.673f},{x,-r,m+.213f*h}};
        for(int j=0;j<8;++j){
            int k=(j+1)%8;
            Color body=j<=1||j==7?basalt:j==2||j==6?coat:porcelain;
            if(i==3&&j>=3&&j<=5)body=j==4?0x276389:0x183951;
            if(i==4||i==6)body=j<=1||j==7?steel:coat;
            if(i==8)body=basalt;
            if(i)quad(old[j],old[k],row[k],row[j],body);
            if(i==0||i==8)tri(row[j],row[k],{x+(i?.1f:-.028f),0,(m+n)*.5f},frame);
        }
        for(int j=0;j<8;++j)old[j]=row[j];
    }
    finish(start);
    for(int s=-1;s<=1;s+=2){
        // A worn reinforcement strip and a replacement panel on one
        // shoulder. One nacelle is a salvage part on passenger ferries.
        if(room(1)){
            pipe({-.507f*w,.51f*s,2.284f*h},{.409f*w,.51f*s,2.26f*h},.047f,steel);
            if(!med){
                slab(-1.568f,.211f*s,2.295f*h,.589f,.404f,.044f,h>0.5f&&s<0?edge:trim);
                slab(-1.562f,.204f*s,2.331f*h,.423f,.046f,.024f,s==1?frame:oxide);
                slab(.61f,.857f*s,.925f*h,.483f,.056f,.092f*h,brass);
                if(s==-direction)for(int j=0;j<4;++j)
                    slab(-1.473f+j*.225f,.854f*s,1.162f*h,.123f,.044f,.462f*h,frame);
            }
        }
        // Canted glass frame and short nose lights.
        pipe({-.817f*w,s*.24f,1.42f*h},{-.572f*w,s*.318f,2.155f*h},.037f,frame);
        glass(-.974f*w,.251f*s,.936f*h,.208f,.15f,.056f,ice);
        for(int side=-1;side<=1;side+=2){
            float x=side*pitch*(med?.5f:1.5f),y=s*1.5f,r=med?.635f:.72f;
            int first=countV;
            quad({x-.67f,.49f*s,1.39f*h},{x+.78f,.51f*s,1.39f*h},
                 {x+.45f,y,1.15f*h},{x-.47f,y,1.15f*h},coat);
            finish(first);
            pipe({x-.567f,.582f*s,1.22f*h},{x,y,.946f*h},.113f,frame);
            nacelle(x,y,h,r,side<0||med?coat:brass);
        }
        if(!med){
            // Portholes, a folded fin and an exposed heat exchanger.
            for(int j=0;j<3;++j){
                float x=.267f+.462f*j;
                slab(x,.845f*s,1.27f*h,.403f,.04f,.433f*h,frame);
                glass(x,.88f*s,1.27f*h,.284f,.057f,.245f*h,0x5691a5);
            }
            slab(.758f,.846f*s,.768f*h,1.59f,.059f,.091f*h,porcelain);
            ship::web({.542f*w,.51f*s+.058f,1.67f*h},{.872f*w,.51f*s+.058f,2.723f*h},
                      {.941f*w,.51f*s+.058f,2.723f*h},{.878f*w,.51f*s+.058f,1.41f*h},.116f,coat);
            glass(.901f*w,.51f*s,2.732f*h,.302f,.12f,.064f,sun);
            if(s==1&&room(1))for(int i=0;i<4;++i)
                girder((.555f+i*.054f)*w,(2.21f-.102f*i)*h,(.581f+i*.054f)*w,(2.18f-.102f*i)*h,
                       .34f,.074f,.68f,i==2?scuffed:frame);
        }
    }
    if(med){
        slab(.064f,0,2.29f*h,1.525f,.967f,.092f*h,coat);
        slab(.061f,0,2.35f*h,1.153f,.24f,.057f*h,porcelain);
        slab(.061f,0,2.358f*h,.269f,.851f,.061f*h,porcelain);
    }else if(direction){
        const float u=-.5f*pitch,s=direction;
        slab(u,.843f*s,1.123f*h,1.103f,.111f,1.51f*h,basalt);
        glass(u,.926f*s,1.8f*h,.941f,.057f,.081f,ice);
        for(int j=0;j<7;++j)
            slab(u,(.95f+.196f*j)*s,(.478f-.064f*j)*h,1.116f,.206f,.155f*h,steel);
        for(int j=-1;j<=1;j+=2){
            float x=u+j*.527f;
            pipe({x,.87f*s,.548f*h},{x,2.23f*s,.092f*h},.049f,brass);
            glass(x,.919f*s,1.15f*h,.048f,.047f,1.28f*h,sun);
        }
        slab(.42f,0,2.287f*h,.941f,.782f,.068f,frame);
        for(int j=-1;j<=1;++j)slab(.42f+.244f*j,0,2.341f*h,.123f,.607f,.083f,j==1?scuffed:edge);
    }
}
// These cassettes share a footprint, corner locks and the pickup bar
// on top. The bridge can grip any cassette on a loading platform.
static void cassette(float x,float z,float h,Color c){
    slab(x,0,z+.373f*h,1.21f,.943f,.746f*h,c);
    for(int s=-1;s<=1;s+=2){
        slab(x+.491f*s,0,z+.399f*h,.106f,1.038f,.798f*h,seal);
        slab(x+.491f*s,0,z+.804f*h,.139f,1.074f,.069f*h,brass);
        if(room(1))slab(x-.21f,.48f*s,z+.476f*h,.228f,.044f,.137f*h,porcelain);
    }
    slab(x,0,z+.796f*h,.608f,.681f,.111f*h,steel);
    if(room(1))for(int j=-1;j<2;++j)slab(x+.161f*j,0,z+.84f*h,.081f,.62f,.074f*h,frame);
}
static void scissor(float x,float height){
    slab(x,0,.082f,1.61f,1.33f,.164f,basalt);
    for(int s=-1;s<=1;s+=2){
        girder(x-.572f,.118f,x+.572f,height-.09f,s*.472f+.068f,.134f,.136f,brass);
        girder(x+.572f,.118f,x-.572f,height-.09f,s*.472f+.068f,.134f,.136f,brass);
        pipe({x,s*.394f,height*.5f},{x,s*.588f,height*.5f},.116f,steel);
    }
    slab(x,0,height-.081f,1.56f,1.26f,.162f,steel);
    for(int s=-1;s<=1;s+=2)glass(x+.51f*s,0,height-.072f,.14f,1.273f,.086f,sun);
}
// Secured to each warehouse's rear pair of load cells, next to the
// actual discharge drum. Keep the rear access lane and gate clear.
static void lift(V p){
    origin(p.x,p.y);
    bool low=cut(p,{1,0,0},.79f,.69f,2.46f,false);
    float h=low?.446f:.897f+.431f*fsin(1.13f*time+p.x);
    if(lights){
        if(room(1))halo(0,.63f,h,.49f,sun,69);
        return;
    }
    scissor(0,h);
    cassette(0,h,low?.56f:1,oxide);
}
// The same short-haul lighter is opened up for overhaul in the hangar.
// The working dock unloads one cassette at a time through the market's
// freight shaft. The hoist, its clamp and the load move together until
// the receiving platform takes the weight. No cable spans the approach.
static void freight(bool service,bool low,int direction){
    const float h=low?.345f:1;
    const float shaft=2*pitch;
    const float cycle=time-12*__builtin_floorf(time/12);
    const float raise=ramp(1,2.5f,cycle)-ramp(5.5f,7,cycle);
    const float transfer=ramp(2.6f,5.4f,cycle);
    const float returnTrip=ramp(8.5f,11.3f,cycle);
    const float winch=.913f+(shaft-.913f)*(transfer-returnTrip);
    const float grip=h*(1.72f+1.01f*(raise+ramp(7.1f,8.35f,cycle)-ramp(11.4f,12,cycle)));
    if(lights){
        if(!service)halo(winch,0,3.257f*h,.476f,sun,118);
        if(room(1))halo(-2.379f,0,.951f*h,.501f,ice,81);
        return;
    }
    if(!service){
        pad(4.642f,brass,3);
        // The marked path goes as far as the covered market arcade.
        if(direction)for(int s=-1;s<=1;s+=2)
            pavement(shaft+.66f*s,-direction*3.294f,.009f,.102f,5.01f,brass);
    }else{
        pavement(0,0,.001f,5.06f,1.372f,basalt);
        hazard(0,.62f,.004f,4.684f,.124f);
    }
    slab(0,0,.516f*h,4.72f,1.291f,.718f*h,seal);
    for(int s=-1;s<=1;s+=2){
        float x=s*1.902f;
        slab(x,0,.106f*h,.812f,1.414f,.212f*h,black);
        slab(x,0,.351f*h,.551f,1.331f,.311f*h,steel);
        slab(0,.607f*s,.663f*h,4.84f,.238f,.449f*h,scuffed);
        if(room(1))for(int j=-3;j<=3;++j)
            slab(.61f*j,.724f*s,.661f*h,.122f,.049f,.334f*h,j%3?frame:porcelain);
        // Ducts of the autonomous tug, no wheels or driving cabin.
        float y=.387f*s;
        drum(-1.962f,y,.923f*h,.337f,.522f*h,brass,.352f);
        drum(-1.962f,y,1.221f*h,.341f,.093f*h,basalt,.264f);
        drum(-1.962f,y,1.283f*h,.138f,.061f*h,edge);
        if(room(1))for(int j=-1;j<2;++j)slab(-1.962f+j*.124f,y,1.314f*h,.032f,.368f,.064f*h,steel);
        glass(-2.386f,y,.726f*h,.06f,.281f,.093f*h,ice);
    }
    slab(-1.406f,0,1.04f*h,.228f,1.408f,.46f*h,brass);
    cassette(-.641f,.875f*h,h,0x537a74);
    if(service){
        // Raised inspection lid with the heat cells still in the cradle.
        for(int j=0;j<3;++j){
            float x=.41f+j*.52f;
            drum(x,0,1.17f*h,.237f,.68f*h,j==2?oxide:steel);
            drum(x,0,1.531f*h,.222f,.073f*h,brass);
        }
        for(int s=-1;s<=1;s+=2){
            float x=.913f+s*.772f;
            pipe({x,-.511f,.833f*h},{x,-.353f,1.901f*h},.068f,brass);
            pipe({x,.492f,.833f*h},{x,-.189f,1.901f*h},.062f,steel);
        }
        slab(.913f,-.322f,1.935f*h,1.86f,.541f,.141f*h,oxide);
        glass(.913f,-.122f,1.886f*h,1.49f,.107f,.062f*h,ice);
        return;
    }
    // A real bearing at each end of the runway keeps the gantry
    // over the four blocked cells for its entire operating cycle.
    slab(shaft,0,.397f*h,1.571f,1.36f,.794f*h,seal);
    slab(shaft,0,.826f*h,1.462f,1.29f,.098f*h,black);
    for(int s=-1;s<=1;s+=2){
        float y=s*.659f;
        for(int j=0;j<2;++j){
            float x=j?shaft+.616f:-.218f;
            slab(x,y,1.988f*h,.157f,.158f,2.22f*h,brass);
            slab(x,y,1.123f*h,.221f,.207f,.544f*h,steel);
        }
        girder(-.218f,2.421f*h,.454f,3.114f*h,y+.061f,.13f,.122f,steel);
        girder(shaft+.616f,2.421f*h,shaft-.061f,3.114f*h,y+.061f,.13f,.122f,steel);
        slab(1.906f,y,3.137f*h,4.611f,.212f,.264f*h,brass);
        slab(1.906f,y,3.315f*h,4.608f,.187f,.125f*h,frame);
        slab(winch,.521f*s,3.067f*h,.434f,.36f,.256f*h,basalt);
        pipe({winch,.37f*s,3.12f*h},{winch,.37f*s,grip},.051f,steel);
    }
    slab(winch,0,3.189f*h,.657f,1.212f,.358f*h,steel);
    glass(winch,0,3.414f*h,.271f,.364f,.127f*h,sun);
    slab(winch,0,grip+.071f*h,.74f,.891f,.142f*h,brass);
    // The empty clamp returns over the recessed feed slot while a
    // second cassette rises through it from the cargo hold.
    if(cycle<9) cassette(.913f+(shaft-.913f)*transfer,
                         h*(.875f+1.01f*raise-1.752f*ramp(7.2f,9,cycle)),h,oxide);
    if(cycle>9) cassette(.913f,h*(1.752f*ramp(9,11.2f,cycle)-.877f),h,oxide);
}

static void scene(){
    if(!lights)causeway();
    int direction=0;
    for(int id=0;id<samples;++id)if(map[id].zone==Ramp){direction=map[id].p.y>0?1:-1;break;}
    for(int id=0;id<samples;++id){
        const auto& a=map[id];
        int z=a.zone;
        if(z!=Shuttle&&z!=AirAmbulance&&z!=Overhaul&&z!=Lighter)continue;
        if(id%columns&&map[id-1].zone==z)continue;
        const V p=map[id+(z==Shuttle?2:1)].p;
        if(!onscreen(p.x,p.y,1,7))continue;
        origin(p.x,p.y);
        if(z==Shuttle||z==AirAmbulance){
            bool low=cut(p,{1,0,0},z==AirAmbulance?2.54f:4.15f,.836f,2.66f,false);
            // The fan nearest the camera may hide a figure even when
            // the fuselage does not. Test the actual pair on each side.
            const float dx=pitch*(z==Shuttle?1.5f:.5f);
            for(int j=-1;j<=1&&!low;j+=2)for(int s=-1;s<=1&&!low;s+=2)
                low=cut({p.x+j*dx,p.y+s*1.5f,0},{1,0,0},.69f,.69f,1.77f,false);
            shuttle(z==AirAmbulance,low,direction);
        }else{
            bool garage=z==Overhaul;
            V centre={p.x+(garage?0:.855f),p.y,p.z};
            freight(garage,cut(centre,{1,0,0},garage?2.54f:3.46f,.759f,garage?2.15f:3.61f,false),direction);
        }
    }
}
}

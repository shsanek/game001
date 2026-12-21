// The star field and local scene share the same projection, camera and
// vertex stream. Celestial quads carry UV, orbit index, material in RGBA8.
// Depth 65/128 is behind ships and architecture, ahead of the dust.
namespace stellar {
static float world(int key){return float(readGame(GAME,0,key));}
static float system(int id,int key){return float(readGame(SYSTEM,id,key));}
static void body(float x,float z,float extent,unsigned tag,unsigned id){
    if(!visible(x,z,extent) || countV>MAX_VERTS-6)return;
    float u=((x-cx)*rx-(z-cy)*ry)*sx,v=originY-((x-cx)*ry+(z-cy)*rx)*sy*dip;
    auto emit=[&](int a,int b){
        Color uv=(a>0?255u:0)|(b>0?65280u:0)|(id<<16)|(tag<<24);
        vertices[countV++]={u+a*sx*extent,v+b*sy*extent,.5078125f,uv};
    };
    emit(-1,-1);emit(1,-1);emit(1,1);
    emit(1,1);emit(-1,1);emit(-1,-1);
}
// Thin lines of constant apparent width. A feathered outer edge also
// keeps distant orbits visible on non-multisampled drawing buffers.
static void line(V a,V b,float width,Color color,int strength){
    if(countV>MAX_VERTS-12)return;
    float x=(b.x-a.x)*rx-(b.y-a.y)*ry,y=((b.y-a.y)*rx+(b.x-a.x)*ry)*dip;
    if(fabsf((a.x-cx)*rx-(a.y-cy)*ry)>1/sx+fabsf(x)+width ||
       fabsf(((a.y-cy)*rx+(a.x-cx)*ry)*dip)>1.04f/sy+fabsf(y)+width)return;
    float k=width/fsqrt(x*x+y*y+.000001f);
    V offset={(-y*rx+x*ry/dip)*k,(y*ry+x*rx/dip)*k,0};
    Color clear=rgba(color,1)&0xffffff,center=clear|(unsigned(strength)<<24);
    for(int s=-1;s<=1;s+=2){
        V side=planets::scaled(offset,s),c=sumV(a,side),d=sumV(b,side);
        vertex(a,center);vertex(b,center);vertex(c,clear);
        vertex(c,clear);vertex(b,center);vertex(d,clear);
    }
}
static void track(float x,float z,float radius,float pixel,Color c,int opacity,bool dash=false){
    if(!visible(x,z,radius+pixel))return;
    if(fsqrt((x-cx)*(x-cx)+(z-cy)*(z-cy))+fsqrt(1/(sx*sx)+1/(sy*sy))*1.36f<radius)return;
    int n=int(fsqrt(radius/pixel)*14);
    if(n<96)n=96;
    if(n>440)n=440;
    V last={x+radius,z,0};
    for(int i=1;i<=n;++i){
        float theta=2*PI*i/n;
        V next={x+radius*fcos(theta),z+radius*fsin(theta),0};
        if(!dash || i%2)line(last,next,.94f*pixel,c,opacity);
        last=next;
    }
}
// Navigational goldwork in the world pass, visible in the off-screen renderer
// too. The locator keeps its screen width under zoom and camera yaw. A hidden
// ship gets a marker at its disclosed base, never at its unseen position.
static void commission(float pixel,float t,bool interstellar){
    const bool mine=readGame(MINE,-1,ORE_TRACK)>0;
    const int goal=int(mine ? readGame(MINE,-1,ORE_SITE) : readGame(JOB,-1,JOB_GOAL));
    if(goal<0)return;
    const int star=goal>>16,id=ground::parent(goal);
    const bool patrol=((goal>>8)&255)==FLEET || ((goal>>8)&255)==SIGNAL;
    if(!interstellar && star!=int(world(SYSTEM_ID)))return;
    const float x=interstellar?system(star,X):float(mine ? readGame(MINE,-1,ORE_ORBIT_X) : readGame(JOB,-1,JOB_X));
    const float z=interstellar?system(star,Z):float(mine ? readGame(MINE,-1,ORE_ORBIT_Z) : readGame(JOB,-1,JOB_Z));
    const float radius=interstellar?25*pixel:patrol?1.26f+10*pixel:float(chart::ports[id].radius)*1.59f+6*pixel;
    if(!visible(x,z,radius+pixel*32))return;
    origin();depthBias=-.22f;
    const Color amber=0xffb54a,ivory=0xffe6a3;
    const float pulse=.5f+.5f*fsin(3*t);
    track(x,z,radius,pixel*1.5f,amber,136+int(48*pulse));
    const float lift=radius*dip+(15+3*pulse)*pixel;
    auto point=[&](float u,float v){
        const float a=u*pixel,b=(v*pixel-lift)/dip;
        return V{x+a*rx+b*ry,z-a*ry+b*rx,0};
    };
    for(int dir=-1;dir<=1;dir+=2){
        auto tip=point(8*dir,0);
        line(point(0,-11),tip,1.8f*pixel,ivory,226);
        line(point(0,11),tip,1.8f*pixel,amber,236);
        line(point(dir*3,-1),point(0,5),1.6f*pixel,amber,221);
        line(point(dir*3,-1),point(0,-6),1.6f*pixel,ivory,235);
        line(point(dir*11,0),point(dir*17,-3),1.4f*pixel,amber,197);
    }
}
static void routes(float pixel,int target,int hover,bool all){
    origin();depthBias=.085f;
    for(int i=0;i<chart::laneCount;i++){
        auto lane=chart::lanes[i];
        bool active=lane.a==hover||lane.b==hover||lane.a==target||lane.b==target;
        if(!all&&!active)continue;
        auto a=chart::ports[lane.a],b=chart::ports[lane.b];
        V start={float(a.x),float(a.z),0},end={float(b.x),float(b.z),0};
        V dir={end.x-start.x,end.y-start.y,0};
        float length=fsqrt(dir.x*dir.x+dir.y*dir.y);
        float lo=(a.radius+pixel*3)/length,hi=1-(b.radius+pixel*3)/length;
        if(lo>=hi)continue;
        auto at=[&](float t){return sumV(start,planets::scaled(dir,t));};
        if(lane.main){
            line(at(lo),at(hi),1.16f*pixel,0x83bcc8,active?168:98);
        }else{
            int n=int(length*(hi-lo)/(pixel*7.6f));
            if(n>162)n=162;
            for(int k=0;k<n;++k)line(at(lo+(hi-lo)*k/n),at(lo+(hi-lo)*(k+.43f)/n),
                                         1.18f*pixel,0xd3be95,active?166:107);
        }
    }
}
// Two heavy industries use open layouts: the loom's two pressure spindles
// ride on a linear spine, while the mineral dock has three radiating piers.
static void industrialDock(const quay::Place &p,bool near,bool lights){
    const bool loom=p.product==THERMOCLOTH;
    constexpr Color ivory=0xbeb39f,shadow=0x323441,steel=0x677381,brass=0xb87943;
    const Color light=loom?0xffab8f:0xffbf5c;
    int arms=loom?2:3;
    if(!lights){
        cyl(0,0,-.31f,.08f,.64f,steel,8,.35f);
        cyl(0,0,.03f,.38f,.34f,shadow,10);
        cyl(0,0,.19f,.42f,.085f,brass,10);
        if(loom){
            box(0,0,.36f,1.63f,.36f,.51f,ivory);
            for(int i=-2;i<=2;i++)
                box(i*.183f,0,.43f,.154f,.398f,.47f,i%2?0xb84048:brass);
        }else{
            for(int j=-1;j<=1;j++){
                lum=2.39f;
                quay::shard({j*.16f,0,.16f},{j*.46f,0,1.17f-.53f*fabsf(j)},.18f,false);
                lum=1.38f;
            }
        }
    }
    for(int i=0;i<arms;i++){
        float a=i*PI*2/arms,u=fcos(a),v=fsin(a);
        float length=loom?.748f:i==0?.756f:.654f+.17f*jitter(p.seed+7*i);
        float x=length*u,y=length*v;
        if(lights){
            glow(x,y,loom?.989f:.39f,.314f,light,192);
            continue;
        }
        box(.56f*u,.56f*v,0,.81f,.23f,.21f,steel,a);
        cyl(x,y,loom?.14f:0,.184f,loom?1.31f:.49f,loom?0xc4404c:ivory,10);
        for(int j=0;j<(loom?5:3);j++){
            float z=loom?-.47f+j*.32f:j*.21f-.21f;
            cyl(x,y,z,.223f,.088f,j%2?shadow:brass,10);
        }
        cyl(x,y,loom?.89f:.34f,.15f,.15f,ivory,8,.037f);
        if(near){
            float top=loom?.83f:.26f,bottom=loom?-.51f:-.27f;
            for(int j=0;j<10;j++){
                float b=j*PI*.2f,dx=fcos(b),dy=fsin(b);
                rod({x+.19f*dx,y+.19f*dy,bottom},{x+.19f*dx,y+.19f*dy,top},.011f,ivory,4);
                cyl(x+.2f*dx,y+.2f*dy,top+.033f,.027f,.051f,shadow,4);
                lum=3.24f;
                box(x+.201f*dx,y+.201f*dy,top+.062f,.027f,.028f,.018f,light,b);
                lum=1.38f;
            }
            if(loom)for(int j=0;j<6;j++){
                float u=j*.174f-.441f;
                box(u,0,.662f,.036f,.423f,.049f,shadow);
                box(u,0,.69f,.016f,.318f,.024f,ivory);
            }
            if(!loom){
                float next=a+2*PI/arms;
                V q{.748f*fcos(next),.748f*fsin(next),-.16f};
                rod({x,y,-.16f},q,.024f,steel);
                rod({x,y,-.19f},{0,0,-.55f},.036f,brass);
                for(int s=-1;s<=1;s+=2){
                    V start{x+.18f*v*s,y-.18f*u*s,.26f};
                    rod(start,{.33f*u,.33f*v,.09f},.024f,ivory);
                    rod(start,{x+.27f*v*s,y-.27f*u*s,.47f},.016f,brass);
                }
            }
        }
        for(int s=-1;s<=1;s+=2){
            float d=(loom?.42f:.27f)+.091f*jitter(p.seed+i*19+s);
            if(p.patched()&&s==1&&i==0){
                // One photovoltaic array has been stripped for parts.
                rod({x,y,.04f},{x+d*v,y-d*u,.41f},.036f,brass);
                rod({x,y,-.28f},{x+d*v,y-d*u,.41f},.027f,steel);
                box(x+d*v,y-d*u,.415f,.119f,.11f,.068f,light,a);
                continue;
            }
            float px=x+s*d*v,py=y-s*d*u;
            box(px,py,.012f,loom?.36f:.3f,loom?.62f:.31f,.107f,steel,a);
            for(int j=-1;j<=1;j++){
                float gap=j*(loom?.18f:.092f);
                box(px+v*gap,py-u*gap,.082f,loom?.31f:.25f,loom?.16f:.079f,.044f,loom?0x316aa3:brass,a);
            }
            if(near){
                rod({0,0,-.42f},{px,py,0},.023f,brass);
                rod({x,y,loom?.67f:.225f},{px,py,0},.027f,ivory);
                for(int j=-2;j<=2;j++){
                    float shift=(loom?.055f:.042f)*j;
                    box(px+shift*u,py+shift*v,.109f,.006f,loom?.54f:.28f,.01f,ivory,a);
                }
                box(px,py,-.069f,.39f,.05f,.044f,brass,a);
            }
        }
    }
    if(lights)glow(0,0,loom?.74f:1.04f,.47f,light,184);
}
static void station(int id,float x,float z,float r,float t,float scale,bool lights){
    const auto port=quay::settlementInfo(id);
    const Color ivory=port.patched()?0x987866:0xcebfac,shadow=0x202534,steel=0x65768b,brass=0xb97543,glass=0xffce83;
    float phase=t*.061f+id*1.72f+1.67f*jitter(port.seed);
    origin(x,z,0,phase);
    modelScale=r;lum=1.38f;
    keyLight=unitV({-x,-z,.01f},1);orbitalLight=true;
    const bool near=r*scale>24;
    int kind=port.product;
    int spokes=port.plan()==quay::Place::VIADUCT?4:port.plan()==quay::Place::CANAL?3:6;
    if(kind==THERMOCLOTH||kind==HELIOCLUSTER){
        if(lights)depthBias=-.0002f;
        industrialDock(port,near,lights);
    }else if(lights){
        depthBias=-.0002f;
        glow(0,0,1.31f,.279f,glass,211);
        glow(0,0,.7f,.55f,0xd78bff,166);
        for(int i=0;i<spokes;i++){
            float a=i*PI*2/spokes;
            glow(fcos(a)*.84f,fsin(a)*.84f,.17f,.226f,glass,193);
        }
    }else{
        // Stacked sanctuary, hanging keel, fluted lancet towers, docking wheel.
        cyl(0,0,-.52f,.035f,.93f,steel,12,.28f);
        cyl(0,0,-.13f,.29f,.31f,shadow,12);
        cyl(0,0,.03f,.31f,.06f,brass,12);
        cyl(0,0,.24f,.27f,.36f,ivory,12,.2f);
        cyl(0,0,.44f,.24f,.06f,brass,12);
        cyl(0,0,.56f,.2f,.17f,steel,12,.12f);
        lum=2.41f;
        cyl(0,0,.7f,.13f,.37f,0xb584ff,12);
        if(near)quay::lens(0,0,.69f,.34f,1.25f,0xd78bff,24);
        lum=1.38f;
        cyl(0,0,.92f,.16f,.36f,brass,12,.025f);
        cyl(0,0,1.16f,.019f,.3f,ivory,6,.007f);
        ring(.93f,0,steel,48,.15f);
        ring(.79f,.08f,brass,48,.026f);
        for(int i=0;i<36;i++){
            float a=i*PI/18,u=fcos(a),v=fsin(a);
            auto block=[&](float dist,float h,float w,float len,float height,Color col){
                box(dist*u,dist*v,h,w,len,height,col,a);
            };
            block(.86f,-.016f,.17f,.148f,.18f,shadow);
            block(.85f,.077f,.15f,.143f,.026f,i%3?ivory:brass);
            if(near){
                block(.953f,.018f,.018f,.097f,.022f,glass);
                block(.87f,.1f,.075f,.083f,.02f,steel);
            }
            if(near&&i%3){
                lum=3.1f;
                block(.82f,.101f,.017f,.089f,.012f,glass);
                lum=1.38f;
            }
            if(i%(36/spokes))continue;
            block(.54f,0,.568f,.092f,.108f,steel);
            block(.54f,.06f,.54f,.032f,.037f,ivory);
            block(.873f,.039f,.309f,.20f,.172f,steel);
            block(.89f,.143f,.17f,.13f,.051f,brass);
            cyl(.39f*u,.39f*v,.18f,.077f,.29f,ivory,6,.068f);
            cyl(.39f*u,.39f*v,.46f,.09f,.29f,brass,6,.003f);
            if(near){
                rod({.21f*u,.21f*v,.41f},{.78f*u,.78f*v,.1f},.018f,brass);
                rod({.2f*u,.2f*v,-.323f},{.72f*u,.72f*v,-.033f},.019f,steel);
                rod({.15f*u,.15f*v,.52f},{.36f*u,.36f*v,.24f},.036f,shadow);
                for(int s=-1;s<=1;s+=2){
                    float px=.89f*u+.068f*s*v,pz=.89f*v-.068f*s*u;
                    cyl(px,pz,.199f,.018f,.091f,ivory,4,.013f);
                }
            }
        }
    }
    if(near&&!lights){
        // Reclaimed cylindrical dwellings and loading spurs. Keep the
        // ends inside the existing chart marker even on a stripped dock.
        int lots=3+port.size;
        for(int i=0;i<lots;i++){
            float a=(i+.28f)*2*PI/lots;
            float u=fcos(a),v=fsin(a),r=kind==PHOTOFIBER?.73f:.419f;
            float x=r*u,y=r*v,h=.29f+.27f*jitter(port.seed+29*i);
            rod({0,0,-.23f},{x,y,-.27f},.053f,steel);
            cyl(x,y,h*.5f-.28f,.129f,h,shadow,7);
            cyl(x,y,h-.317f,.143f,.053f,i%2?ivory:brass,7);
            for(int j=0;j<3;j++)
                cyl(x,y,-.261f+.191f*j*h,.132f,.023f,j==1?glass:steel,7);
            if((i+port.seed)%3)continue;
            rod({x,y,.04f},{u*.94f,v*.94f,.31f},.043f,ivory);
            box(u*.94f,v*.94f,.31f,.114f,.184f,.133f,steel,a);
            box(u*.94f,v*.94f,.39f,.104f,.038f,.032f,glass,a);
        }
    }
    orbitalLight=false;
}
static void debris(int id,const chart::Region &r,float scale,float t){
    for(unsigned i=0;i<472&&countV<119000;i++){
        unsigned key=i*7+id*1739+chart::active.key;
        float u=jitter(key)*2.f,v=jitter(key+1)*1.99f*fsqrt(1-u*u);
        auto p=r.point(u,v);
        if(!visible(p.x,p.z,.8f))continue;
        float radius=.016f+(.5f+jitter(key+2))*.13f;
        if(i%19==0)radius*=3.65f;
        if(i%53==0)radius*=1.93f;
        float h=jitter(key+3);
        origin(p.x,p.z,h*1.1f,i+t*(.039f+h*.14f));
        depthBias=.014f;lum=.76f+h*.37f;
        Color rock=i%3?0xc2b39e:0x8494a2;
        keyLight=unitV({-float(p.x),-float(p.z),0},1);
        orbitalLight=true;
        if(radius*scale<2.6f){
            if(radius*scale<.62f)radius=.62f/scale;
            ball(0,0,0,radius,radius*.79f,radius*.76f,rock,4);
        }else demo::stone(0,0,0,radius,radius*.77f,key,rock);
    }
    orbitalLight=false;
}
static void local(float scale,float t,int hover,float size){
    float px=ship(SHIP_X),pz=ship(SHIP_Z),pixel=1/scale;
    int current=int(world(SYSTEM_ID)),target=int(ship(GOAL_ID));
    float star=system(current,RADIUS);
    // Stable backdrop per star. Home keeps a clear central viewing lane.
    cameraData[46]=current ? float(1+chart::active.key%179u)*.173f : 0;
    cameraData[44]=system(current,STAR_TYPE);
    cameraData[45]=float(unsigned(readGame(SYSTEM,current,VARIANT))%65536u)/3198.f;
    for(int pass=0;pass<2;pass++){
        if(pass){
            for(int i=0;i<chart::regionCount;i++){
                auto &region=chart::regions[i];
                if(region.medium==NEBULA&&visible(region.x,region.z,region.length+region.width))nebula(i,region);
            }
            origin();depthBias=.09f;
            for(int id=0;id<chart::portCount;id++){
                float r=readGame(TILE,id,STAR_ORBIT);
                if(r>0)track(0,0,r,pixel,0x9ca8b7,id==hover?96:43);
            }
            routes(pixel,target,hover,1/sx>45);
            origin();depthBias=.06f;
            track(px,pz,probe(px,pz,SCAN_RADIUS),pixel,0x7ea7af,62,true);
            body(0,0,5*star,161+int(cameraData[44]),0);
        }
        for(int id=0;id<chart::portCount;id++){
            auto q=chart::ports[id];
            float x=q.x,z=q.z,r=q.radius;
            if(!visible(x,z,2.38f*r))continue;
            if(chart::station(id))station(id,x,z,r,t,scale,pass);
            else if(pass){
                unsigned seed=unsigned(readGame(TILE,id,VARIANT));
                int index=8+4*id;
                cameraData[index]=-x;cameraData[index+1]=-z;
                cameraData[index+2]=0;cameraData[index+3]=float(seed%65536u)/461.f;
                const int kind=id==0?(current==0?0:seed%3):id==7?4:id==1?1:id==3?2:id==4?3:5;
                bool ringed=kind==1||kind==4;
                body(x,z,r*(ringed?2.f:1.28f),170+kind,id);
                if((id==0||id==7)&&r*scale>9){
                    float theta=t*.079f+.74f+id*1.3f;
                    float distance=ringed?2.12f:1.77f;
                    body(x+r*distance*fcos(theta),z+r*distance*fsin(theta),r*.19f,176,id);
                }
            }
            if(pass&&(id==hover||id==target)){
                origin();depthBias=.04f;
                track(x,z,r*(chart::station(id)?1.21f:1.47f),pixel,id==hover?0xc1faff:0xffcb77,167,true);
            }
        }
        for(int i=0;i<chart::regionCount;i++)relic(i,scale,t,pass);
        if(ship(UNDERWAY))course(px,pz,scale,t,size,pass);
        raiders::draw(scale,t,pass);
        courier(px,pz,t,size,pass);
        if(pass)commission(pixel,t,false);
        if(!pass){
            for(int i=0;i<chart::regionCount;i++){
                auto &region=chart::regions[i];
                if(region.medium==ASTEROIDS&&visible(region.x,region.z,region.length+region.width))
                    debris(i,region,scale,t);
            }
            opaque=countV;
        }
    }
}
static void atlas(float scale,float t,int preview){
    cameraData[46]=-1;
    int current=int(world(SYSTEM_ID)),dest=int(world(DESTINATION));
    int chosen=dest>=0?dest:preview;
    float pixel=1/scale;
    float px=world(GALAXY_X),pz=world(GALAXY_Z);
    V a={system(current,X),system(current,Z),0},b={system(chosen,X),system(chosen,Z),0};
    V dir=unitV({b.x-a.x,b.y-a.y,0},1);
    for(int pass=0;pass<2;pass++){
        if(pass){
            origin();depthBias=.07f;
            if(chosen>=0 && chosen!=current){
                line(a,b,1.27f*pixel,0xeacf8d,155);
                if(dest>=0)line(a,{px,pz,0},1.6f*pixel,0x84cded,217);
            }
            int n=int(world(SYSTEMS));
            for(int i=0;i<n;++i){
                float x=system(i,X),z=system(i,Z);
                float r=(6.1f+2.52f*(system(i,RADIUS)-4.f)+2*planets::clip(scale*.11f-.38f))*pixel;
                body(x,z,r*5,181+int(system(i,STAR_TYPE)),i);
                if(i==current||i==chosen){
                    origin();depthBias=.06f;
                    track(x,z,r*2.52f,pixel,i==current?0x86dcee:0xffc073,193,i==chosen);
                }
            }
        }
        if(dest>=0){
            origin(px,pz);rc=dir.x;rs=dir.y;
            modelScale=8.9f*pixel;depthBias=-.2f;
            yard::flight(t,pass,.71f);
            if(pass){
                for(int i=0;i<18;i++){
                    float f=i/17.f;
                    glow(-1.6f-6.1f*f,0,0,1.6f-f,0x419ee9,113-i*6);
                }
            }
        }
        if(pass)commission(pixel,t,true);
        if(!pass)opaque=countV;
    }
}
} // namespace stellar

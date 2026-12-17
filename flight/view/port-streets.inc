// Flush guide lights mark the freight lanes from the berth to the ramps.
static void way(V a,V b,float w,bool freight){
    V dir={b.x-a.x,b.y-a.y,b.z-a.z},side=unitV({-dir.y,dir.x,0},w*.5f);
    V other={-side.x,-side.y,0};
    quad(sumV(a,side),sumV(b,side),sumV(b,other),sumV(a,other),freight?0x343f49:0x44484b);
    for(int s=-1;s<=1;s+=2){
        V d=s==1?side:other;
        V a1=sumV(a,d),b1=sumV(b,d);
        rod(a1,b1,.054f,slate,4);
        if(!freight)continue;
        for(int i=1;i<12;i+=2){
            auto light=[&](float t){return V{a1.x+t*dir.x,a1.y+t*dir.y,a1.z+t*dir.z+.044f};};
            rod(light(i/12.f),light((i+.69f)/12.f),.026f,i%3?pollen:blue,4);
        }
    }
}
static void worker(float x,float y,float z,unsigned k){
    const Color coat[]={0x8c4a31,0x354450,0x71574b,0x4b6669,0x1d2634};
    float step=jitter(k)*.13f;
    for(int s=-1;s<=1;s+=2){
        rod({x+.058f*s,y+step*s,z},{x+.031f*s,y,z+.218f},.029f,iron,4);
        rod({x+.108f*s,y-step*s,z+.182f},{x+.067f*s,y,z+.336f},.03f,coat[k%5],4);
    }
    cyl(x,y,z+.249f,.089f,.197f,coat[k%5],6,.071f);
    cyl(x,y,z+.404f,.06f,.113f,dark,6,.086f);
    cyl(x,y,z+.461f,.076f,.068f,(k%3)?0xb5834f:wall,6,.04f);
    box(x,y+.068f,z+.389f,.109f,.018f,.024f,k%3?pollen:blue);
    if(k&4)box(x+.12f,y,z+.14f,.12f,.09f,.107f,steel);
}
static void post(float x,float y,float h,bool lights,Color c=pollen){
    if(lights){
        glow(x,y,h,.86f,c,142);
        glow(x,y,.031f,.68f,c,55);
        return;
    }
    cyl(x,y,.151f,.108f,.42f,iron,6,.069f);
    cyl(x,y,h*.51f,.056f,h,steel,6,.034f);
    cyl(x,y,h,.079f,.294f,c,6);
    cyl(x,y,h+.18f,.155f,.139f,dark,6,.036f);
    cyl(x,y,h-.166f,.119f,.071f,rim,6);
}
static void conduit(float centre,float span,const Place& p,bool lights){
    const bool across=p.plan()==Place::VIADUCT;
    const Color c=p.product==TITANATE?hot:p.garden()?0x72d29d:pane[p.product];
    const float h=across?span*.6f:4.7f,w=across?.46f:.59f;
    origin(across?0:centre,across?3.77f:6.52f,0,across?PI*.5f:0);
    if(lights){
        for(int i=0;i<7;i++)glow(0,(i-3)*h*.29f,.08f,.81f,c,66);
        return;
    }
    // A cut in the street with paired service pipes over a glow from below.
    box(0,0,-.071f,w*2,h*2,.044f,0x162028);
    for(int s=-1;s<=1;s+=2){
        rod({w*.61f*s,-h,.041f},{w*.61f*s,h,.041f},w*.21f,s>0?0x76513a:slate,7);
        box(w*s,0,.026f,.157f,h*2,.19f,slate);
        box(w*s,0,.129f,.06f,h*2,.037f,rim);
    }
    for(int j=0;j<20;j++){
        float y=(j-9.5f)*h*.1f;
        box(0,y,-.021f,.23f,h*.09f,.065f,j%5?c:steel);
        box(0,y,.178f,w*2.15f,.063f,.097f,j%4?dark:steel);
    }
    for(int k=-1;k<=1;k++){
        float y=k*h*.61f;
        box(0,y,.207f,2*w+.71f,.91f,.079f,slate);
        for(int j=-2;j<=2;j++)
            box(0,y+.142f*j,.261f,2*w+.67f,.06f,.047f,dark);
    }
}
// The side passages have their own load paths. Goods are hoisted over the
// canal and sent through vaulted furnaces or raised passenger galleries.
static void passage(const Place& p,int s,float a,float b,float w,bool lights){
    float x=(a+b)*.5f,y=-.71f;
    float length=fabsf(b-a),span=length/w;
    if(span<1.17f)return;
    const bool far=p.side()!=s;
    const bool archway=p.plan()==Place::BASIN||(far&&p.plan()==Place::SLOPE);
    const bool lift=p.plan()==Place::CANAL;
    const Color c=p.product==TITANATE?hot:p.orbital?blue:pollen;
    const unsigned key=hash(p.seed+s*61);
    origin(x,y,0,s*.164f);modelScale=w;
    // The vacant flank in an outpost is a verge, still carrying the
    // old pipe line. At larger works the furnaces share a feed manifold.
    if((p.remote()||archway)&&!far){
        if(lights)return;
        for(int i=0;i<3;i++){
            float z=.38f+.23f*i;
            rod({-span*.61f,-.21f,z},{span*.61f,-.21f,z},.116f,i==0?slate:0x775142,6);
            box((.21f*i-.21f),-.21f,z*.5f,.089f,.29f,z,iron);
        }
        if(p.remote()&&p.garden())
            for(int i=-1;i<=1;i++)crown(span*.34f*i,.38f,.06f,.78f,key+i,2);
        else if(p.industrial()){
            for(int j=0;j<2;j++){
                float h=2.14f+1.23f*j+.34f*jitter(key+3);
                float u=span*s*(.21f-.38f*j);
                cyl(u,-.61f,h*.43f,.391f,h*.86f,iron,10,.281f);
                for(int l=1;l<5;l++)cyl(u,-.61f,h*.16f*l,.389f,.107f,steel,10);
                cyl(u,-.61f,h*.88f,.28f,.159f,c,8);
                cyl(u,-.61f,h*.97f,.397f,h*.16f,iron,8,.096f);
                rod({u,-.28f,h*.54f},{u,.21f,.54f},.097f,rim);
            }
        }else if(!p.remote()){
            walkup(key,0,-.89f,.12f,span*.79f,p.patched()?2:3,dark);
            leanTo(0,-.22f,1.66f,span*.87f,.88f,coat[p.product],key+11);
        }
        return;
    }
    if(lights){
        glow(0,.42f,archway?.62f:1.55f,1.36f,c,92);
        if(archway)glow(0,.84f,.07f,.94f,c,83);
        return;
    }
    if(archway){
        float h=p.remote()?1.43f:p.patched()?1.78f:2.33f;
        box(0,-.86f,h*.39f,span+.18f,1.49f,h*.8f,slate);
        gate(0,0,.03f,span<1.91f?.29f*span:.55f,h,c,!p.remote());
        for(int i=-1;i<=1;i++){
            box(i*.106f,.142f,.28f*h,.036f,.07f,h*.48f,dark);
            box(0,.15f,h*(.22f+.134f*i),.43f,.053f,.036f,slate);
        }
        if(!p.remote()){
            float u=.34f*span*s;
            box(u,-.41f,h+.24f,.61f,.84f,1.27f,dark);
            cyl(u,-.41f,h+1.41f,.317f,1.24f,iron,5,.029f);
            arch(u,.016f,h-.11f,.141f,.76f,pollen);
            box(u,.01f,h+.68f,.61f,.22f,.093f,rim);
            cable({u,-.23f,h+1.68f},{-u,-.29f,h*.87f},.63f,.021f,iron);
        }
        for(int i=0;i<5;i++){
            float z=.21f-.053f*i;
            box(0,.25f+.19f*i,z-.136f,.75f*span,.197f,.18f,slate);
        }
        return;
    }
    float high=lift?2.36f:1.79f;
    for(int dir=-1;dir<=1;dir+=2){
        float u=dir*.41f*span;
        gantry(u,0,high,.21f,iron);
        rod({u,.01f,high*.45f},{0,.01f,high},.12f,slate,4);
        cyl(u,0,high+.34f,.13f,.64f,iron,6,.037f);
        box(u,.02f,high+.68f,.061f,.081f,.127f,c);
    }
    box(0,0,high,span+.45f,.68f,.36f,dark);
    if(lift){
        for(int i=-1;i<=1;i+=2)
            rod({i*.37f,0,high-.17f},{i*.37f,0,.94f},.029f,slate);
        cargo(0,.16f,.69f,.91f,coat[p.product]);
    }else{
        if(far)walkup(key,0,-.23f,high+.04f,span,1,iron);
        else {
            for(int i=0;i<9;i++){
                float u=span*(i*.125f-.5f);
                box(u,.18f,high+.41f,.054f,.09f,.69f,slate);
            }
            box(0,.18f,high+.74f,span+.11f,.081f,.073f,rim);
            for(int j=0;j<2;j++)cargo((j-.5f)*.81f,0,high+.217f,.73f,j==0?red:iron);
        }
        for(int i=0;i<4;i++)box((i-1.5f)*span*.21f,.36f,high-.03f,.172f,.036f,.081f,c);
    }
    if(p.stock&&s==p.side())cargo(.28f*s,.33f,.0f,.84f,steel);
}
#include "quay-life.inc"
static void concourse(float span,const Place& p,const District& map,bool lights){
    bool narrow=span<15;
    bool canal=p.plan()==Place::CANAL, bridge=p.plan()==Place::VIADUCT;
    bool basin=p.plan()==Place::BASIN;
    const float w=narrow?.64f:1;
    const float bend=map.channel,mid=basin?4.89f:3.98f;
    origin();
    if(!lights){
        box(0,4.52f,-1.47f,span*1.19f,14.18f,2.69f,iron);
        // Missing sections in the rear guard rail overlook the lower city.
        for(int i=-12;i<=12;i++){
            float x=i*span*.043f;
            float y=-2.39f+.19f*jitter(p.seed+i);
            if(i%5==0)continue;
            box(x,y,.23f,.128f,.19f,.86f,iron);
            for(int j=0;j<2;j++)box(x,y,.19f+j*.31f,.047f*span,.089f,.072f,j?steel:dark);
            if(i%3==0)box(x,y,.68f,.098f,.104f,.084f,pollen);
        }
        V hub{bend,mid,-.037f};
        for(int i=HALL;i<=BERTH;i++){
            const Lot &b=map.lot[i];
            V end{b.x,b.y+.49f,-.044f+i*.006f};
            way(hub,end,w*(i==BERTH?1.87f:1.04f),i==BERTH&&bridge);
        }
        if(basin){
            for(int i=0;i<3;i++){
                origin(bend,mid);
                ring((1.09f+.29f*i)*w,.031f,i==0?rim:steel,24,.082f,i==2);
            }
            origin();
            for(int s=-1;s<=1;s+=2){
                way({bend,mid,.011f},{span*.154f*s,10,.011f},1.26f*w,true);
                way({span*.154f*s,10,-.01f},{span*.51f*s,10,-.01f},1.26f*w,false);
            }
        }else if(!canal)way(hub,{bend+(bridge?0:span*.101f*p.side()),11,-.03f},1.62f*w,true);
        else way({-.51f*span,mid,-.029f},{.51f*span,mid,-.029f},1.09f*w,false);
    }
    if(canal||bridge)conduit(bend,span,p,lights);
    for(int s=-1;s<=1;s+=2){
        const auto &lot=map.lot[p.side()==s?MARKET_HALL:HIRE];
        auto scale=lot.s;
        passage(p,s,map.centre+s*map.lot[HALL].s*2.08f,lot.x-s*scale*1.14f,scale,lights);
        origin();
        // Uneven lots along the approach to the berth.
        unsigned key=hash(p.seed+309*s);
        float edge=s*(.448f*span);
        float h=(p.remote()?2.41f:4.28f)+1.4f*jitter(key+61);
        if(!lights){
            if(!p.orbital){
                origin(edge,-2.16f);
                if(p.state>=WAR_RAVAGED || (p.state==WAR_REBUILDING && p.side()!=s)){
                    recoveryBlock(key,h+.77f,1.68f,p.state);
                }else if(p.side()==s){
                    gantry(0,0,h,.71f,slate);
                    box(0,0,h+.25f,.76f,.76f,.46f,iron);
                    box(0,.39f,h+.24f,.56f,.038f,.143f,lamp);
                    float u=-s*(narrow?1.66f:3.11f);
                    rod({0,0,h+.19f},{u,0,h+.49f},.089f,steel);
                    rod({0,0,h+1.12f},{u,0,h+.49f},.028f,iron);
                    rod({0,0,h},{0,0,h+1.21f},.061f,dark);
                    for(int i=0;i<=7;i++){
                        float x=u*i/8;
                        rod({x,0,h+.16f+i*.037f},{x+u/16,0,h+.49f+i*.037f},.032f,iron,4);
                        rod({x,0,h+.46f+i*.037f},{x+u/8,0,h+.49f+i*.037f},.041f,dark,4);
                    }
                    rod({u,0,h+.48f},{u,0,h-.84f},.021f,iron);
                    box(u,0,h-.84f,.213f,.21f,.31f,rim);
                }else {
                    walkup(key,0,0,.03f,1.71f,2+p.size,dark);
                    chimney(.36f,-.37f,h,.39f,false);
                }
            }
            origin();
            float x=span*.468f*s;
            // Small machine rooms partially obscure the diagonal edges.
            walkup(key,x,.08f,0,narrow?1.11f:1.62f,2+int(key%3),iron);
            for(int i=0;i<3;i++){
                float u=x+(.38f-.12f*i)*s;
                rod({u,.61f,.51f},{u,6.1f,.51f},.093f,i==2?rim:steel,6);
                rod({u,6.1f,.51f},{u,6.1f,-.06f},.094f,i==2?rim:steel,6);
            }
            if(!p.remote()){
                // Paired approach markers beside the loading crane.
                float u=x*.398f;
                cyl(u,-1.39f,.53f,.187f,1.13f,iron,6,.119f);
                cyl(u,-1.39f,1.2f,.213f,.249f,rim,6);
                cyl(u,-1.39f,1.49f,.187f,.367f,dark,6,.129f);
                cyl(u,-1.39f,1.689f,.123f,.083f,blue,6);
            }
            for(int j=0;j<4;j++){
                float u=x+s*.67f*jitter(key+j),y=4.34f+j*1.03f;
                if(p.garden()&&j%2==0){
                    box(u,y,.24f,1.12f,1.31f,.59f,slate);
                    crown(u,y,.54f,.91f,key+j,3);
                }else if(p.product==CRYOSALT||p.product==HELIOCLUSTER){
                    shard({u,y,.03f},{u-s*.33f,y,1.71f+.79f*jitter(key+j)},.41f,p.product==CRYOSALT);
                }else for(int k=0;k<1+int(hash(key+j)%3);k++)
                    cargo(u,y,.47f*k,1.22f,k%2?slate:0x84392c,.18f);
            }
            float a=bend+s*1.09f*w;
            for(int i=0;i<4;i++){
                float y=4.32f+i*1.32f;
                float u=canal?a:bend+s*(.69f*w+.16f*i);
                if(!narrow||i<2)worker(u+.36f*jitter(key+i),y+.51f*jitter(key+i+6),.046f,key+i);
            }
            if(basin)for(int j=0;j<2;j++){
                if(p.remote()&&j==0)continue;
                cargo(bend+.47f*s,4.52f+.59f*j,.06f,.83f,coat[p.product],.16f);
            }
            if(!narrow)for(int i=0;i<5;i++){
                float u=(.132f+.022f*i)*span*s;
                worker(u,2.79f+1.06f*jitter(key+i),.036f,key+i*5);
            }
        }
        origin();
        post(edge,4.58f,1.61f,lights,p.orbital?blue:pollen);
        for(int j=0;j<3;j++){
            float y=3.63f+j*2.58f;
            float u=bend+w*s*(canal?.86f:basin?1.41f:1.16f);
            if(!basin&&!canal&&!bridge)u+=.037f*span*j*p.side();
            const auto &b=map.lot[BERTH];
            if(fabsf(b.x-u)<2.79f*b.s&&j)continue;
            post(u,y,j?1.06f:1.37f,lights,p.orbital?blue:pollen);
        }
    }
    origin();
    nightShift(p,map,span,lights);
}

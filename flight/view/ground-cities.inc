constexpr Color iron=0x343d49,alloy=0x8497a4,porcelain=0xe6ddd0,
    bronze=0xce9047,amber=0xffcb70,beacon=0x79f7ff,slate=0x57616a;
struct RoadNode{Vec p,side;};
struct Road{int steps;Vec a,dir;double length;RoadNode route[513];};
static Road roads[36]{};
static int links;
static void linkCities(){
    links=0;
    for(int i=1;i<towns;i++)for(int j=0;j<i;j++){
        if(!(cities[i].links&(1u<<j)))continue;
        Vec a=cities[i].p,b=cities[j].p,along=tangent(a,b);
        auto &r=roads[links++];
        double d=distance(a,b,radius);
        r.a=a;r.dir=along;r.length=d;
        r.steps=int(d/.57)+1;
        double bend=jitter(seed+i*11+j)*minf(.123*d,6);
        for(int k=0;k<=r.steps;k++){
            double u=double(k)/r.steps;
            Vec n=offset(a,along,radius,u*d,bend*fsin(PI*u));
            r.route[k].p=n*(radius+maxf(.42,lift(height(n))+.146));
        }
        // Smooth grades by bridging hollows. The centre line always
        // clears the terrain and the piers reach through the sea surface.
        for(int pass=0;pass<6;pass++)for(int k=1;k<r.steps;k++){
            Vec &p=r.route[k].p;
            double grade=.5*(norm(r.route[k-1].p)+norm(r.route[k+1].p));
            if(norm(p)<grade)p=normalized(p)*grade;
        }
        for(int k=0;k<=r.steps;k++){
            int next=k==r.steps?k:k+1,prev=k?k-1:k;
            auto &s=r.route[k];
            s.side=normalized(cross(s.p,r.route[next].p-r.route[prev].p));
        }
    }
}
static bool nearRoad(Vec p){
    for(int id=0;id<links;id++){
        Road &r=roads[id];
        if(__builtin_fabs(dot(p,cross(r.a,r.dir)))*radius>4)continue;
        double along=globe::angle(dot(p,r.dir),dot(p,r.a))*radius;
        if(along<0||along>r.length)continue;
        int k=int(along/r.length*r.steps+.5);
        if(norm(p-normalized(r.route[k].p))*radius<.68)return true;
    }
    return false;
}
static void highways(float t){
    origin();
    for(int id=0;id<links;id++){
        Road &r=roads[id];
        const double tick=double(t)*3.81+id*57;
        const int courier=1+int(tick)%r.steps;
        for(int i=1;i<=r.steps&&countV<237000;i++){
            const auto &a=r.route[i-1],&b=r.route[i];
            Vec n=normalized(a.p);
            if(!front(n))continue;
            double z=pixels(a.p,1);
            if(!z)continue;
            double w=clamp(.175,.63/z,.35);
            auto band=[&](double l,double h,Color color,double lift=0){
                Vec shift=n*lift;
                ribbon(a.p+a.side*l+shift,b.p+b.side*l+shift,b.p+b.side*h+shift,a.p+a.side*h+shift,paint(color));
            };
            if(z<7){
                band(-w,w,i%6?bronze:amber,.23);
                continue;
            }
            band(-w,w,iron);
            for(int s=-1;s<=1;s+=2){
                band(s*w,s*(w-.045),i%4?alloy:amber,.011);
                if(z>16){
                    auto l=a.p+a.side*(w*s),m=b.p+b.side*(w*s);
                    ribbon(l,m,m-n*.18,l-n*.18,paint(slate));
                }
            }
            if(i%2&&z>13)band(-.012,.012,porcelain,.018);
            if(i%5==1&&z>14){
                int first=countV;
                box(0,0,-.45f,.13f,.24f,.9f,alloy);
                box(0,0,-.12f,.22f,.47f,.08f,bronze);
                box(0,.15f,.052f,.086f,.068f,.105f,amber);
                finish(first,a.p,n,normalized(cross(a.side,n)),208);
            }
            if(i==courier){
                // Fly the local cargo skiff over the beacon corridor.
                // Rise before the terminal gantries, staying clear of
                // the playable ship in the centre of each settlement.
                const double u=tick-int(tick);
                Vec p=a.p*(1-u)+b.p*u,up=normalized(p);
                double left=(i-1+u)*r.length/r.steps;
                double clearance=minf(left,r.length-left);
                if(clearance<1.38)continue;
                double flight=.63+2.6*(1-smooth(2.84,5.4,clearance));
                int first=countV;
                box(0,0,.03f,.381f,.167f,.146f,bronze);
                box(.117f,0,.109f,.137f,.141f,.074f,beacon);
                for(int s=-1;s<=1;s+=2){
                    tri({.172f,0,.081f},{-.21f,.242f*s,.045f},{-.162f,0,.071f},porcelain);
                    cyl(-.112f,.149f*s,.026f,.069f,.124f,alloy,6,.059f);
                    cyl(-.112f,.149f*s,.093f,.043f,.016f,iron,6);
                }
                finish(first,p+up*flight,up,normalized(cross(a.side,up)),208);
            }
        }
    }
}
static void dome(float x,float y,float z,float r,Color glass,bool detail){
    int n=detail?12:7;
    cyl(x,y,z+.12f*r,r,.24f*r,porcelain,n);
    cyl(x,y,z+.34f*r,1.05f*r,.2f*r,bronze,n);
    cyl(x,y,z+.645f*r,r,.42f*r,glass,n,r*.87f);
    cyl(x,y,z+.97f*r,r*.87f,.24f*r,glass,n,r*.58f);
    cyl(x,y,z+1.16f*r,r*.58f,.145f*r,glass,n,r*.12f);
    if(detail){
        for(int i=0;i<6;i++){
            float a=i*PI/3,u=r*fsin(a),v=r*fcos(a);
            rod({x+u,y+v,z+.43f*r},{x+.86f*u,y+.86f*v,z+.87f*r},.021f,porcelain,4);
            rod({x+.86f*u,y+.86f*v,z+.87f*r},{x,y,z+1.3f*r},.014f,bronze,4);
        }
    }
}
static void block(float x,float y,float h,float a,float w,Color roof,bool detail){
    box(x,y,.5f*h,w,w*.69f,h,h>1?slate:0x64565a,a);
    box(x,y,h+.01f,w*1.12f,w*.76f,.087f,iron,a);
    box(x,y,h+.096f,w*.91f,w*.64f,.113f,roof,a);
    if(!detail)return;
    for(int j=1;j<=int(h/.245f);j++){
        box(x,y,.23f*j,w*1.025f,w*.704f,.084f,iron,a);
        for(int s=-1;s<=1;s+=2){
            auto u=x-.358f*w*fsin(a)*s,v=y+.358f*w*fcos(a)*s;
            box(u,v,.23f*j,.59f*w,.018f,.045f,j%3?amber:beacon,a);
            box(u,v,.23f*j,.047f,.039f,.059f,iron,a);
        }
    }
    box(x,y,h+.185f,w*.31f,w*.224f,.085f,alloy,a);
}
static void observatory(float x,float y,float h,Color cap,bool detail){
    cyl(x,y,h*.36f,.81f,h*.72f,slate,12,.69f);
    cyl(x,y,h*.54f,.764f,.35f,iron,12);
    cyl(x,y,h*.55f,.77f,.089f,beacon,12);
    dome(x,y,h*.66f,.912f,cap,detail);
    for(int i=0;i<4;i++){
        float a=i*PI/2,u=fcos(a),v=fsin(a);
        cyl(x+u*.72f,y+v*.72f,.41f,.186f,.86f,slate,6);
        cyl(x+u*.72f,y+v*.72f,.86f,.191f,.073f,bronze,6);
    }
}
static void refinery(float x,float y,float h,bool detail){
    for(int j=0;j<3;j++){
        float u=x+(.54f*j-.53f),v=y+(j%2?-.245f:.11f);
        float a=h*(.77f+.12f*j);
        cyl(u,v,.41f,.476f,.77f,slate,8,.35f);
        cyl(u,v,a*.52f,.292f,a,0x984f35,8,.21f);
        for(int i=0;i<3;i++){
            cyl(u,v,a*(i*.168f+.58f),.267f,.097f,bronze,8);
        }
        cyl(u,v,a,.257f,.26f,iron,8,.242f);
        cyl(u,v,a+.132f,.23f,.016f,amber,8,.16f);
        if(detail){
            rod({u,v+.25f,.2f},{u,v+.22f,a},.028f,iron,4);
            rod({u,v+.22f,a},{u,v,a+.1f},.029f,iron,4);
        }
    }
}
static void solar(float x,float y,float angle){
    box(x,y,.213f,.568f,.365f,.421f,slate,angle);
    box(x,y,.46f,.881f,.572f,.074f,alloy,angle);
    for(int j=-1;j<2;j++){
        box(x+j*.263f*fcos(angle),y+j*.263f*fsin(angle),.516f,.229f,.51f,.043f,0x235274,angle);
    }
}
// Project the actual road approaches onto the same tangent frame as the
// city. Leave openings at the boundary, with a pair of tall gate lanterns.
struct Gates {
    V dir[8];
    int count=0;
    Gates(const City &c){
        Vec x=east(c.p),y=cross(c.p,x);
        for(int i=0;i<towns;i++)if(c.links&(1u<<i)){
            Vec d=tangent(c.p,cities[i].p);
            dir[count++]={float(dot(d,x)),float(dot(d,y)),0};
        }
    }
    float clearance(float u,float v) const{
        float d=2;
        for(int i=0;i<count;i++)d=minf(d,1-dir[i].x*u-dir[i].y*v);
        return d;
    }
    void draw(bool lights,bool detail) const{
        for(int i=0;i<count;i++){
            float u=dir[i].x,v=dir[i].y;
            float a=float(globe::angle(v,u));
            if(!lights){
                box(u*2.58f,v*2.58f,-.21f,2.77f,.89f,.61f,iron,a);
                box(u*2.58f,v*2.58f,.103f,2.77f,.53f,.033f,slate,a);
                box(u*2.58f,v*2.58f,.134f,2.77f,.038f,.041f,bronze,a);
            }
            for(int s=-1;s<=1;s+=2){
                float x=u*3.47f-.432f*v*s,y=v*3.47f+.432f*u*s;
                if(lights){
                    if(i<3)glow(x,y,.93f,.39f,amber,211);
                    continue;
                }
                rod({x,y,.08f},{u*1.38f-.36f*v*s,v*1.38f+.36f*u*s,.09f},.046f,alloy,4);
                box(x,y,.39f,.294f,.22f,.78f,iron,a);
                box(x,y,.82f,.164f,.158f,.29f,amber,a);
                cyl(x,y,1.12f,.181f,.36f,bronze,5,.021f);
                if(detail)box(x,y,.61f,.38f,.294f,.114f,slate,a);
            }
            if(!lights&&detail){
                box(3.47f*u,3.47f*v,.798f,.127f,.91f,.103f,iron,a);
                box(3.47f*u,3.47f*v,.864f,.096f,.61f,.039f,amber,a);
            }
        }
    }
};
static void city(const City &c,int id,float scale,float t,bool lights){
    using Place=quay::Place;
    bool detail=scale>19;
    const auto port=quay::settlementInfo(id);
    int product=port.product;
    if(unsigned(product)>=COMMODITY_COUNT)product=PHYTOGEL;
    const bool remote=port.remote();
    const Color paint=quay::coat[product];
    const float h=(id?1.87f:2.26f)+.117f*port.size;
    origin();
    modelScale=c.r/4;
    Gates gates(c);
    // Find a broad shelf off the main roads for the industrial hall.
    float turn=PI*(.51f*port.plan()+.24f*jitter(port.seed));
    float heading=turn,best=-1;
    for(int i=0;i<18;i++){
        float a=turn+i*PI/9;
        float score=minf(.24f,gates.clearance(fcos(a),fsin(a)))+.031f*fcos(a-turn);
        if(score>best){best=score;heading=a;}
    }
    float x=2.53f*fcos(heading),y=2.53f*fsin(heading);
    gates.draw(lights,detail);
    if(lights){
        glow(x,y,h+.38f,.91f,quay::pane[product],int(194+50*fsin(4*t)));
        for(int j=0;j<6;j++){
            float a=j*PI/3;
            glow(1.19f*fcos(a),1.19f*fsin(a),.22f,.39f,beacon,158);
        }
        return;
    }
    cyl(0,0,-.183f,1.87f,.49f,iron,12,1.69f);
    cyl(0,0,.129f,1.48f,.159f,slate,16,1.24f);
    ring(1.19f,.216f,beacon,40,.063f,true);
    ring(1.02f,.22f,amber,40,.056f);
    ring(.86f,.22f,iron,40,.17f);
    tile(0,0,.225f,.09f,.66f,porcelain);
    for(int s=-1;s<=1;s+=2)tile(0,s*.33f,.225f,.6f,.09f,porcelain);
    // Distinct terraces, a service ring, a foreshortened canal or a
    // raised trestle. Keep silhouettes within the town's selection circle.
    if(port.plan()==Place::BASIN){
        cyl(0,0,-.261f,3.72f,.55f,iron,10,3.53f);
        ring(3.29f,.062f,bronze,24,.095f,true);
        ring(1.74f,.081f,alloy,24,.092f);
    }
    if(port.plan()==Place::VIADUCT||port.plan()==Place::CANAL){
        bool high=port.plan()==Place::VIADUCT;
        float z=high?.83f:.19f;
        V a{x-2.44f*y/2.53f,y+2.44f*x/2.53f,z},b{x+2.44f*y/2.53f,y-2.44f*x/2.53f,z};
        rod(a,b,.161f,iron,5);
        rod(sumV(a,{0,0,.161f}),sumV(b,{0,0,.161f}),.047f,high?bronze:beacon,4);
        for(int j=-2;j<=2;j++){
            float u=x-1.11f*j*y/2.53f,v=y+1.11f*j*x/2.53f;
            box(u,v,.5f*z-.17f,.293f,.262f,z+.31f,slate,heading);
            if(high&&detail)box(u,v,z+.215f,.161f,.44f,.13f,amber,heading);
        }
    }
    int lots=remote?10:16;
    float offset=port.plan()==Place::SLOPE?.46f:0;
    for(int j=1;j<lots;j++){
        unsigned key=hash(port.seed+j*57);
        float a=heading+j*2*PI/lots;
        float u=fcos(a),v=fsin(a);
        float height=.82f+(.19f*port.size)+.94f*jitter(key+43);
        if(fcos(a-heading)>.84f||gates.clearance(u,v)<.056f)continue;
        if(port.plan()!=Place::BASIN&&(key%9>unsigned(port.works+1)))continue;
        float dist=2.72f+.47f*jitter(key)+offset*fsin(a-heading);
        float d=dist*u,e=dist*v;
        float orientation=port.plan()==Place::CANAL?heading:a;
        box(2.4f*u,2.4f*v,-.184f,2.08f,1.19f,.435f,iron,a);
        box(d,e,-.293f,1.39f,1.21f,.714f,slate,orientation);
        box(d,e,.083f,1.26f,1.14f,.053f,iron,orientation);
        if(product==TITANATE&&j%5==1)refinery(d,e,height+.41f,false);
        else if(product==PHOTOFIBER&&j%2)solar(d,e,a+PI*.5f);
        else if(product==HELIOCLUSTER&&j%3==1)quay::shard({d,e,.08f},{d*1.09f,e*1.09f,1.03f+height},.42f,false);
        else if(product==CRYOSALT&&j%2==0){
            cyl(d,e,.28f,.42f,.39f,slate,10,.64f);
            cyl(d,e,.483f,.56f,.03f,beacon,10);
        }else if(product==PHYTOGEL&&j%2){
            dome(d,e,.09f,.49f,0x52b991,detail);
        }else if(product==LUMINRESIN&&j%2){
            cyl(d,e,.47f,.17f,.91f,bronze,6);
            ball(d,e,1,.53f,.52f,.47f,0x458d56);
            if(detail)quay::crown(d,e,1.19f,.63f,key,1);
        }else{
            block(d,e,height,orientation+PI*.5f,.86f,j%3?paint:0x915837,detail);
            if(j%3==0){
                cyl(d,e,height+.49f,.31f,.67f,iron,5,.013f);
                cyl(d,e,height+.18f,.18f,.08f,amber,6);
            }
        }
        if(!remote&&key%3){
            float r=dist-.71f;
            block(r*u,r*v,.34f+height*.28f,a,.58f,j%2?slate:paint,false);
        }
        if(detail&&key%2){
            float r=dist+.45f;
            cyl(r*u,r*v,.34f,.13f,.61f,bronze,6);
            cyl(r*u,r*v,.65f,.14f,.117f,amber,6);
        }
    }
    // Irregular retaining walls span the gap between residential piers,
    // interrupted at each public road. Machinery hangs outside the wall.
    if(detail){
        int n=remote?14:24;
        for(int j=0;j<n;j++){
            float a=heading+j*2*PI/n;
            float u=fcos(a),v=fsin(a);
            unsigned k=hash(port.seed+73*j);
            if(gates.clearance(u,v)<.024f)continue;
            bool shortArm=port.plan()==Place::SLOPE&&fsin(a-heading)<0;
            float r=(shortArm?2.99f:3.47f)+.23f*jitter(k);
            if(remote&&k%3==0)continue;
            box(r*u,r*v,-.147f,.31f,21.6f/n,.469f,iron,a);
            box(r*u,r*v,.127f,.23f,20.8f/n,.121f,k%3?slate:bronze,a);
            if(k%2){
                box(r*u,r*v,.242f,.21f,.51f,.21f,0x202c38,a);
                box(r*u,r*v,.364f,.121f,.318f,.074f,amber,a);
            }
            if(k%3==0){
                float h=.76f+.72f*jitter(k+2);
                for(int d=-1;d<=1;d+=2){
                    float x=r*u+d*.134f*v,y=r*v-d*.134f*u;
                    cyl(x,y,h*.53f,.12f,h,d==1?slate:0x925435,7,.096f);
                    cyl(x,y,h+.058f,.12f,.079f,bronze,7);
                }
            }
        }
        for(int s=-1;s<=1;s+=2){
            float d=x*.99f+y*.34f*s,e=y*.99f-x*.34f*s;
            box(d,e,.77f,.39f,.42f,1.41f,iron,heading);
            cyl(d,e,1.51f,.224f,.163f,amber,6);
            cyl(d,e,1.84f,.224f,.54f,slate,6,.037f);
            rod({d,e,1.39f},{x,y,1.83f},.086f,bronze,5);
            for(int j=1;j<=4;j++)
                box(d,e,.31f*j,.43f,.47f,.056f,alloy,heading);
        }
    }
    box(x*.88f,y*.88f,-.32f,2.39f,2.41f,.84f,iron,heading);
    for(int s=-1;s<=1;s+=2){
        float u=x*.84f+y*.39f*s,v=y*.84f-x*.39f*s;
        cyl(u,v,.65f,.16f,1.22f,slate,6,.086f);
        cyl(u,v,1.26f,.214f,.18f,amber,6);
        cyl(u,v,1.57f,.23f,.47f,iron,6,.015f);
        rod({u,v,1.18f},{x,y,.92f},.047f,bronze,4);
    }
    cyl(x,y,.21f,.96f,.32f,slate,10,.84f);
    if(product==PHYTOGEL){
        observatory(x,y,h,0x54cd83,detail);
        if(detail){
            for(int j=0;j<12;j++){
                float a=j*PI/6,u=fcos(a),v=fsin(a);
                rod({x+.871f*u,y+.871f*v,.31f},{x+.779f*u,y+.779f*v,h*.81f},.049f,iron,4);
                rod({x+.914f*u,y+.914f*v,h*.66f+.418f},{x+.16f*u,y+.16f*v,h*.66f+1.23f},.023f,bronze,4);
                box(x+.791f*u,y+.791f*v,.86f,.087f,.114f,.514f,j%2?beacon:amber,a);
            }
        }
        cyl(x,y,h*.66f+1.13f,.22f,.424f,amber,6,.19f);
        cyl(x,y,h*.66f+1.54f,.29f,.421f,iron,5,.023f);
    }else if(product==TITANATE){
        refinery(x,y,h+.37f,detail);
    }else if(product==LUMINRESIN){
        cyl(x,y,.47f*h,.233f,.91f*h,0x795b43,6,.12f);
        for(int j=0;j<7;j++){
            float a=j*2.39f,reach=j==6?0:.73f;
            V tip{x+reach*fcos(a),y+reach*fsin(a),h*.83f+j*.106f};
            rod({x,y,h*.48f},tip,.091f,0x795b43,4);
            ball(tip.x,tip.y,tip.z,.65f,.59f,.51f,j%2?0x39725c:0x79bb54);
            if(detail)quay::crown(tip.x,tip.y,tip.z+.18f,.76f,c.seed+j,1);
        }
    }else if(product==THERMOCLOTH){
        for(int s=-1;s<=1;s+=2){
            float u=x+.73f*s;
            cyl(u,y,.51f*h,.27f,h,paint,8);
            for(int j=0;j<3;j++)cyl(u,y,h*(.42f*j+.18f),.31f,.12f,bronze,8);
        }
        box(x,y,h,1.67f,.32f,.21f,iron);
        for(int i=-2;i<=2;i++)box(x+i*.197f,y,h*.66f,.18f,.094f,h*.63f,i%2?porcelain:paint);
    }else if(product==CRYOSALT){
        for(int j=0;j<3;j++){
            float r=1.15f-.31f*j,z=.48f+j*h*.31f;
            cyl(x,y,z,r*.44f,.56f,porcelain,12,r);
            cyl(x,y,z+.28f,r*.93f,.039f,beacon,12);
        }
        quay::shard({x,y,h*.76f},{x,y,h+.53f},.33f,true);
    }else if(product==FOAMSTONE){
        for(int j=0;j<3;j++)
            box(x-.17f*j,y,.43f+j*.47f,1.96f-.36f*j,1.47f,.458f,j%2?bronze:porcelain);
        quay::lens(x,y+.35f,h*.81f,1,1.57f,iron,16);
        quay::lens(x,y+.35f,h*.81f,.87f,1.57f,bronze,16);
        for(int j=0;j<8;j++){
            float a=j*PI*.25f;
            V tip{x+fcos(a),y+.35f,h*.81f+fsin(a)};
            rod({x,y+.35f,h*.81f},tip,.091f,alloy,4);
            box(tip.x,tip.y,tip.z,.26f,.36f,.26f,bronze);
        }
    }else if(product==PHOTOFIBER){
        cyl(x,y,.65f,.78f,.81f,alloy,10,.46f);
        cyl(x,y,h*.72f,.28f,h*.66f,0xc086ff,10);
        for(int j=0;j<2;j++){
            cyl(x,y,h*(.47f+j*.48f),.43f,.097f,bronze,10);
            quay::lens(x,y,h*.74f,1.06f-.13f*j,1.63f-.95f*j,j?bronze:beacon,16);
        }
    }else{
        for(int j=-1;j<=1;j++){
            quay::shard({x+.38f*j,y,.29f},{x+.97f*j,y,h+.79f-fabsf(j)*.76f},.49f,false);
        }
    }
}
static void settlement(int id,float t,bool lights){
    auto &c=cities[id];
    if(!front(c.p)||countV>(lights?303000:267000))return;
    Vec p=c.p*(radius+c.h+.071);
    double z=pixels(p,c.r+2);
    if(!z)return;
    Vec x=east(c.p);
    int first=countV;
    origin();
    if(z<8||countV>195000){
        modelScale=c.r/4;
        if(lights)glow(0,0,.54f,maxf(.53,10/z),amber,210);
        else{
            cyl(0,0,-.13f,3.8f,.42f,iron,14);
            ring(3.28f,.14f,bronze,14,.32f);
            for(int j=0;j<8;j++){
                float a=j*PI*.25f;
                cyl(2.42f*fcos(a),2.42f*fsin(a),.33f,.54f,.95f+jitter(c.seed+j),j%2?alloy:porcelain,4);
            }
            cyl(-1.73f,1.3f,.9f,.53f,2.1f,bronze,6);
        }
    }else{
        city(c,id,z,t,lights);
        // Low terraces and research domes beyond the municipal pad. Their
        // foundations follow the actual terrain and stop at the coast.
        if(!lights&&z>11){
            finish(first,p,c.p,x,208);
            int product=int(readGame(TRADE,id,PRODUCES));
            int suburbs=readGame(TRADE,id,SETTLEMENT)==1?7:13;
            for(int k=0;k<suburbs;k++){
                unsigned key=c.seed+11*k;
                double a=(jitter(c.seed)+.5)*2*PI+(k%3)*PI*.666+.12*jitter(key);
                double d=c.r+.79+.91*(k/3);
                Vec q=offset(c.p,x,radius,d*fcos(a),d*fsin(a));
                double h=height(q);
                if(h<.24||h>c.h+.55||nearRoad(q))continue;
                int start=countV;
                origin();modelScale=.64f+.31f*jitter(key+3);
                box(0,0,-.14f,1.22f,1.07f,.34f,iron,a);
                if(product==PHOTOFIBER)solar(0,0,a);
                else if(product==PHYTOGEL&&k%3==1)dome(0,0,.04f,.49f,0x77c789,false);
                else block(0,0,.38f+jitter(key+4)*.36f,a,.76f,k%2?slate:bronze,false);
                finish(start,q*(radius+h),q,tangent(q,x),208);
            }
            return;
        }
    }
    finish(first,p,c.p,x,lights?0:208);
}

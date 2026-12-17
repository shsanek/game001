static float group(int i,int k){return float(readGame(FLEET,i,k));}
static Color speciesColor(int kind){
    return kind==SUNCROWN?0xffd35a:kind==SPARKPAW?0xff7535:kind==SHELLBACK?0x4af5cb:0xf288ff;
}
static void animal(int kind,float t,bool near){
    Color coat=speciesColor(kind);
    float bounce=.026f*fsin(12*t);
    if(kind==NEEDLEBLOOM||kind==SUNCROWN){
        ball(0,0,.36f,.235f,.24f,.327f,0x994bc8,6);
        for(int i=0;i<7;i++){
            float a=2*PI*i/7+t*.18f,u=fcos(a),v=fsin(a);
            ball(.235f*u,.235f*v,.45f,.114f,.126f,.313f+.08f*fsin(7*t+i),coat,4);
            if(near)rod({0,0,.239f},{.4f*u,.4f*v,.02f},.046f,0x723562,3);
        }
        if(kind==SUNCROWN)for(int i=0;i<5;i++){
            float a=2*PI*i/5+t*.18f;
            rod({0,0,.43f},{.48f*fcos(a),.48f*fsin(a),.69f},.074f,coat,4);
        }
        ball(0,0,.66f,.163f,.168f,.176f,kind==SUNCROWN?0x34c7db:amber);
        return;
    }
    const bool shell=kind==SHELLBACK;
    ball(0,0,.32f+bounce,.463f,.26f,.281f,coat,6);
    if(near)ball(.09f,0,.31f+bounce,.335f,.242f,.239f,0x5c3943,6);
    ball(.413f,0,.39f-bounce,.199f,.177f,.181f,shell?0x186f76:0xc34825);
    for(int s=-1;s<=1;s+=2){
        ball(.498f,s*.131f,.451f,.062f,.052f,.058f,0x1d1b25,4);
        ball(.518f,s*.148f,.464f,.032f,.037f,.031f,amber,4);
        if(!near)continue;
        for(int i=0;i<(shell?3:2);i++){
            float x=.267f-i*(shell?.265f:.534f),swing=.119f*fsin(t*11+i*PI)*s;
            rod({x,s*.144f,.318f},{x+swing,s*.274f,.06f},.073f,0x48233b,4);
            ball(x+swing,s*.274f,.054f,.106f,.086f,.063f,coat,4);
        }
    }
    if(shell){
        ball(-.058f,0,.464f,.442f,.347f,.304f,0x183048,7);
        ball(-.058f,0,.622f,.249f,.207f,.167f,coat,5);
    }else{
        rod({-.32f,0,.28f},{-.691f,0,.472f},.064f,0xa44a29,4);
        ball(-.697f,0,.51f,.11f,.09f,.179f,amber,4);
        for(int s=-1;s<=1;s+=2)ball(.348f,s*.109f,.575f,.102f,.06f,.139f,0x8c3928,4);
    }
}
static void wildlife(float t,bool lights){
    int groups=int(readGame(GAME,0,GROUPS));
    for(int id=0;id<groups&&countV<(lights?293000:255000);id++){
        if(group(id,FLEET_VISIBLE)!=1)continue;
        auto get=[&](int k){return readGame(FLEET,id,k);};
        Vec p={get(FLEET_X),get(FLEET_Y),get(FLEET_Z)};
        if(!front(p))continue;
        Vec center=point(p,.05);
        double z=pixels(center,3);
        if(!z)continue;
        int kind=int(get(FLEET_SPECIES));
        Vec forward=tangent(p,{get(FLEET_DX),get(FLEET_DY),get(FLEET_DZ)});
        origin();
        if(lights){
            int start=countV;
            glow(0,0,.42f,maxf(1.46,10/z),speciesColor(kind),176);
            finish(start,center,p,forward);continue;
        }
        if(z<7){
            int start=countV;
            ball(0,0,.4f,3.3/z,3.3/z,3.3/z,speciesColor(kind));
            finish(start,center,p,forward,209);
            continue;
        }
        Vec foot={get(FLEET_FOOT_X),get(FLEET_FOOT_Y),get(FLEET_FOOT_Z)};
        double d=distance(p,foot,radius);
        for(int i=1;i<=minf(13,d*4);i++){
            Vec q=offset(p,tangent(p,foot),radius,.245*i,i%2?.089:-.089);
            int start=countV;
            ball(0,0,0,.084f,.062f,.033f,speciesColor(kind),4);
            if(z>28)ball(.071f,.04f,0,.044f,.022f,.023f,amber,4);
            finish(start,point(q,.035),q,tangent(q,forward),209);
        }
        int j=0;
        for(int i=0;i<12&&countV<281000;i++)if(int(get(FLEET_MASK))&(1<<i)){
            double back=j?((j+1)/2)*.73:0,side=j?(j%2?1:-1)*(.36+back*.36):0;
            Vec q=offset(p,forward,radius,-back,side);
            origin();modelScale=j?.78f:1;
            const int form=int(get(FLEET_FORM0+i));
            if(form==WILD_YOUNG)modelScale*=.74f;
            if(form==WILD_ELDER)modelScale*=1.24f;
            int first=countV;
            if(form==WILD_SPECIAL)for(int side=-1;side<=1;side+=2)
                rod({0,0,.45f},{-.17f,.27f*side,.94f+.055f*fsin(t*7)},.068f,0x71fff2,4);
            animal(int(get(i<6?FLEET_KIND0+i:FLEET_KIND6+i-6)),t+i*.31f,z>17);
            finish(first,point(q,.056),q,tangent(q,forward),209);
            if(++j==2&&z<12)break;
        }
    }
}
struct Sprout {V n;unsigned key;};
static Sprout sites[72000];
static int population;
static void scatter(){
    // Uniform directions in the ball, normalized to the shell. Rejecting
    // cube corners avoids overpopulating diagonals or either pole.
    population=0;
    int total=int(minf(72000,11*radius*radius));
    for(unsigned i=1;population<total;i++){
        unsigned k=seed+11*i;
        Vec p{jitter(k),jitter(k+1),jitter(k+2)};
        double d=dot(p,p);
        if(d>.25||d<1.e-6)continue;
        p=normalized(p);
        sites[population++]={{float(p.x),float(p.y),float(p.z)},k};
    }
}
static void scenery(){
    origin();
    if(cameraData[7]<7)return;
    for(int i=0;i<population&&countV<270000;i++){
        auto [v,k]=sites[i];
        Vec n{v.x,v.y,v.z};
        if(!front(n))continue;
        Vec p=n*(radius+1);
        double z=pixels(p,1.75);
        if(z<9||((i%3)&&z<16))continue;
        bool skip=false;
        for(int j=0;j<towns;j++){
            auto &c=cities[j];
            if(norm(n-c.p)*radius<c.r+.39){skip=true;break;}
        }
        if(skip)continue;
        double h=height(n);
        if(h<.12||h>4.1||nearRoad(n))continue;
        double wet=globe::moisture(seed,climate,n);
        double patch=globe::noise(seed+59,n*37)+wet;
        if(patch<.38&&i%13)continue;
        int first=countV;
        origin();modelScale=.7f+.51f*jitter(k+3);
        if((climate==0||climate==4)&&h<3.12&&i%7){
            Color low=climate==4?0x49385f:0x154d43,high=climate==4?0xcf77bf:0x6a9a54;
            for(int j=0;j<(patch>1?4:1);j++){
                float x=j?.69f*jitter(k+j):0,y=j?1.13f*jitter(k+j+2):0;
                float r=.265f-.034f*j,tall=.62f-.05f*j+.21f*jitter(k+3+j);
                ball(x,y,.23f,r,r,tall,low,5);
                ball(x,y,.39f,.79f*r,.79f*r,tall,i%4?high:low,5);
            }
        }else if(climate==3||climate==1){
            if(i%3&&patch<1.24)continue;
            for(int j=0;j<3;j++)
                ball(j*.168f,0,.17f,.16f,.16f,.4f+.19f*j,j==1?0xe5f5ec:climate==3?0x7ad4ea:0xb9975a,4);
        }else if(i%3==0||patch>1){
            Color rock=climate==2?0x8e4632:climate==5?0x94704d:0x6a6b60;
            float peak=.29f+.37f*jitter(k+5)+(i%7?0:.65f);
            if(climate==2)cyl(0,0,.33f*peak,.347f,peak*1.52f,rock,6,.247f);
            else ball(0,0,.04f,.42f,.36f,peak,rock,5);
            ball(-.214f,.199f,.01f,.26f,.18f,.61f*peak,rock,4);
        }
        finish(first,n*(radius+h-.051),n,east(n),210);
    }
}

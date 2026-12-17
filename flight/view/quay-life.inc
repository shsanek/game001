// Steam mains are the only warm places on the night watch. Patchwork
// blankets dry here on cables run between the tenements and the guild.
static void drying(V a,V b,unsigned key,bool crowded){
    float sag=crowded?.51f:.34f;
    cable(a,b,sag,.025f,iron);
    const Color dye[]={0xa44930,0x457679,0xdfb57b,0x995135,0x68776b,0xcbbb9a};
    auto line=[&](float t){return V{a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t-4*t*(1-t)*sag};};
    const int n=crowded?6:4;
    for(int i=0;i<n;i++){
        const unsigned k=hash(key+31*i);
        if(k%7==0)continue;
        float width=(.54f+.36f*jitter(k))/n,t=(i+.5f)/n;
        float h=.69f+.41f*jitter(k+2);
        V left=line(t-width*.5f),right=line(t+width*.5f);
        Color color=dye[k%6];
        for(int j=0;j<4;j++){
            auto point=[&](int side,float drop){
                float u=side*.25f;
                return V{left.x+(right.x-left.x)*u+.17f*drop,
                         left.y+(right.y-left.y)*u+drop*(.141f+.085f*fsin(2.4f*side)),
                         left.z+(right.z-left.z)*u-drop*(h+.092f*jitter(k+side))};
            };
            quad(point(j,0),point(j+1,0),point(j+1,.74f),point(j,.74f),color);
            quad(point(j,.74f),point(j+1,.74f),point(j+1,.82f),point(j,.82f),k%2?rim:steel);
            quad(point(j,.82f),point(j+1,.82f),point(j+1,1),point(j,1),color);
        }
        V pins[]={left,right};for(V end:pins)box(end.x,end.y,end.z,.043f,.07f,.146f,0xcbab82);
    }
}
static void standard(int s,unsigned key,bool ruined){
    // Worn overalls cut into a deep, swallow-tailed guild banner.
    constexpr int n=12;
    const float x=s*1.471f,y=2.284f,h=2.943f;
    rod({x-.43f,y,h},{x+.43f,y,h},.046f,rim,7);
    rod({x,y,h},{x,1.31f,2.14f},.062f,steel);
    for(int i=0;i<n;i++){
        auto point=[&](int j,float t){
            float u=float(j)/n-.5f;
            float hem=1.42f+.068f*jitter(key+j)+.48f*fabsf(u);
            if(ruined&&j==2)hem-=.26f;
            return V{x+u*.739f+s*.039f*t,y+.052f*fsin(j*1.34f)*(.41f+t),h-hem*t};
        };
        Color c=i%4==0?0x9d3629:0xc64b34;
        quad(point(i,0),point(i+1,0),point(i+1,.85f),point(i,.85f),c);
        quad(point(i,.85f),point(i+1,.85f),point(i+1,.89f),point(i,.89f),0xc19d6b);
        quad(point(i,.89f),point(i+1,.89f),point(i+1,1),point(i,1),c);
    }
    V centre{x,y+.092f,h-.619f};
    for(int i=0;i<4;i++){
        float a=i*PI*.5f;
        V end=sumV(centre,{.268f*fcos(a),0,.473f*fsin(a)});
        tri(sumV(centre,{.061f*fsin(a),0,.078f*fcos(a)}),end,
            sumV(centre,{-.061f*fsin(a),0,-.078f*fcos(a)}),0xfec87b);
    }
    if(ruined){
        box(x-.17f,y+.088f,h-1.071f,.233f,.017f,.199f,0x663431,.052f);
        for(int i=0;i<3;i++)box(x-.251f+.077f*i,y+.104f,h-1.152f,.021f,.02f,.081f,rim);
    }
}
static void nightShift(const Place& p,const District& map,float span,bool lights){
    const bool crowded=p.patched();
    const float unit=map.lot[HIRE].s;
    if(!lights){
        for(int s=-1;s<=1;s+=2){
            const auto &lot=map.lot[p.side()==s?MARKET_HALL:HIRE];
            // Two different lines. Never stretch the cloth across a door.
            float high=p.orbital?3.47f:p.side()==s?2.36f:3.26f;
            V a{lot.x-1.05f*unit*s,lot.y+unit,high*unit};
            V b{map.centre+s*1.643f*map.lot[HALL].s,map.lot[HALL].y+1.04f,3.43f*map.lot[HALL].s};
            if(fabsf(b.x-a.x)<1.17f)continue;
            rod({a.x,a.y,.04f},a,.057f,steel,6);
            rod({b.x,b.y,.04f},b,.053f,iron,6);
            if(s==-p.side()||crowded)drying(a,b,p.seed+44*s,crowded);
            else cable(a,b,.42f,.021f,iron,3);
        }
    }
    // Boiler and benches in the foreground, on the side of the inn.
    // The centre of the landing pad always stays clear.
    float side=map.lot[INN].x>0?1.f:-1.f;
    float x=span*side*.108f;
    float y=span<15?8.823f:8.63f;
    origin(x,y,0,.137f*side);
    modelScale=unit*1.29f;
    if(lights){
        glow(0,.04f,.317f,1.02f,0xff7926,157);
        glow(0,.36f,.023f,.75f,0xf96c1d,75);
        return;
    }
    cyl(0,0,.109f,.253f,.246f,iron,10,.207f);
    cyl(0,0,.337f,.168f,.214f,hot,10);
    for(int j=0;j<8;j++){
        float a=j*PI*.25f;
        box(.177f*fcos(a),.177f*fsin(a),.326f,.053f,.052f,.246f,iron,a);
    }
    cyl(0,0,.46f,.242f,.066f,rim,10);
    cyl(0,0,.565f,.177f,.159f,iron,9,.221f);
    cyl(0,0,.643f,.235f,.037f,steel,9);
    cyl(0,0,.672f,.212f,.032f,0x795b3b,9);
    for(int i=-1;i<=1;i+=2){
        rod({.196f*i,0,.6f},{.272f*i,0,.642f},.027f,steel);
        for(int j=0;j<2;j++)box(.376f*i,.126f,.12f+j*.106f,.239f,.166f,.088f,j?slate:rim);
    }
    const float base=modelScale;
    for(int i=0;i<(crowded?6:3);i++){
        const float u=(.499f+.289f*(i/2))*(i%2?-1:1);
        modelScale=base*1.34f;
        worker(u,-.201f+.249f*jitter(p.seed+11*i),.0f,p.seed+i*7);
    }
    modelScale=base;
    float bench=.923f*side;
    box(bench,.297f,.301f,.907f,.219f,.055f,0x916145);
    for(int i=-1;i<=1;i+=2)box(bench+i*.352f,.297f,.131f,.074f,.171f,.284f,iron);
    cyl(bench,.28f,.388f,.057f,.117f,yard::putty,6);
}

// Body coordinates follow the direction of travel (+X). The portrait and
// field cameras see the very same mesh. Store only this pose's contact points.
namespace wildlife {
using namespace suits;
using sites::ramp;
struct Track {
    V feet[6]{},lights[6]{};
    int steps=0,glints=0;
    float vitality=1,scale=1;
    int form=WILD_COMMON,phase=WILD_IDLE,signals=0;
    V tips[5]{};
    void signal(V p){tips[signals++]=p;}
    void plant(V p){feet[steps++]=p;}
    void light(V p){lights[glints++]=p;}
    void illuminate(int kind)const{
        for(int i=0;i<signals;i++){
            const V p=tips[i];
            glow(p.x,p.y,p.z,phase?.46f:.22f,kind==NEEDLEBLOOM?0xbdf029:0x52f9ed,
                 int((phase?147:78)*vitality));
        }
        for(int i=0;i<glints;i++){
            const V p=lights[i];
            glow(p.x,p.y,p.z,kind==SHELLBACK?.22f:kind==SPARKPAW?.31f:.39f,
                 kind==SUNCROWN?0xffce52:kind==SPARKPAW?0xff6514:kind==SHELLBACK?0x48ffd7:i==glints-1?0xffac2a:0xf968ff,
                 int((kind==SPARKPAW?145:90)*vitality));
        }
    }
};

// Faceted ovoids and creased, two-sided blades. Keep the pointed silhouette
// when shedding inner bands at distance.
static void bulb(const Frame &f,float x,float y,float z,Color c,int n=6,bool detail=false){
    if(detail){
        const Section rings[]={{-z,.12f*x,.12f*y,c},{-.55f*z,.84f*x,.84f*y,c},
            {.11f*z,x,y,c},{.76f*z,.71f*x,.71f*y,c},{z,.1f*x,.1f*y,c}};
        loft(f,rings,n,true,true);
    }else{
        V a=f.at(x);
        for(int i=1;i<=n;i++){
            float t=2*PI*i/n;
            V b=f.at(x*fcos(t),y*fsin(t));
            face(a,b,f.at(0,0,z),c);face(a,b,f.at(0,0,-z),c);a=b;
        }
    }
}
static void blade(V root,V tip,V breadth,V ridge,Color base,Color end,float bend=.43f){
    V p=blend(root,tip,bend),a=sumV(p,breadth),b=sub(p,breadth),c=sumV(p,ridge),d=sub(p,ridge);
    face(root,a,c,base);face(root,b,c,base);face(root,a,d,base);face(root,b,d,base);
    face(tip,a,c,end);face(tip,b,c,end);face(tip,a,d,end);face(tip,b,d,end);
}
struct Step {
    float x,z;
    // Two cycles per hex. For half a cycle the foot stays fixed on the
    // ground while the trunk travels half a stride. Ease in and out at lift.
    Step(float phase,float walk){
        float u=phase/(2*PI);
        u-=__builtin_floorf(u);
        float v=u<.5f?u:1-u;
        if(v<.07f)v=.035f+v*v/.14f;
        else if(v>.43f)v=.465f-(.5f-v)*(.5f-v)/.14f;
        x=.8660254f*(.25f-v)*walk;
        float lift=u<.5f?0:fsin(2*PI*u);
        z=lift*lift*walk;
    }
};
static constexpr Color coal=hide|0x241322,cream=wool|0xffdb94,ember=lamp|0xff7c18,
    gold=lamp|0xffd457,copper=wool|0xf36519,rust=wool|0x9d3021;
static constexpr Color jade=hide|0x19bca5,sea=hide|0x17606b,deep=steel|0x11253b,
    shell=steel|0x206078,mint=lamp|0x57f9bd,ivory=hide|0xd9f4b9;
static constexpr Color vine=hide|0x473058,leaf=hide|0x2d9a95,velvet=wool|0xa63caa,
    iris=wool|0xe28efc,nectar=lamp|0xff8cdf;
#include "fauna.inc"
static void sparkpaw(Track &track,float time,float walk,float stride,const Gesture &g,bool detail){
    const bool pup=track.form==WILD_YOUNG;
    float t=time*2.9f,jump=g.send,drop=g.fall,breath=fsin(t)*(1-walk);
    float rock=walk*fcos(4*stride);
    float h=.555f+.021f*breath+.031f*rock-.146f*g.wind+.245f*jump-.13f*g.dodge-.34f*drop;
    float pitch=.096f*g.wind-.26f*jump-.26f*g.flinch+.65f*drop+.076f*walk*fsin(2*stride);
    auto trunk=heading({.076f*jump-.036f*g.wind,.023f*walk*fsin(2*stride),h},.38f*g.dodge,pitch);
    bulb(trunk,.484f,.208f,.217f,rust,8,true);
    bulb(trunk.move(.19f,0,.033f),.296f,.254f,.282f,copper,8,detail);
    bulb(trunk.move(-.285f,0,-.013f),.215f,.202f,.208f,copper,7,detail);
    for(int s=-1;s<=1;s+=2){
        for(int k=0;k<2;k++){
            // Diagonal pairs in a light trot, then both forefeet reach
            // ahead of the chest while the rear pair drive the leap.
            bool front=k==0;
            Step step(2*stride+((s>0)==front?0:PI),walk);
            V hip=trunk.at(front?.228f:-.283f,s*.159f,0);
            float reach=(front?.296f:-.339f)+step.x+(front?.493f:-.214f)*jump;
            float lift=.15f*step.z+(front?.604f:.125f)*jump;
            V toe={reach,s*(.203f+.08f*g.wind+.131f*drop),lift};
            V ankle=sumV(toe,{-.045f,0,.112f});
            V knee=sumV(blend(hip,ankle,.47f),{front?-.103f:.121f,.043f*s,.014f});
            V heel=sumV(blend(knee,ankle,.54f),{front?.036f:-.125f,0,.014f});
            flute(hip,knee,front?.127f:.144f,.082f,copper,5);
            flute(knee,heel,.086f,.061f,rust,5);
            flute(heel,ankle,.063f,.056f,coal,5);
            if(detail)bulb(heading(knee,0),.087f,.08f,.095f,rust,6,true);
            auto paw=heading(sumV(toe,{.008f,0,.073f}),s*.18f,-jump*.37f);
            bulb(paw,.128f,.087f,.075f,ember,6,detail);
            if(detail)for(int j=-1;j<=1;j++)
                flute(paw.at(.064f,.042f*j,.008f),paw.at(.157f-.015f*fabsf(j),.068f*j,-.041f),.03f,0,gold);
            track.plant(toe);track.light(paw.at(.08f));
        }
    }
    // A curling brush follows the hips with a phase lag. Lift it over the
    // rump instead of swinging through the centre of an adjacent hex.
    V tail=trunk.at(-.389f,0,.051f);
    const int n=detail?12:6;
    for(int i=1;i<=n;i++){
        float f=float(i)/n,a=1.19f*t-2.7f*f;
        V next=trunk.at(-.369f-.482f*fsin(f*1.89f)-.15f*jump*f,
            f*(.294f+.221f*fsin(a)),.04f+.628f*f*f+.11f*f*fcos(a)-.36f*f*drop);
        float width=.075f-.033f*f;
        flute(tail,next,width+.014f,width,i*3<n?rust:coal,detail?7:4);
        tail=next;
    }
    for(int i=-1;i<=1;i++){
        V q=sumV(tail,{-.092f+.071f*i,.164f*i+.05f*fsin(2*t),.275f-.102f*fabsf(i)});
        blade(tail,q,{0,.084f,0},{.091f,0,0},copper,i?ember:gold);
        if(detail&&drop<.4f){
            float u=.5f+.5f*fsin(t*1.83f+i*2.7f);
            V spark=sumV(q,{-.033f-.07f*u,.072f*fsin(i+t),.061f+u*.104f});
            bulb(heading(spark,0),.017f,.015f,.033f*(1-u),ember,4);
        }
    }
    track.light(sumV(tail,{-.05f,0,.127f}));
    float turn=.13f*fsin(.69f*t)*(1-walk)-.35f*g.flinch;
    V neck=trunk.at(.235f,0,.109f);
    auto faceFrame=heading(trunk.at(.405f+.09f*jump,0,.283f+.027f*breath-.073f*g.brace),
                           turn,-.18f-(track.phase==WILD_RELEASE?.34f:0)+.15f*jump+.56f*drop-.28f*g.flinch);
    flute(neck,faceFrame.p,.224f,.184f,copper,8);
    // Flame-shaped mane in overlapping locks.
    for(int s=-1;s<=1;s+=2){
        for(int j=0;j<4;j++){
            float x=.319f-.114f*j;
            blade(trunk.at(x,s*.093f,.115f),trunk.at(x-.228f,s*(.37f-.038f*j),.238f+.064f*j),
                  {.071f,s*.074f,0},{0,0,.09f},rust,j==3?ember:copper);
        }
    }
    auto &f=faceFrame;
    crest(track,f,t);
    bulb(f,.213f,.221f,.207f,pup?cream:copper,9,true);
    bulb(f.move(.105f,0,-.059f),.172f,.151f,.104f,cream,7,detail);
    bulb(f.move(.251f,0,-.033f),.056f,.077f,.042f,coal,6,detail);
    for(int s=-1;s<=1;s+=2){
        float twitch=(pup?.11f:.027f)*fsin(1.42f*t+s);
        V tip=f.at(-.133f,s*(.284f+twitch),(pup?.496f:.409f)-.15f*g.brace);
        blade(f.at(.021f,s*.108f,.041f),tip,mul(f.y,.098f),mul(f.x,.093f),rust,coal,.33f);
        blade(f.at(.052f,s*.114f,.11f),offset(tip,f.x,.016f),mul(f.y,.068f),mul(f.x,.065f),copper,ember,.25f);
        blade(f.at(.185f,s*.069f,-.044f),f.at(-.114f,s*.342f,-.105f),mul(f.z,.083f),mul(f.y,.074f),cream,cream);
        blade(f.at(.206f,s*.036f,.009f),f.at(.003f,s*.259f,.122f),mul(f.z,.071f),mul(f.y,.063f),coal,coal);
        auto eye=f.move(.178f,s*.13f,.051f);
        eye.x=unitV(sumV(f.x,mul(f.y,.43f*s)),1);
        eye.y=crossV(eye.z,eye.x);
        bulb(eye,.037f,.052f,.036f,gold,7,detail);
        if(detail){
            bulb(eye.move(.031f,0,.005f),.01f,.014f,.029f,coal,7,true);
            bulb(eye.move(.038f,.008f,.016f),.009f,.009f,.009f,lamp|0xffffff);
            for(int j=0;j<3;j++)
                flute(f.at(.215f,s*.064f,-.066f-.019f*j),f.at(.012f,s*.369f,-.024f-.052f*j),.005f,0,cream);
        }
    }
    blade(f.at(.214f,0,.016f),f.at(-.061f,0,.267f),mul(f.y,.054f),mul(f.z,.087f),gold,ember);
    if(detail)for(int s=-1;s<=1;s+=2){
        flute(f.at(.261f,0,-.071f),f.at(.246f,.071f*s,-.106f),.01f,.005f,coal);
        blade(f.at(.153f,s*.041f,.12f),f.at(-.038f,s*.159f,.198f),
              mul(f.y,.025f),mul(f.z,.041f),rust,coal);
    }
    emitter=f.at(.276f,0,-.037f);
}

static void shellback(Track &track,float time,float walk,float stride,const Gesture &g,bool detail){
    float t=time*1.72f,drop=g.fall,push=g.send;
    float sway=.052f*walk*fsin(2*stride);
    auto trunk=heading({-.07f+.105f*push,sway+.12f*drop,
        .408f+.016f*fsin(t)+.031f*walk*fcos(4*stride)-.088f*g.wind-.069f*push-.18f*drop},
        -.155f*g.dodge,.14f*push-.15f*g.flinch);
    float tilt=sway*1.6f+.24f*g.dodge+1.25f*drop;
    trunk.y=sumV(mul(trunk.y,fcos(tilt)),mul(trunk.z,fsin(tilt)));
    trunk.z=unitV(crossV(trunk.x,trunk.y),1);
    bulb(trunk,.594f,.427f,.237f,sea,8,true);
    for(int s=-1;s<=1;s+=2){
        for(int j=-1;j<=1;j++){
            // Alternating tripods. A planted middle leg bears the load
            // against two raised joints on the same side.
            Step step(2*stride+((s>0)==(j==0)?PI:0),walk);
            V hip=trunk.at(.306f*j,s*.264f,0);
            V knee=trunk.at(.441f*j+step.x*.52f,s*(j?.476f:.584f),.018f+.085f*step.z);
            V foot={-.034f+.462f*j+step.x+.061f*push,s*(j?.532f:.655f),.109f*step.z};
            V ankle=sumV(foot,{-.048f,-s*.032f,.104f});
            flute(hip,knee,.127f,.106f,deep,5);
            flute(knee,ankle,.105f,.048f,jade,5);
            bulb(heading(knee,0),.121f,.115f,.114f,sea,6,detail);
            blade(knee,sumV(knee,{-.026f,s*.159f,.089f}),{.08f,0,0},{0,0,.063f},jade,mint);
            flute(ankle,sumV(foot,{.093f,s*.043f,0}),.073f,0,ivory,5);
            track.plant(foot);
        }
    }
    // A continuous dome beneath three overlapping rows of scutes. Ridges
    // and seams follow the curvature even when the animal rolls over.
    const Section dome[]={{-.06f,.548f,.461f,deep},{.11f,.614f,.529f,jade},
        {.244f,.592f,.503f,deep},{.531f,.461f,.406f,deep},{.717f,.282f,.214f,deep},{.789f,.093f,.079f,deep}};
    loft(trunk,dome,detail?12:8);
    auto at=[&](float a,float h,float r=1.f){
        return trunk.at(.62f*r*fcos(h)*fcos(a),.535f*r*fcos(h)*fsin(a),.111f+.704f*r*fsin(h));
    };
    for(int i=0;i<8;i++){
        float a=i*PI/4;
        for(int k=0;k<3;k++){
            float h=.012f+.482f*k,span=.386f;
            V p=at(a,h+.222f,1.116f),u=at(a-span,h,1.022f),v=at(a+span,h,1.022f);
            V l=at(a-span,h+.46f,1.022f),r=at(a+span,h+.46f,1.022f);
            face(u,v,p,shell);face(l,r,p,deep);face(u,l,p,deep);face(v,r,p,deep);
            face(u,v,at(a,h+.097f,1.087f),k==1?mint:track.form==WILD_YOUNG?ivory:jade);
            if(detail)for(int s=-1;s<=1;s+=2)
                face(p,at(a+span*s,h+.11f,1.047f),at(a+span*s,h+.16f,1.047f),sea);
        }
    }
    carapace(track,trunk,t);
    for(int j=-1;j<=1;j++){
        V tip=trunk.at(.24f*j-.091f,0,.977f-.122f*fabsf(j));
        blade(trunk.at(.21f*j,0,.591f),tip,mul(trunk.x,.152f),mul(trunk.y,.117f),shell,jade);
        if(!j)track.light(tip);
    }
    auto f=heading(trunk.at(.555f+.077f*push-.093f*g.brace,0,.109f+.021f*fsin(t)-.043f*g.wind),
        .068f*fcos(t),-.24f+.21f*push-.27f*g.flinch+.24f*drop);
    bulb(f,.244f,.294f,.204f,jade,8,true);
    bulb(f.move(.126f,0,-.076f),.162f,.214f,.119f,deep,8,detail);
    for(int s=-1;s<=1;s+=2){
        blade(f.at(.073f,s*.123f,-.076f),f.at(.378f,s*.108f,.012f),
            mul(f.y,.108f),mul(f.z,.104f),sea,ivory);
        auto eye=f.move(.178f,s*.173f,.065f);
        bulb(eye,.101f,.092f,.085f,deep,6,detail);
        bulb(eye.move(.065f,s*.025f,.016f),.054f,.055f,.054f,gold,6,detail);
        if(detail){
            bulb(eye.move(.112f,s*.043f,.022f),.014f,.012f,.024f,coal);
            for(int j=0;j<3;j++)
                bulb(f.move(.229f-.021f*j,s*(.041f+.034f*j),.078f+.019f*j),
                     .019f,.019f,.021f,mint,5);
        }
        V joint=f.at(.029f,s*.371f,.162f),tip=f.at(.158f,s*.445f,.274f+.063f*fsin(2*t+s));
        flute(f.at(0,s*.188f,0),joint,.047f,.023f,sea);flute(joint,tip,.023f,.015f,jade);
        bulb(heading(tip,0),.039f,.039f,.057f,mint);
    }
    blade(f.at(.21f,0,.114f),f.at(-.08f,0,.311f),mul(f.y,.132f),mul(f.z,.069f),mint,jade);
    emitter=f.at(.377f,0,0);
}

static void needlebloom(Track &track,float time,float walk,float stride,const Gesture &g,bool detail,bool solar=false){
    const Color velvet=solar?wool|0xa35620:wildlife::velvet;
    const Color iris=solar?wool|0xffa927:wildlife::iris;
    const Color nectar=solar?lamp|0xffe985:wildlife::nectar;
    float t=2.24f*time,drop=g.fall,open=fsin(t),whip=g.type==CONTACT?g.send:0;
    float pulse=(g.type==PULSE||g.type==FOCUSED)?g.send:0,sway=.059f*fcos(.72f*t)+.079f*walk*fsin(2*stride);
    V bulbBase={0,0,.351f+.03f*open+.031f*walk*fcos(4*stride)-.187f*drop};
    bulb(heading(bulbBase,0),.199f,.192f,.258f,vine,7,true);
    for(int i=0;i<6;i++){
        // Roots peel away in a travelling wave. The long front root forms
        // the base of the lash during contact.
        float a=i*PI/3;
        Step step(2*stride+a,walk);
        V toe={.526f*fcos(a)+step.x,.53f*fsin(a),.176f*step.z};
        V knee={.317f*fcos(a)+.41f*step.x,.31f*fsin(a),.268f+.058f*step.z+.043f*fsin(t+a)-.167f*drop};
        V curl={.407f*fcos(a)+step.x,.442f*fsin(a),toe.z+.056f};
        if(!i){
            knee.z+=.276f*whip;curl.z+=.432f*whip;toe.z+=.523f*whip;
            emitter=toe;
        }
        flute(bulbBase,knee,.103f,.074f,leaf,5);
        flute(knee,curl,.084f,.056f,vine,5);
        flute(curl,toe,.063f,.009f,velvet);
        track.plant(toe);
        V tip=sumV(knee,{.187f*fcos(a),.187f*fsin(a),.228f+.069f*fcos(t+a)});
        blade(knee,tip,{.088f*fsin(a),-.088f*fcos(a),0},{0,0,.091f},leaf,iris);
    }
    V crown={.118f+.085f*open+.135f*pulse-.188f*g.wind-.264f*g.flinch,
             sway+.273f*g.dodge+.385f*drop,1.081f+.048f*open-.157f*g.wind-.136f*g.brace-.684f*drop};
    V bend=blend(bulbBase,crown,.51f);
    bend.x-=.164f+.148f*whip;
    flute(bulbBase,bend,.129f,.105f,leaf,7);
    flute(bend,crown,.11f,.137f,vine,7);
    for(int s=-1;s<=1;s+=2)
        blade(bend,sumV(bend,{-.152f,.344f*s,.273f+.071f*s*open}),{.099f,0,0},{0,0,.074f},vine,leaf);
    // Outer staves fold forward as the seed head draws in. The shorter
    // inner petals open on release and the gold centre tilts to the target.
    auto f=heading(crown,.17f*fcos(.77f*t)+.86f*drop,-.89f-.109f*open+.82f*pulse-.31f*g.flinch+1.17f*drop);
    flower(track,f,t,solar);
    if(solar)for(int i=0;i<5;i++){
        const float a=PI*.4f*i+.5f*t,u=fcos(a),v=fsin(a);
        V h=f.at(.02f,.36f*u,.36f*v),tip=f.at(.1f,.77f*u,.77f*v);
        blade(h,tip,mul(sub(mul(f.y,v),mul(f.z,u)),.09f),mul(f.x,.06f),iris,nectar);
        bulb(heading(tip,0),.052f,.052f,.052f,nectar,5);
    }
    for(int i=0;i<10;i++){
        float a=PI*.2f*i+.121f*fsin(t);
        for(int j=0;j<2;j++){
            float u=fcos(a),v=fsin(a),wave=fsin(t+2*a);
            float reach=(track.form==WILD_YOUNG?.72f:solar?.81f:1.f)*(j?.438f:.658f)+.048f*wave-.15f*g.wind+.067f*pulse-.215f*drop;
            float axial=(track.form==WILD_YOUNG?.224f:0)+(j?.231f:-.106f)+.066f*open+.295f*g.wind-.136f*pulse+.252f*drop;
            V root=f.at(-.12f+.118f*j,.092f*u,.092f*v);
            V tip=f.at(axial,reach*u,reach*v);
            V width=mul(sub(mul(f.y,v),mul(f.z,u)),j?.077f:.118f);
            blade(root,tip,width,mul(f.x,.093f),j?velvet:vine,j?nectar:iris,.38f);
            if(!j&&detail)
                flute(blend(root,tip,.72f),offset(tip,sub(tip,root),.089f),.034f,0,nectar,5);
        }
        if(i%3==0)track.light(f.at(.15f,.297f*fcos(a),.297f*fsin(a)));
    }
    if(detail)for(int i=0;i<5;i++){
        float a=i*PI*.4f+.147f*fsin(t);
        V filament=f.at(.272f,.218f*fcos(a),.218f*fsin(a));
        flute(f.at(.086f,.117f*fcos(a),.117f*fsin(a)),filament,.015f,.009f,ivory);
        bulb(heading(filament,0),.021f,.021f,.029f,gold,6);
    }
    bulb(f,.152f,.238f,.238f,velvet,8,true);
    bulb(f.move(.092f,0,0),.138f,.168f,.168f,gold,9,true);
    if(detail)for(int j=0;j<12;j++){
        float a=j*PI/6;
        bulb(f.move(.179f,.124f*fcos(a),.124f*fsin(a)),.044f,.042f,.042f,ember,5);
    }
    auto centre=f.move(.236f,0,0);
    bulb(centre,.038f,.072f,.072f,lamp|0xfffbc3,7,detail);
    track.light(centre.p);
    if(g.type!=CONTACT)emitter=centre.p;
}
static void model(Track &track,int species,int id,float time,bool detail,float walk,float stride,const Gesture &g){
    track.form=int(readGame(UNIT,id,WILD_FORM));
    track.phase=int(readGame(UNIT,id,WILD_PHASE));
    if(track.phase<0)track.phase=WILD_IDLE;
    const float pace=track.form==WILD_YOUNG?1.35f:track.form==WILD_ELDER?.78f:1;
    float phase=studio?.1f:time*pace+id*3.47f;
    if(!studio){
        track.scale=modelScale=track.form==WILD_YOUNG?.725f:track.form==WILD_ELDER?1.16f:1;
        stride/=track.scale;
    }
    track.vitality=(1-g.fall)*(.91f+.08f*fsin(phase*6));
    if(species==SPARKPAW)sparkpaw(track,phase,walk,stride,g,detail);
    if(species==SHELLBACK)shellback(track,phase,walk,stride,g,detail);
    if(species==NEEDLEBLOOM||species==SUNCROWN)needlebloom(track,phase,walk,stride,g,detail,species==SUNCROWN);
    emitter=mul(emitter,track.scale);
    modelScale=1;
}
} // namespace wildlife

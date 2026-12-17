// A small, oriented enclosure. Half-extents in the local rig.
static void block(const Frame &f,float w,float d,float h,Color c){
    V a[4],b[4];
    for(int i=0;i<4;i++){
        float x=(i==0||i==3)?-w:w,y=i<2?-d:d;
        a[i]=f.at(x,y,-h);b[i]=f.at(x,y,h);
    }
    for(int i=0;i<4;i++){
        int j=(i+1)%4;
        panel(a[i],a[j],b[j],b[i],c);
    }
    panel(a[0],a[1],a[2],a[3],c);
    panel(b[0],b[1],b[2],b[3],c);
}
// Sewn patches along folded fabric, visible seams on the close model.
static void patch(const Frame &f,float w,float h,bool detail,Color cloth=tape){
    auto p=[&](float x,float z){return f.at(0,w*x,h*z+w*.23f*x);};
    panel(p(-1,-1),p(1,-.9f),p(.91f,1),p(-1,1),cloth);
    if(detail)for(int j=0;j<4;j++){
        float x=j*.45f-.72f;
        flute(p(x,.88f),p(x+.14f,1.14f),.0025f,.0025f,seam);
        flute(p(x,-.86f),p(x+.16f,-1.1f),.0025f,.0025f,seam);
    }
}
static void scuff(const Frame &f,const GearPart &piece,bool detail){
    if(!piece.damaged())return;
    // A flaking gash with a pale rim, dark centre and a branching split.
    V a=f.at(.002f,-.038f,.028f),b=f.at(.002f,-.011f,-.004f),
      c=f.at(.002f,.002f,.006f),d=f.at(.002f,.031f,-.021f);
    float r=piece.broken()?.008f:.004f;
    face(a,b,f.at(.001f,-.027f,.008f),tape);
    flute(a,b,.001f,r,oil);
    flute(b,c,r,.004f,oil);
    flute(c,d,.004f,.001f,oil);
    if(detail&&piece.battered())flute(b,f.at(.002f,-.015f,-.03f),r*.77f,.001f,oil);
    if(piece.broken()){
        face(c,d,f.at(.002f,.034f,.009f),oil);
        face(b,c,f.at(.002f,-.009f,.016f),iron);
    }
}
#include "sewing.inc"
#include "tailoring.inc"
static void leg(V hip,V ankle,int s,float turn,const Livery &l){
    const auto &suit=l.kit.suit;
    bool dressed=suit.worn();
    const Color fabric=dressed?l.cloth:wool|0x504745;
    auto f=heading(ankle,s*turn);
    const Section boot[]={
        {-.078f,.121f,.066f,seam,.04f},{-.052f,.122f,.067f,oil,.04f},
        {-.018f,.108f,.062f,dressed?l.pad:black,.043f,0,-.013f},
        {.042f,.066f,.061f,rubber,0,0,-.013f}};
    loft(f,boot,l.detail?8:6);
    // Keep knee flexion and planted feet through strides, turns and recoil.
    V d=sub(hip,ankle),dir=unitV(d,1);
    V toe={fcos(turn),s*fsin(turn),0};
    float bend=.364f*.364f-.25f*dot(d,d);
    V knee=sumV(blend(ankle,hip,.5f),unitV(offset(toe,dir,-dot(dir,toe)),fsqrt(bend>.0008f?bend:.0008f)));
    auto shin=axis(ankle,knee),thigh=axis(knee,hip);
    const Section calf[]={
        {0,.051f,.054f,black},{.065f,.069f,.065f,black},
        {.084f,.072f,.067f,dressed?l.stripe:tape},{.118f,.062f,.059f,fabric},
        {.212f,.083f,.076f,fabric,-.009f},{.31f,.074f,.069f,dressed?l.pad:fabric},
        {.378f,.069f,.068f,black}};
    loft(shin,calf,l.detail?8:4,false);
    const Section pants[]={
        {-.032f,.068f,.063f,black},{.037f,.075f,.076f,fabric},
        {.104f,.084f,.082f,fabric},{.232f,.101f,.096f,fabric},
        {.369f,.093f,.091f,fabric}};
    loft(thigh,pants,l.detail?8:4,false);
    if(suit.finish()>1){
        block(shin.move(.063f,0,.341f),.032f,.058f,.057f,suit.broken()?iron:l.shell);
        if(suit.finish()==3){
            const Section gaiter[]={{.038f,.082f,.08f,rubber},{.119f,.091f,.081f,l.pad},
                {.224f,.095f,.089f,l.shell},{.237f,.089f,.084f,l.stripe}};
            loft(shin,gaiter,l.detail?8:5);
        }
        if(l.detail){
            block(shin.move(.096f,0,.357f),.004f,.041f,.007f,l.pad);
            block(thigh.move(0,s*.081f,.181f),.058f,.032f,.077f,rubber);
            block(thigh.move(0,s*.112f,.221f),.058f,.009f,.017f,l.pad);
        }
    }else if(s<0){
        patch(shin.move(.078f,0,.317f),.054f,.065f,l.detail,wool|0xb29b75);
    }
}
static void jacket(const Frame &f,const Livery &l){
    const auto &piece=l.kit.suit;
    bool rig=piece.worn();
    Color weave=rig?(piece.finish()==1?l.shell:l.cloth):l.rags;
    const Section coat[]={
        {-.496f,.116f,.165f,black},{-.473f,.129f,.172f,black},
        {-.389f,.139f,.182f,weave},{-.312f,.127f,.159f,rig?rubber:strap},
        {-.224f,.121f,.158f,weave},{-.107f,.14f,.197f,weave},
        {-.016f,.123f,.223f,weave},{.038f,.099f,.166f,weave}};
    loft(f,coat,l.detail?10:6,true,true);
    const Section throat[]={{0,.09f,.082f,black},{.14f,.071f,.066f,rubber}};
    loft(f,throat,6);
    if(!rig){
        // Soft high-neck jacket. Contrast the stained canvas with repairs,
        // exposed lining, sun-faded pockets and loose thread at the hem.
        const Section scarf[]={{-.008f,.144f,.161f,l.cloth},{.063f,.121f,.139f,l.cloth,.0f,0,-.044f},
                                {.094f,.109f,.124f,l.pad,-.022f,0,-.036f}};
        loft(f,scarf,8);
        for(int s=-1;s<=1;s+=2){
            V lapel=f.at(.163f,s*.054f,-.141f);
            V high=f.at(.047f,s*.133f,.06f);
            face(lapel,high,f.at(.146f,s*.014f,.008f),l.cloth);
            face(lapel,high,f.at(.099f,s*.135f,-.062f),l.pad);
            for(int j=0;j<3;j++){
                float y=(.025f+j*.047f)*s;
                face(f.at(.136f,y,-.432f),f.at(.111f,y+.044f*s,-.477f),
                     f.at(.131f,y,-.52f-.061f*jitter(23*j+l.id)),weave);
            }
        }
        flute(f.at(.145f,0,-.053f),f.at(.148f,0,-.414f),.007f,.005f,black);
        patch(f.move(.149f,-.097f,-.117f),.053f,.045f,l.detail,wool|0x5c4235);
        patch(f.move(-.142f,.062f,-.225f),.064f,.078f,l.detail,wool|0x695142);
        if(l.detail){
            block(f.move(.123f,.086f,-.185f),.007f,.044f,.058f,wool|0x5c4941);
            block(f.move(.135f,.086f,-.146f),.009f,.046f,.008f,tape);
        }
        return;
    }
    if(!l.pirate){
        if(piece.finish()==1)repairs(f,l);
        if(piece.finish()==3&&!piece.broken())chasedYoke(f,l);
    }
    if(piece.finish()==1)return canvasCoat(f,l);
    if(piece.kind!=CASING)return pressureSuit(f,l);
    // Deep environmental pack with external heat fins and a hose loop.
    const bool worn=piece.battered();
    Color strip=piece.broken()?iron:l.light;
    block(f.move(-.152f,0,-.108f),.073f,.15f,.188f,rubber);
    block(f.move(-.216f,0,-.098f),.035f,.119f,.151f,l.pad);
    block(f.move(-.25f,0,.003f),.004f,.093f,.017f,strip);
    for(int s=-1;s<=1;s+=2){
        block(f.move(-.176f,.14f*s,-.089f),.06f,.032f,.139f,l.shell);
        if(l.detail){
            for(int j=0;j<4;j++)
                block(f.move(-.251f,.052f*s,-.067f-.029f*j),.006f,.034f,.009f,rubber);
            V a=f.at(-.189f,.137f*s,.052f),b=f.at(-.147f,.112f*s,.109f);
            flute(a,b,.016f,.016f,l.stripe,6);
            flute(b,f.at(-.089f,.089f*s,.024f),.016f,.016f,rubber,6);
        }
    }
    // Integrated chest console, ribbed waist and cable ports.
    const Section seal[]={{-.033f,.142f,.15f,oil},{.023f,.147f,.152f,rubber},
                          {.053f,.141f,.144f,l.shell},{.072f,.123f,.126f,l.pad}};
    loft(f,seal,l.detail?10:6);
    block(f.move(.111f,0,-.114f),.044f,.146f,.117f,l.pad);
    block(f.move(.159f,-.053f,-.102f),.014f,.105f,.084f,l.shell);
    block(f.move(.153f,.103f,-.101f),.014f,.057f,.085f,piece.broken()?iron:l.shell);
    block(f.move(.165f,.001f,-.056f),.021f,.108f,.032f,oil);
    block(f.move(.187f,-.037f,-.056f),.004f,.049f,.011f,strip);
    if(l.detail){
        for(int i=0;i<3;i++)block(f.move(.188f,.036f+.022f*i,-.056f),.004f,.006f,.012f,orange);
        for(int i=0;i<3;i++)block(f.move(.143f,0,-.231f-.033f*i),.009f,.106f,.009f,iron);
        block(f.move(.172f,.087f,-.157f),.006f,.038f,.01f,slate);
        block(f.move(.172f,-.129f,-.117f),.007f,.014f,.058f,l.stripe);
        if(worn)patch(f.move(.175f,.091f,-.112f),.041f,.025f,true);
    }
    scuff(f.move(.173f,-.048f,-.128f),piece,l.detail);
}
static void arm(const Frame &f,int s,float upper,float lower,float inward,const Livery &l){
    V joint=f.at(0,.201f*s,0);
    V elbow=offset(joint,sub(f.at(fsin(upper),s*.27f,-fcos(upper)),f.p),.258f);
    V wrist=sumV(elbow,unitV(sub(f.at(fsin(lower),-s*inward,-fcos(lower)),f.p),.218f));
    V palm=offset(wrist,unitV(sub(wrist,elbow),1),.064f);
    auto bicep=axis(elbow,joint),cuff=axis(wrist,elbow);
    bool rig=l.kit.suit.worn();
    Color fabric=rig?(l.kit.suit.finish()==1?l.shell:l.cloth):l.rags;
    const Section sleeve[]={{-.034f,.054f,.054f,black},{.042f,.065f,.068f,fabric},
        {.089f,.081f,.076f,fabric},{.12f,.079f,.074f,rig?l.stripe:l.pad},
        {.19f,.085f,.079f,fabric},{.258f,.078f,.071f,fabric},{.292f,.048f,.045f,fabric}};
    loft(bicep,sleeve,l.detail?8:5);
    const Section lowerArm[]={{-.026f,.042f,.043f,oil},{.037f,.057f,.058f,rubber},
        {.056f,.062f,.063f,rig?l.stripe:tape},{.129f,.073f,.07f,rig?l.pad:fabric},
        {.166f,.068f,.071f,fabric},{.222f,.054f,.058f,black}};
    loft(cuff,lowerArm,l.detail?7:4);
    if(rig&&l.kit.suit.kind!=CASING)shoulderCase(bicep,s,l);
    else if(rig){
        auto &piece=l.kit.suit;
        auto shoulder=bicep.move(0,.022f*s,.199f);
        const Section housing[]={{-.071f,.078f,.08f,rubber},{-.052f,.093f,.089f,l.pad},
            {.045f,.096f,.088f,l.shell},{.094f,.081f,.071f,l.shell},{.111f,.061f,.05f,l.pad}};
        if(!piece.broken()||s<0)loft(shoulder,housing,l.detail?8:5,true,true);
        if(l.detail){
            if(!piece.broken()||s<0){
                block(shoulder.move(0,.083f*s,.013f),.052f,.008f,.042f,l.pad);
                for(int j=0;j<3;j++)
                    block(shoulder.move(-.029f+.029f*j,.092f*s,.011f),.008f,.004f,.023f,l.stripe);
                scuff(shoulder.move(.094f,0,.014f),piece,true);
            }
            block(cuff.move(0,s*.061f,.113f),.044f,.013f,.052f,l.shell);
            block(cuff.move(0,s*.074f,.113f),.031f,.005f,.036f,oil);
            block(cuff.move(0,s*.08f,.106f),.023f,.002f,.01f,piece.broken()?iron:l.light);
        }
    }else{
        patch(bicep.move(.081f,0,s<0?.177f:.065f),.046f,.036f,l.detail,s<0?wool|0x533023:wool|0xb39568);
    }
    palms[s>0]=mul(palm,modelScale);
    auto glove=axis(palm,wrist);
    const Section hand[]={{-.047f,.033f,.027f,black},{-.019f,.051f,.044f,rubber},
                          {.026f,.054f,.042f,rig?l.pad:black},{.079f,.04f,.039f,black}};
    loft(glove,hand,l.detail?6:4,false,true);
    if(l.detail){
        flute(glove.at(.032f,-s*.024f,.046f),glove.at(.046f,-s*.029f,-.02f),.023f,.015f,black);
        for(int i=0;i<4;i++){
            float x=.029f-i*.020f,z=.007f*fabsf(i-1.f);
            V a=glove.at(x,.031f*s,-.018f+z),b=glove.at(x,.023f*s,-.046f+z);
            flute(a,b,.012f,.011f,rig?l.shell:black);
            flute(b,glove.at(x,-.018f*s,-.040f+z),.010f,.008f,black);
        }
    }
}

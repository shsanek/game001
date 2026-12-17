struct Look { Color skin,hair; int style; float turn; bool beard; };
constexpr Look cast[]={
    {0xd48b63,0x4a2d2b,0,-.25f,true},  {0xffc7a2,0x85341d,1,.22f,false},
    {0x9b543e,0x372434,2,-.18f,false},  {0xf5b287,0x415068,3,.32f,false},
    {0xfbc499,0x302138,4,-.23f,false},  {0x995441,0x989893,5,.25f,true},
    {0xb97552,0x51352d,6,-.33f,false},  {0xf5b780,0x9d6943,2,.19f,false},
    {0x924939,0x1d2534,1,-.28f,true},   {0xca8057,0x753431,4,.32f,false},
    {0xffc19b,0x8e7872,0,.26f,false},   {0xe9986d,0x39263e,3,-.25f,true},
    {0xab6346,0xb48461,3,-.21f,false},  {0xf2bc93,0xb7af9e,6,.24f,false},
    {0x8c4c3b,0x3e2e3b,0,.23f,false},   {0xf5b99c,0x943622,2,-.22f,true},
    {0xe2a179,0x514b49,1,.17f,false},   {0xa6604c,0x795141,4,.3f,false},
    {0xeead7a,0x513128,5,-.35f,true},   {0xfcb991,0x292639,6,-.29f,false},
    {0xbd7352,0xd4c0a3,0,.26f,true},    {0xf3b788,0x813e29,3,.23f,false},
    {0x945039,0x271e27,2,-.26f,true},   {0xd48c6a,0xb38765,1,-.28f,false},
    {0xa26448,0x51342b,5,.31f,false},   {0xd0865a,0x7f3625,4,-.23f,false},
    {0xe7a888,0x322d37,6,-.19f,true},   {0xa65e4e,0x9295a3,0,.24f,false}
};
constexpr int castCount=int(sizeof(cast)/sizeof(cast[0]));
static void hair(const Frame &f,const Look &p,bool detail){
    Color c=wool|p.hair;
    if(p.style!=5){
        const Section crown[]={{-.06f,.046f,.084f,c,-.057f},{.048f,.088f,.101f,c,-.02f},
            {.081f,.111f,.103f,c},{.126f,.083f,.076f,c},{.144f,.046f,.042f,c}};
        loft(f,crown,detail?10:6);
    }
    auto lock=[&](float x,float y,float z,float w,float h,float fall=0){
        auto t=f.move(x,y,z);
        const Section curl[]={{-h,w*.26f,w*.37f,c,.0f,fall},{-.23f*h,w,w,c},
                             {.63f*h,.88f*w,.79f*w,c},{h,w*.4f,w*.39f,c}};
        loft(t,curl,detail?6:4);
    };
    if(p.style==0||p.style==3){
        if(p.style==3)block(f.move(.083f,0,.068f),.018f,.082f,.014f,slate);
        for(int i=-2;i<=2;i++)lock(.051f,.029f*i,.103f,.04f,.052f,.047f);
    }else if(p.style==1){
        lock(-.094f,-.044f,.103f,.07f,.059f);
        lock(.077f,.033f,.11f,.058f,.049f,.059f);
        lock(.061f,.084f,.051f,.031f,.076f);
    }else if(p.style==2){
        int n=detail?10:6;
        for(int i=0;i<n;i++){
            float a=2*PI*i/n;
            lock(.072f*fcos(a),.069f*fsin(a),.094f+.024f*jitter(i),.046f,.057f);
        }
        lock(.02f,0,.13f,.061f,.033f);
    }else if(p.style==4){
        for(int s=-1;s<=1;s+=2)lock(.022f,.091f*s,.004f,.041f,.117f,.029f*s);
        lock(.076f,-.029f,.095f,.061f,.056f,-.054f);
        lock(.064f,.061f,.087f,.041f,.052f);
    }else if(p.style==5){
        for(int s=-1;s<=1;s+=2)lock(-.016f,.081f*s,.023f,.024f,.057f);
    }else{
        const Section cap[]={{.058f,.111f,.111f,slate},{.102f,.115f,.108f,slate},
                             {.135f,.082f,.074f,slate},{.145f,.042f,.047f,slate}};
        loft(f,cap,detail?10:6);
        block(f.move(.102f,0,.073f),.046f,.087f,.007f,slate);
    }
}
// Unobstructed face, overhead pressure hood and side-mounted comms. The
// coloured, glazed brow panel is also a target for geometric picking tests.
static void hood(const Frame &f,const Livery &l){
    const auto &part=l.kit.helmet;
    Color light=part.broken()?iron:l.light;
    const Section cap[]={{-.073f,.057f,.095f,oil,-.062f},
        {-.031f,.085f,.112f,l.pad,-.049f},{.046f,.086f,.11f,l.cap,-.051f},
        {.061f,.126f,.118f,rubber,-.004f},{.086f,.134f,.119f,l.pad,-.005f},
        {.132f,.105f,.097f,l.cap,-.012f},{.151f,.068f,.061f,l.cap,-.012f}};
    loft(f,cap,l.detail?12:8);
    for(int s=-1;s<=1;s+=2){
        auto ear=f.move(-.006f,s*.103f,-.002f);
        block(ear,.066f,.024f,.067f,oil);
        if(!part.broken()||s<0)block(ear.move(-.004f,s*.021f,0),.049f,.014f,.056f,l.cap);
        block(ear.move(.012f,.036f*s,.011f),.017f,.005f,.036f,light);
        V a=f.at(.061f,s*.091f,.061f),b=f.at(.071f,s*.086f,-.052f);
        flute(a,b,.017f,.012f,l.pad);
        flute(b,f.at(.048f,s*.066f,-.099f),.013f,.009f,l.cap);
        if(l.detail){
            block(ear.move(.063f,0,.006f),.007f,.019f,.027f,l.stripe);
            for(int j=0;j<3;j++)
                block(ear.move(-.024f,s*.037f,-.032f+.018f*j),.009f,.004f,.004f,slate);
            V line=f.at(-.126f,s*.083f,-.061f);
            flute(ear.p,line,.012f,.012f,oil,6);
            flute(line,f.at(-.114f,s*.067f,-.179f),.012f,.013f,iron,6);
        }
        for(int i=0;i<3;i++){
            float y=s*.031f*i,v=y+s*.031f;
            float x=.145f-.052f*i*i/9,z=.145f-.052f*(i+1)*(i+1)/9;
            panel(f.at(x,y,.059f),f.at(z,v,.059f),f.at(z,v,.1f),f.at(x,y,.1f),pane|0x234c63);
            panel(f.at(x,y,.1f),f.at(z,v,.1f),f.at(z-.034f,v,.112f),f.at(x-.034f,y,.112f),l.cap);
            if(l.detail)flute(f.at(x,y,.059f),f.at(z,v,.059f),.005f,.005f,rubber);
        }
    }
    block(f.move(.143f,0,.084f),.009f,.048f,.019f,oil);
    block(f.move(.153f,0,.084f),.003f,.039f,.009f,light);
    if(l.detail){
        // The small offset paint bars stay with a crew member, like their
        // clothing. Only the helmet carries them, even on a bare jacket.
        for(int i=-1;i<=1;i++)
            block(f.move(-.026f,i*.029f,.151f),.049f,.007f,.003f,
                  i==l.id%3-1&&!part.broken()?l.stripe:l.pad);
        block(f.move(-.116f,0,.085f),.012f,.054f,.013f,l.stripe);
        flute(f.at(.061f,-.112f,-.028f),f.at(.13f,-.051f,-.069f),.005f,.006f,rubber);
        block(f.move(.127f,-.048f,-.068f),.006f,.014f,.008f,iron);
    }
    scuff(f.move(.157f,.031f,.075f),part,l.detail);
}
#include "headgear.inc"
static void head(const Frame &f,const Livery &l){
    const Look &p=cast[l.id%castCount];
    const Color skin=(studio?hide:wool)|p.skin,c=wool|p.hair,ink=hide|0x221b22;
    const float jaw=p.beard?.075f:.065f+.017f*jitter(l.id+3);
    const float brow=.033f+.026f*jitter(l.id+14);
    const Section skull[]={{-.1f,.046f,.036f,skin,.03f},{-.067f,.077f,jaw,skin,.012f},
        {-.024f,.092f,.084f,skin},{.011f,.097f,.088f,skin},
        {.032f,.092f,.089f,skin},{.067f,.098f,.091f,skin},
        {.101f,.081f,.078f,skin},{.124f,.043f,.045f,skin}};
    loft(f,skull,l.detail?12:8,true,true);
    if(p.beard){
        const Section beard[]={{-.115f,.066f,.041f,c,.021f},{-.082f,.083f,.076f,c,.014f},
                               {-.065f,.08f,.079f,c,.01f},{-.037f,.062f,.078f,c,-.006f}};
        loft(f,beard,l.detail?12:6,true,true);
    }
    V nose=f.at(.116f,0,-.026f);
    for(int s=-1;s<=1;s+=2){
        float sy=.036f*s;
        auto at=[&](float x,float y,float z){return f.at(x,y*s,z);};
        V corner=at(.075f,.058f,.01f),inner=at(.098f,.016f,.011f);
        V high=at(.092f,.036f,.019f),low=at(.092f,.036f,.006f);
        V cheek=at(.085f,.05f,-.015f);
        face(cheek,at(.102f,0,.014f),at(.092f,0,-.053f),skin);
        face(cheek,at(.102f,0,.014f),at(.072f,.062f,.023f),skin);
        face(nose,at(.096f,0,.035f),at(.096f,.017f,-.03f),skin);
        face(nose,at(.096f,.017f,-.03f),at(.096f,0,-.034f),skin);
        if(l.detail&&!l.pirate){
            // A tired lower lid and a broken streak of shaft dust on one cheek.
            const Color shade=hide|((p.skin&0xfefefe)>>1);
            face(at(.101f,.017f,.004f),at(.085f,.055f,.006f),at(.094f,.043f,-.006f),shade);
            if(s==(p.turn>0?-1:1)){
                float z=-.019f+.009f*jitter(l.id);
                face(at(.093f,.028f,z),at(.087f,.056f,z+.011f),at(.091f,.041f,z-.005f),shade);
                face(at(.089f,.042f,z-.009f),at(.086f,.056f,z-.002f),at(.087f,.056f,z-.006f),shade);
            }
        }
        panel(inner,high,corner,low,hide|0xe6d7bd);
        flute(at(.103f,.011f,.026f),at(.082f,.054f,brow),p.beard?.006f:.005f,.004f,ink);
        flute(f.at(.095f,sy,.009f),f.at(.095f,sy,.018f),.007f,.007f,ink);
        flute(at(.102f,0,-.054f),at(.083f,.032f,-.051f+.009f*jitter(l.id+13)),.003f,.002f,hide|0x4c2620);
        if(p.beard){
            face(at(.089f,.032f,-.068f),at(.051f,.076f,-.001f),at(.04f,.073f,-.067f),c);
            flute(at(.099f,0,-.047f),at(.084f,.038f,-.06f),.006f,.006f,c);
        }
        if(l.detail){
            flute(inner,high,.002f,.002f,ink);
            flute(high,corner,.002f,.002f,ink);
            flute(at(.102f,.037f,.013f),at(.102f,.036f,.016f),.0014f,.0014f,porcelain);
            flute(at(.105f,.006f,-.031f),at(.098f,.013f,-.031f),.002f,.002f,ink);
            if(l.id==1||l.id==9||l.id==14||l.id==18||l.id==23){
                V a=at(.112f,.013f,.027f),b=at(.098f,.065f,.023f),d=at(.094f,.056f,-.002f),e=at(.109f,.017f,-.004f);
                flute(a,b,.003f,.003f,slate);flute(b,d,.003f,.003f,slate);
                flute(d,e,.003f,.003f,slate);flute(e,a,.003f,.003f,slate);
                flute(a,f.at(.114f,0,.022f),.003f,.003f,slate);
                flute(b,at(.039f,.086f,.021f),.003f,.003f,slate);
            }
        }
        if(!l.kit.helmet.worn())flute(at(.009f,.085f,.013f),at(.013f,.083f,-.038f),.017f,.011f,skin);
    }
    if(l.kit.helmet.worn()){
        if(l.kit.helmet.kind==VISOR)hood(f,l);
        else if(l.kit.helmet.finish()==1)fabricCap(f,l);
        else pressureCap(f,l);
        if(l.post>=RAIDER_MINER)locals::helmet(f,l);
        if(l.detail&&p.style!=5&&l.kit.helmet.finish()<3){
            // A few locks just under the cap keep hair and brow visible.
            for(int i=0;i<3;i++){
                float y=(p.turn<0?1:-1)*(.037f+.016f*i);
                face(f.at(.098f,y-.014f,.065f),f.at(.098f,y+.014f,.065f),
                     f.at(.098f,y,.047f-.014f*jitter(l.id+i)),c);
            }
        }
    }
    else hair(f,p,l.detail);
}

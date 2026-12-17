// Abstract field generators with an unobstructed centre. Local Y/Z form
// the visible design plane both in the studio and on the moving wrist.
static V transducer(const Frame &f,const Livery &l,Color metal,Color glow,Color core){
    const auto &piece=l.kit.module;
    int kind=piece.kind;
    bool humble=piece.finish()==1;
    Color rim=humble?bronze:piece.finish()==3?steel|0xb3a38b:steel|0x8c989c;
    int detail=l.detail?10:6;
    auto arc=[&](float start,float sweep,float radius,float w,Color mat,float x,int n){
        auto point=[&](int i){
            float a=start+sweep*i/n;
            return f.at(x,radius*fcos(a),radius*fsin(a));
        };
        for(int i=1;i<=n;i++)flute(point(i-1),point(i),w,w,mat,3);
    };
    Frame hub={f.p,f.y,f.z,f.x};
    const Section field[]={{-.06f,.049f,.049f,oil},{.023f,.082f,.082f,metal},
        {.038f,.069f,.069f,oil},{.043f,.058f,.058f,glow},{.078f,.025f,.025f,core}};
    loft(hub,field,kind==MOD_PRISM?3:kind==MOD_TICK?4:6);
    switch(kind){
        case MOD_TICK:
            // A rough quadrant and a bent, offset clock hand.
            arc(.085f,4.62f,.147f,.036f,metal,0,detail);
            for(int i=0;i<4;i++){
                float a=i*PI*.5f;
                flute(f.at(.047f,.101f*fcos(a),.101f*fsin(a)),
                      f.at(.038f,.163f*fcos(a),.163f*fsin(a)),.016f,.011f,rim);
            }
            flute(f.at(.069f),f.at(.041f,-.076f,.108f),.018f,.012f,glow);
            break;
        case MOD_COMB:
            block(f.move(-.019f,0,-.076f),.044f,.15f,.043f,metal);
            for(int i=-2;i<=2;i++){
                float z=.111f-.023f*i;
                block(f.move(-.006f,.061f*i,z*.5f-.024f),.024f,.02f,z*.5f+.026f,i%2?rim:metal);
                block(f.move(.023f,.061f*i,z-.033f),.006f,.015f,.027f,glow);
            }
            break;
        case MOD_FORK:
            for(int s=-1;s<=1;s+=2){
                V a=f.at(0,.097f*s,-.073f),b=f.at(.02f,.123f*s,.166f);
                flute(f.at(-.027f,0,-.148f),a,.047f,.041f,metal,5);
                flute(a,b,.037f,.043f,rim,5);
                flute(f.at(.043f,s*.096f,-.061f),f.at(.059f,s*.102f,.147f),.012f,.011f,glow);
            }
            break;
        case MOD_CORE:{
            const Section drums[]={{-.074f,.116f,.116f,oil},{-.016f,.189f,.161f,metal},
                {.039f,.176f,.156f,rim},{.044f,.141f,.127f,oil},
                {.059f,.123f,.114f,glow},{.071f,.098f,.094f,rubber}};
            loft(hub,drums,8,false,true);
            break;
        }
        case MOD_WHIP:
            for(int i=0;i<3;i++){
                float start=2*PI*i/3;
                arc(start,1.63f,.156f,.029f,metal,.008f,detail/2);
                arc(start+.41f,1.63f,.12f,.011f,glow,.052f,detail/2);
                flute(f.at(.008f,.156f*fcos(start),.156f*fsin(start)),f.at(.032f),.041f,.013f,rim);
            }
            break;
        case MOD_GLINT:
            for(int i=0;i<4;i++){
                float a=PI*.5f*i+.24f;
                V q=f.at(0,.176f*fcos(a),.176f*fsin(a));
                flute(f.at(.004f),q,.069f,.021f,metal,5);
                flute(f.at(.059f),q,.036f,.009f,glow);
            }
            break;
        case MOD_RIPPLE:
            for(int s=-1;s<=1;s+=2){
                float a=s<0?.43f:-2.72f;
                arc(a,2.25f,.113f,.022f,glow,.041f,detail/2);
                arc(a,2.25f,.164f,.027f,metal,0,detail/2);
                block(f.move(.003f,.116f*s,0),.029f,.047f,.024f,rim);
            }
            break;
        case MOD_PRISM:
            for(int i=0;i<3;i++){
                float a=PI*.5f+2*PI*i/3,b=a+2*PI/3;
                auto p=[&](float t,float x,float r){return f.at(x,r*fcos(t),r*fsin(t));};
                flute(p(a,0,.196f),p(b,0,.196f),.039f,.032f,metal,4);
                flute(p(a,.034f,.164f),p(b,.034f,.164f),.012f,.009f,glow);
                flute(p(a,.038f,.167f),p(a,.012f,.221f),.026f,.017f,rim);
            }
            break;
        case MOD_TIDE:
            for(int s=-1;s<=1;s+=2){
                float a=s<0?1.86f:-1.28f;
                arc(a,2.54f,.128f,.046f,metal,0,detail/2);
                arc(a,2.54f,.174f,.016f,rim,.026f,detail/2);
                arc(a,2.54f,.125f,.013f,glow,.049f,detail/2);
            }
            break;
        case MOD_NOVA:
            for(int i=0;i<6;i++){
                float a=PI*i/3;
                auto point=[&](float r,float z,float x){return f.at(x,r*fcos(a)-z*fsin(a),r*fsin(a)+z*fcos(a));};
                V tip=point(.18f,.049f,.037f);
                flute(point(.093f,-.013f,0),tip,.053f,.031f,metal,4);
                flute(point(.101f,-.049f,.047f),tip,.022f,.012f,rim);
                flute(point(.072f,.011f,.027f),point(.154f,.054f,.062f),.019f,.009f,glow,3);
            }
            break;
    }
    if(humble)patch(f.move(.06f,.061f,-.039f),.027f,.017f,false);
    if(kind==MOD_NOVA||kind==MOD_WHIP){
        arc(0,2*PI,.079f,.012f,oil,.056f,detail);
        arc(0,2*PI,.068f,.006f,rim,.064f,detail);
    }
    scuff(f.move(.079f,.013f,0),piece,l.detail);
    return f.at(.08f);
}

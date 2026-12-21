// The same colour vocabulary and profile as the item glyphs. Local +X is
// the face of the module, so its luminous centre can drive the effects too.
#include "role-rigs.inc"
constexpr Color energy(int kind){
    if(kind==MOD_FAN)return 0xffb346;
    if(kind==MOD_SHEAR)return 0x55ffdc;
    if(kind==MOD_BEAM)return 0xdf91ff;
    if(kind==MOD_GUARD)return rigs::guard;
    if(kind==MOD_PIKE)return rigs::reach;
    constexpr Color colours[]={0xde8441,0xc89154,0x68abc1,0xcf7243,0x9ca6e3,
                               0xd7b953,0x7cc0a0,0x9c7dc6,0x538bbd,0x7bcede};
    if(kind>=MOD_TICK&&kind<=MOD_NOVA)return colours[kind-MOD_TICK];
    return kind==LENS?0xc465ff:kind==ARC?0xff932d:kind==COIL?0x487cff:0x21e5eb;
}
#include "transducers.inc"
static V module(const Frame &hand,const Livery &l,float narrow=0){
    const auto &piece=l.kit.module;
    if(!piece.worn())return hand.p;
    const int kind=piece.kind;
    bool live=!piece.broken()&&(l.kit.charged||piece.contact());
    Color light=live?lamp|energy(kind):iron;
    Color shell=finish(piece,false);
    Color inset=steel|(kind==ARC?0x8c4a26:kind==LENS?0x634580:kind==DUPLEX?0x215369:
                       kind==COIL?0x365093:0x313d49);
    Color core=live?lamp|0xa9d2d3:oil;
    auto f=hand.move(.137f,0,0);
    block(hand.move(.056f,0,0),.059f,.032f,.042f,oil);
    block(hand.move(.085f,0,0),.019f,.053f,.059f,inset);
    if(kind==MOD_GUARD)return rigs::shield(f,piece,l.detail);
    if(kind==MOD_PIKE)return rigs::vane(f,piece);
    if(kind>=MOD_FAN && kind<=MOD_BEAM){
        const bool heavy=kind==MOD_SHEAR;
        const Color edge=kind==MOD_BEAM?porcelain:shell;
        const float reach=heavy?.34f:.225f;
        block(f.move(-.04f,0,.052f),.177f,.109f,.068f,slate);
        block(f.move(-.12f,0,.04f),.073f,.135f,.069f,edge);
        block(f.move(.02f,0,.12f),.086f,.032f,.012f,light);
        if(heavy)block(f.move(.048f,0,-.073f),.133f,.069f,.059f,iron);
        const int leaves=heavy?2:kind==MOD_BEAM?5:3;
        for(int i=0;i<leaves;i++){
            const float s=2.f*i/(leaves-1)-1;
            const float width=heavy?.082f:.205f-.09f*narrow;
            V root=f.at(.036f,s*.067f,.05f),tip=f.at(reach-.044f*s*s,s*width,.077f+.044f*s*s);
            flute(root,tip,.074f,heavy?.078f:.047f,edge,6);
            flute(blend(root,tip,.84f),tip,heavy?.082f:.056f,heavy?.083f:.051f,light,6);
            flute(tip,offset(tip,f.x,.026f),.042f,.025f,core,6);
        }
        return f.at(reach,0,.072f);
    }
    if(kind>=MOD_TICK)return transducer(f,l,shell,light,core);
    int n=l.detail?12:8;
    if(kind==LENS){
        // Raised concentric glass and a floating amethyst focus.
        Frame optic={f.p,f.y,f.z,f.x};
        const Section lens[]={{-.067f,.078f,.078f,oil},{-.034f,.156f,.156f,inset},
             {0,.169f,.169f,shell},{.039f,.149f,.149f,inset},{.043f,.126f,.126f,light},
             {.013f,.103f,.103f,oil},{.056f,.068f,.068f,light},{.081f,.026f,.026f,core}};
        loft(optic,lens,n,true,true);
        if(l.detail)for(int j=0;j<4;j++){
            float t=PI*.5f*j;
            V p=offset(mul(f.y,fcos(t)),f.z,fsin(t));
            flute(offset(f.at(-.02f),p,.17f),offset(f.at(.042f),p,.154f),.019f,.014f,shell);
        }
    }else if(kind==COIL){
        // A stepped fan. The arch is legible both head-on and from above.
        block(f.move(-.006f,.084f,0),.049f,.052f,.129f,inset);
        block(f.move(.035f,.1f,0),.012f,.02f,.106f,shell);
        for(int i=0;i<3;i++){
            int steps=l.detail?9:5;
            V prev{};
            for(int j=0;j<=steps;j++){
                float a=j*PI/steps;
                V q=f.at(.056f*i+.024f*fsin(a),.066f-.047f*i-.083f*fsin(a),
                         (.067f+.034f*i)*fcos(a));
                if(j)flute(prev,q,.026f,.026f,!i?shell:i==1?(live?lamp|0x3656c4:iron):light);
                prev=q;
            }
        }
        flute(f.at(.033f,.084f,0),f.at(.114f,.041f,0),.032f,.012f,core);
    }else{
        for(int s=-1;s<=1;s+=2){
            float d=kind==ARC?.145f:.115f;
            V low=f.at(-.031f,d*s,-.035f),high=f.at(.042f,d*s,.046f);
            V top=f.at(.03f,.043f*s,.158f),bottom=f.at(.0f,.043f*s,-.147f);
            if(kind==DUPLEX){
                // Squared twin brackets enclosing a suspended diamond.
                block(f.move(0,.108f*s,0),.061f,.032f,.127f,inset);
                for(int j=-1;j<=1;j+=2){
                    block(f.move(.004f,.081f*s,.116f*j),.065f,.06f,.035f,shell);
                    block(f.move(.072f,.069f*s,.116f*j),.006f,.038f,.014f,light);
                }
                block(f.move(.062f,.109f*s,0),.008f,.009f,.084f,light);
                if(l.detail)block(f.move(.002f,.142f*s,0),.031f,.005f,.063f,light);
            }else{
                // Two broken arcs wrapped around a crooked bridge.
                flute(bottom,low,.047f,.045f,inset);
                flute(low,high,.046f,.055f,shell);
                flute(high,top,.056f,.03f,inset);
                flute(low,top,.017f,.016f,light);
                flute(bottom,f.at(.02f,0,-.119f),.038f,.025f,shell);
            }
            flute(f.at(-.041f),low,.032f,.029f,oil);
        }
        if(kind==DUPLEX){
            // The rails are still usable for contact without a battery.
            // Their central charge indicator goes dark independently.
            Color charge=l.kit.charged?light:iron;
            flute(f.at(0,0,-.094f),f.at(.048f),.007f,.068f,charge);
            flute(f.at(.048f),f.at(.069f,0,.096f),.068f,0,charge);
            flute(f.at(.084f),f.at(.129f),.031f,0,l.kit.charged?core:oil);
        }else{
            V a=f.at(.054f,.038f,.148f),b=f.at(.061f,-.043f,0),
              c=f.at(.06f,.046f,.031f),d=f.at(.041f,-.028f,-.128f);
            flute(a,b,.013f,.033f,light);flute(b,c,.025f,.025f,core);flute(c,d,.033f,0,light);
        }
    }
    if(piece.damaged())scuff(f.move(.078f,.077f,.113f),piece,l.detail);
    return kind==COIL?f.at(.134f,-.109f,0):f.at(.071f);
}

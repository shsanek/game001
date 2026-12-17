// Sewn to the coat rather than projected onto the portrait. The same
// patches survive recruitment, posing, changes of helmet and full repair.
static void repairs(const Frame& f,const Livery& l){
    const int key=l.id%4;
    constexpr Color muffler[]={0xa34731,0x366474,0x94713e,0x724054};
    const Color dye=wool|muffler[key],cotton=wool|0xe6c294;
    const bool quilt=l.kit.suit.kind==SUIT_3;
    const float h=quilt?.041f:.017f;
    const Section scarf[]={{h-.058f,.148f,.179f,black,0,0,-.021f},
        {h-.029f,.177f,.181f,dye,0,0,-.019f,.029f},
        {h-.018f,.174f,.18f,l.pad,0,0,-.023f,.028f},
        {h+.018f,.162f,.173f,dye,0,0,-.032f,-.015f},
        {h+.031f,.132f,.162f,l.pad,0,0,-.033f,-.015f}};
    loft(f,scarf,l.detail?10:6);
    auto cloth=[&](float a,float b,float q=0.f){
        float v=.089f+.059f*a;
        return f.at((quilt?.166f:.148f)-.091f*v+q,v,-.093f+.043f*b+.012f*a);
    };
    Color patch=key==1?wool|0xb35e38:tape;
    panel(cloth(-1,-1),cloth(.92f,-1),cloth(1,.94f),cloth(-.9f,1),patch);
    if(!l.detail)return;
    for(int i=-1;i<=1;i+=2){
        for(int j=0;j<4;j++){
            float a=j*.45f-.71f;
            panel(cloth(a,.78f*i,.002f),cloth(a+.104f,.78f*i,.002f),
                  cloth(a+.193f,1.19f*i,.002f),cloth(a+.084f,1.19f*i,.002f),seam);
        }
        // Re-cut shoulder yokes in a different weave.
        V a=f.at(.073f,.177f*i,.016f),b=f.at(.149f,.107f*i,-.023f);
        V c=f.at(.14f,.131f*i,-.067f),d=f.at(.036f,.203f*i,-.071f);
        panel(a,b,c,d,i>0?l.pad:dye);
        flute(d,c,.006f,.005f,i>0?tape:l.pad);
    }
    for(int j=0;j<3;j++){
        float a=j*.49f-.46f;
        flute(cloth(a-.11f,-.31f,.004f),cloth(a+.09f,.37f,.004f),.003f,.004f,cotton);
    }
    // A brass buckle closes the scarf to one side of the wind flap.
    block(f.move(.154f,-.078f,h-.025f),.019f,.024f,.027f,black);
    block(f.move(.17f,-.078f,h-.023f),.009f,.018f,.021f,bronze);
    block(f.move(.18f,-.078f,h-.023f),.002f,.007f,.013f,dye);
}
static void chasedYoke(const Frame& f,const Livery& l){
    Color edge=l.kit.suit.battered()?iron:thread;
    for(int s=-1;s<=1;s+=2){
        auto at=[&](float x,float y,float z){return f.at(x,y*s,z);};
        V a=at(.116f,.189f,.009f),b=at(.176f,.104f,-.011f),c=at(.201f,.012f,-.086f);
        V d=at(.193f,.079f,-.027f);
        face(a,b,d,bronze);
        face(a,d,c,edge);
        flute(a,b,.006f,.008f,edge);
        flute(b,c,.006f,.009f,edge);
        if(l.detail)flute(at(.123f,.177f,-.024f),at(.203f,.027f,-.112f),.004f,.003f,l.stripe);
    }
    if(l.detail)rose(f.at(.213f,0,-.094f),mul(f.y,.033f),mul(f.z,.059f),mul(f.x,.011f),edge,true);
}

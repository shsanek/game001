// Roofing over two widely spaced rafters. Missing slats reveal the drain.
static void leanTo(float x,float y,float z,float width,float depth,Color cloth,unsigned key){
    constexpr int n=11;
    for(int i=0;i<n;i++){
        float l=x+width*(float(i)/n-.5f),r=l+width/n;
        float sag=.16f*fsin(PI*i/n);
        float end=z-.27f*depth-sag;
        float next=z-.27f*depth-.16f*fsin(PI*(i+1)/n);
        Color tint=hash(key+3*i)%7?cloth:0x715242;
        quad({l,y,z},{r,y,z},{r,y+depth,next},{l,y+depth,end},tint);
        if(i%3==0)rod({l,y,z+.04f},{l,y+depth,end+.04f},.018f,dark,4);
        float drop=.13f+.116f*jitter(key+i);
        quad({l,y+depth,end},{r,y+depth,next},{r,y+depth,next-drop},{l,y+depth,end-drop},tint);
    }
    for(int s=-1;s<=1;s+=2){
        float u=x+width*.47f*s;
        rod({u,y+depth,.02f},{u,y+depth,z-.256f*depth},.033f,steel,4);
        rod({u,y,z-.66f},{u,y+depth,z-.256f*depth},.037f,rim,4);
    }
}
static void cable(V a,V b,float sag,float thickness,Color c,int lights=0){
    V prev=a;
    for(int j=1;j<=16;j++){
        float u=j*.0625f;
        V end{a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,a.z+(b.z-a.z)*u-4*sag*u*(1-u)};
        rod(prev,end,thickness,c,4);
        if(lights&&j%lights==1)box(end.x,end.y,end.z-.065f,.06f,.06f,.13f,pollen);
        prev=end;
    }
}
// Pointed steel ribs sweep back into brick piers around a recessed hatch.
static void gate(float x,float y,float z,float w,float h,Color c,bool tall){
    float shoulder=z+h*.64f;
    box(x,y-.14f,z+.31f*h,w*2,.34f,.64f*h,0x151b21);
    for(int s=-1;s<=1;s+=2){
        float u=x+s*w;
        V prev{u,y+.04f,shoulder};
        box(u,y,z+.32f*h,.14f,.38f,h*.69f,slate);
        box(u,y+.2f,z+.31f*h,.045f,.082f,h*.68f,rim);
        for(int i=1;i<=5;i++){
            float t=i*.2f;
            V next{x+s*w*(1-t*t),prev.y,shoulder+h*.36f*(t*1.23f-.23f*t*t)};
            tri(prev,next,{x,y+.04f,shoulder},0x151b21);
            rod(prev,next,.105f,slate,5);
            V inner=prev,tip=next;
            inner.y=tip.y=y+.145f;
            rod(inner,tip,.023f,rim,4);
            prev=next;
        }
        box(u,y+.12f,shoulder,.235f,.49f,.096f,rim);
        box(u,y+.28f,shoulder-.19f,.069f,.073f,.23f,c);
        if(tall){
            box(u,y+.13f,shoulder+.224f,.19f,.24f,.43f,iron);
            cyl(u,y+.13f,shoulder+.65f,.14f,.61f,slate,5,.014f);
        }
        // Open half of a split pressure door, chipped edges.
        box(x+s*w*.61f,y+.077f,z+h*.268f,w*.46f,.11f,h*.54f,steel);
        box(x+s*w*.42f,y+.146f,z+h*.268f,.026f,.036f,h*.53f,rim);
        for(int k=0;k<4;k++)
            box(x+s*w*.65f,y+.14f,z+h*(.07f+.126f*k),w*.31f,.02f,.031f,dark);
    }
    box(x,y+.059f,z+h*.253f,.59f*w,.018f,h*.48f,c);
    box(x,y+.091f,z+h*.48f,w*.69f,.053f,.056f,dark);
    arch(x,y+.063f,z+h*.606f,w*.25f,h*.242f,c);
}
static void entrance(const Place& p,int id,bool lights){
    const bool hall=id==HALL,market=id==MARKET_HALL;
    const unsigned key=hash(p.seed+id*13);
    const int side=(key&1)?1:-1;
    const float x=hall?0:market?side*.73f:side*.31f;
    const float y=hall?2.19f:market?1.86f:1.75f,z=hall?.39f:.16f;
    const float h=hall?1.87f:market?1.48f:1.34f;
    const float w=hall?.57f:market?.5f:.35f;
    Color c=id==HIRE?0x77dcff:hall?0xfeda83:0xfe942f;
    if(lights){
        glow(x,y+.31f,z+.31f*h,1.42f,c,127);
        glow(x,y+.86f,.07f,.74f,c,58);
        return;
    }
    box(x,y-.38f,z+h*.36f,w*2.7f,.63f,h*.76f,dark);
    gate(x,y,z,w,h,c,hall||id==HIRE);
    for(int j=0;j<(hall?6:3);j++){
        float top=z-.08f*j;
        box(x,y+.27f+.166f*j,top-.074f,w*2+.28f+j*.124f,.18f,.144f,0x7d7670);
        if(!(j%2))box(x,y+.364f+.166f*j,top-.017f,w*1.4f,.018f,.02f,rim);
    }
    for(int s=-1;s<=1;s+=2){
        float u=hall?1.14f*s:x+.72f*s;
        if(!market){
            box(u,y-.318f,z+h*.25f,.53f,.72f,h*.63f,iron);
            rod({u,y+.46f,z-.21f},{u,y-.089f,z+.78f*h},.11f,slate,5);
            for(int j=0;j<3;j++)
                box(u+.106f*(j-1),y+.061f,z+.46f*h,.049f,.035f,.46f,c);
        }
        if(!hall)continue;
        float high=2.16f+.48f*jitter(p.seed+s);
        box(u,y-.37f,1.32f,.41f,.59f,2.38f,iron);
        cyl(u,y-.37f,high+.73f,.315f,1.14f,dark,6,.019f);
        for(int j=0;j<3;j++){
            float a=u+.14f*(j-1);
            rod({a,y+.07f,.5f},{a,y+.07f,high+.31f-.3f*fabsf(j-1)},.038f,j==1?rim:steel);
        }
        box(u,y+.074f,1.52f,.59f,.27f,.087f,steel);
        if(p.remote()||s==side)leanTo(u+.44f*s,y-.39f,1.45f,.97f,.92f,coat[p.product],key);
        else arch(u+.45f*s,y-.24f,.52f,.167f,.71f,c);
    }
}
// Corbelled accommodation welded onto an old processing house.
static void walkup(unsigned key,float x,float y,float z,float width,int levels,Color roof){
    for(int i=0;i<levels;i++){
        float h=z+.38f+i*.71f,u=x+.11f*jitter(key+i);
        box(u,y,h,width,1.14f,.73f,(key+i)%3?slate:0x705048);
        box(u,y,h+.31f,width+.13f,1.35f,.078f,i+1==levels?roof:dark);
        int bays=int(width/.267f);
        for(int j=0;j<bays;j++){
            float a=u+width*((j+.5f)/bays-.5f);
            box(a,y+.58f,h,.174f,.035f,.358f,iron);
            Color glass=hash(key+j+13*i)%5<2?0xfe9b40:0x1d2630;
            box(a,y+.608f,h+.053f,.115f,.027f,.18f,glass);
            if(glass==0x1d2630&&hash(key+23*j+5*i)%3==0){
                rod({a-.094f,y+.635f,h-.09f},{a+.103f,y+.635f,h+.154f},.035f,0x986047,4);
                rod({a+.087f,y+.641f,h-.073f},{a-.081f,y+.641f,h+.092f},.027f,steel,4);
            }
        }
        if((key+i)&1){
            box(u,y+.75f,h-.28f,width,.48f,.09f,dark);
            box(u,y+.96f,h-.11f,width,.045f,.043f,rim);
            for(int j=0;j<4;j++)box(u+width*(j/3.f-.5f),y+.96f,h-.194f,.029f,.034f,.19f,steel);
        }
    }
}
static void cargo(float x,float y,float z,float width,Color coat,float angle=0){
    box(x,y,z+.22f,width,.54f,.43f,coat,angle);
    for(int i=-2;i<=2;i++){
        float u=width*.201f*i;
        box(x+u*fcos(angle),y+u*fsin(angle),z+.22f,.038f,.584f,.466f,i%2?steel:dark,angle);
    }
    box(x-.29f*fsin(angle),y+.29f*fcos(angle),z+.29f,.184f,.029f,.091f,ivory,angle);
}

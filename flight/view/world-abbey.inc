// Ruined pointed arcade, made of separate voussoirs. A procession of ribs
// continues down each buttress and reappears on the broken wall stumps.
static void arch(float x,float span,float sill,float w,float depth,int n,Color c){
    for(int sign=-1;sign<=1;sign+=2){
        V last[4]{};
        for(int i=0;i<=n;i++){
            float u=float(i)/7.f,a=u*1.22f;
            V next[4];
            for(int j=0;j<4;j++){
                float r=span*1.52f+(j<2?w:0);
                next[j]={x+sign*(r*fcos(a)-.52f*span),depth*(j&1?.5f:-.5f),sill+r*fsin(a)};
            }
            if(i){
                Color face=mix(c,0x9a958b,.19f+.23f*jitter(i+28));
                quad(last[0],last[1],next[1],next[0],c);
                quad(last[2],last[3],next[3],next[2],c);
                quad(last[0],last[2],next[2],next[0],face);
                quad(last[1],last[3],next[3],next[1],face);
                if(i==n)quad(next[0],next[1],next[3],next[2],face);
            }
            for(int j=0;j<4;j++)last[j]=next[j];
        }
    }
}
static void pier(float x,float h,bool pinnacle,unsigned key){
    constexpr Color masonry=0x5b534b,slate=0x323134;
    box(x,0,-.17f,.87f,.95f,.65f,slate);
    box(x,0,h*.5f,.52f,.61f,h,masonry);
    for(int side=-1;side<=1;side+=2){
        box(x,side*.37f,h*.45f,.3f,.21f,h*.9f,slate);
        box(x,side*.48f,h*.42f,.14f,.07f,h*.84f,masonry);
        for(int sign=-1;sign<=1;sign+=2)
            cyl(x+.246f*sign,side*.248f,h*.5f,.098f,h,masonry,5);
    }
    for(int i=0;i<3;i++)box(x,0,i==0?.22f:i==1?h*.69f:h,.69f,.84f,.117f,slate);
    if(!pinnacle)return;
    box(x,0,h+.075f,.77f,.97f,.11f,masonry);
    cyl(x,0,h+.27f,.38f,.34f,slate,4,.32f);
    cyl(x,0,h+.88f,.32f,1.02f,masonry,4,.046f);
    for(int i=-1;i<=1;i+=2)cyl(x,.4f*i,h+.48f,.119f,.64f,slate,5,.026f);
    box(x,0,h+1.49f,.062f,.068f,.43f,0x917349);
    // A dull pendant on the surviving chain.
    if(key&1){
        rod({x,.45f,h},{x,.54f,h-.74f},.018f,slate,4);
        cyl(x,.55f,h-.82f,.113f,.19f,0xe29a56,5);
    }
}
static void chapel(float x,float y,float a,float size,bool ruin,bool lights){
    if(wide){
        if(fabsf(x)>12)x+=x<0?-marginX-1.6f:marginX+1.6f;
        else y-=marginZ+2.35f;
    }
    float z=sample(x,y).p.z-.24f;
    if(!onscreen(x,y,z,5.f))return;
    origin(x,y,z,a);modelScale=size;
    if(lights){
        if(!ruin){
            glow(0,.28f,1.92f,1.34f,0xff9d49,141);
            glow(0,.2f,1.94f,.49f,0xffab5b,203);
        }
        return;
    }
    const int start=countV;
    // Small weathered fragments set around the surviving foundations.
    for(int i=0;i<7;i++){
        float side=i&1?1:-1;
        float u=1.53f*side+.72f*jitter(seed+i*53);
        box(u,.68f+.15f*jitter(seed+i*29),.021f,.34f,.47f,.46f,0x64594e,i*.22f);
    }
    pier(-1.28f,ruin?1.08f:2.41f,!ruin,seed+713);
    pier(1.28f,2.41f,true,seed+1);
    if(!ruin){
        arch(0,1.13f,2.29f,.19f,.56f,7,0x484441);
        arch(0,1.f,2.29f,.13f,.64f,7,0x716864);
        for(int i=-1;i<=1;i+=2)arch(.54f*i,.51f,2.25f,.082f,.33f,7,0x60615c);
        rod({0,0,2.92f},{0,0,2.05f},.021f,0x494037,4);
        cyl(0,0,1.94f,.121f,.29f,0xffb05a,6);
        for(int i=-1;i<=1;i+=2)cyl(0,0,1.94f+.16f*i,.18f,.077f,0x594130,6);
    }
    for(int i=0;i<9;i++){
        float w=.69f+.33f*jitter(seed+i);
        float x=-1.85f+.39f*i;
        box(x,.4f+.77f*jitter(seed+i+912),.02f,w,.46f,.43f+.41f*jitter(seed+i+16),
            i%2?0x60594d:0x423e39,.33f*jitter(seed+i));
    }
    for(int i=0;i<3;i++){
        box(1.89f+i*.71f,0,0,.733f,.48f,.84f,0x35312e);
        if(!i)box(1.81f,0,.74f,.79f,.54f,.67f,0x433f38);
    }
    material(start,221);
}
static void monuments(bool lights){
    if(biome==0){
        chapel(-5.4f,-8.84f,.14f,1.06f,false,lights);
        chapel(-13.95f,1.06f,1.67f,.81f,true,lights);
    }else if(biome==1){
        chapel(4.3f,-8.83f,-.27f,.91f,false,lights);
    }else if(biome==3){
        chapel(14.24f,-3.15f,1.64f,.83f,true,lights);
    }else if(biome==4){
        chapel(-13.96f,-3.58f,1.34f,.78f,false,lights);
    }else if(biome==5){
        chapel(7.7f,-8.42f,-.53f,.82f,true,lights);
    }else if(biome==7){
        chapel(-3.1f,-8.64f,.12f,1.03f,false,lights);
        chapel(1.1f,-9.41f,-.57f,.83f,true,lights);
    }
}

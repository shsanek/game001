// Facades use their own reference frame. X follows the contour, Y points
// into the passage. Profile pieces are mitred, with the tall storeys, ribs
// and hanging services removed together if they would overlap a walker.
static void clerestory(float x,float wide,float sill,float high,Color lamp,bool broken){
    float w=wide*.46f;
    const float h=high*.58f;
    slab(x,-.063f,sill+h*.5f,w*2,.19f,h,black);
    for(int s=-1;s<=1;s+=2){
        girder(x+s*w,sill+h*.86f,x+s*w*.56f,sill+h*1.41f,.194f,.112f,.29f,iron);
        girder(x+s*w*.56f,sill+h*1.41f,x,sill+high,.194f,.14f,.29f,iron);
        slab(x+s*w,.062f,sill+h*.49f,.107f,.242f,h,steel);
        if(room(2)){
            girder(x+s*w*.88f,sill+h*.89f,x+s*w*.49f,sill+h*1.36f,.198f,.041f,.058f,bone);
            girder(x+s*w*.49f,sill+h*1.36f,x,sill+high-.116f,.198f,.042f,.057f,bone);
        }
    }
    slab(x,.06f,sill-.023f,wide,.35f,.131f,paint);
    for(int j=-1;j<=1;j++){
        float len=(j?.63f:.843f)*high;
        if(!broken||j==-1)glass(x+w*j*.49f,.085f,sill+len*.5f+.031f,
                               w*.321f,.078f,len,lamp);
        else slab(x+w*j*.49f,.085f,sill+len*.5f+.031f,w*.321f,.078f,len,0x263244);
    }
    slab(x,.145f,sill+h*.61f,2*w,.09f,.056f,iron);
    if(broken)girder(x-w*.37f,sill+.04f,x+w*.89f,sill+h,.227f,.127f,.108f,copper);
}
// Pillars spring from a projecting shoe. The bracket returns into the
// masonry at the eave and carries either a stone finial or a pipe saddle.
static void brace(float x,float h,int side,bool tower,bool split){
    float m=tower?.423f:.322f;
    float q=h*(split?.83f:1);
    Color frame=town?0x735845:steel;
    slab(x,-.21f,q*.51f,m*1.54f,1.19f,q*1.037f,deep);
    slab(x,.282f,q*.481f,m,.344f,q*.96f,frame);
    slab(x,.087f,.412f,m*1.81f,1.079f,.826f,iron);
    slab(x,.199f,.779f,m*1.844f,.982f,.157f,frame);
    slab(x,.167f,q-.184f,m*1.98f,.933f,.274f,frame);
    girder(x,q-1.42f,x-side*(tower?.93f:.515f),q-.24f,.43f,.216f,.275f,iron);
    if(!room(2))return;
    slab(x,.452f,q*.523f,m*.47f,.139f,q*.713f,town?bone:copper);
    slab(x,.217f,q-.394f,m*1.644f,.911f,.067f,bone);
    if(tower){
        int start=countV;
        cyl(x,-.17f,q+.178f,.368f,.539f,frame,5,.173f);
        cyl(x,-.17f,q+.756f,.19f,.743f,mix(tar,frame,.67f),5,.016f);
        finish(start);
        slab(x,-.169f,q+.46f,.474f,.528f,.089f,bone);
    }else{
        slab(x,-.232f,q+.188f,m,.47f,.45f,deep);
        slab(x,-.224f,q+.401f,.48f,.63f,.104f,steel);
        for(int i=1;i<5;i++)slab(x,.518f,q*(.112f*i+.201f),.28f,.141f,.049f,black);
    }
}
// Armoured shutters and folds of dull fabric over a closed shop front.
// Their lower sill stays clear of the actual doorway, a separate cell.
static void market(float u,float w,float h,unsigned k){
    slab(u,.049f,.981f,w*.87f,.109f,1.78f,tar);
    slab(u,.18f,.298f,w*.95f,.262f,.351f,iron);
    int n=int(w*4.2f);
    if(room(2)){
        for(int i=0;i<n;++i){
            float x=u+w*.809f*((i+.5f)/n-.5f);
            slab(x,.12f,1.036f,w*.705f/n,.113f,1.359f,i%4?deep:shell);
        }
    }
    slab(u,.13f,1.66f,w*.952f,.301f,.108f,copper);
    glass(u,.12f,1.76f,w*.593f,.082f,.066f,0xffb345);
    int start=countV;
    Color fabric=k&1?0x883327:0x2d605a;
    n=room(2)?14:5;
    for(int j=0;j<n;++j){
        auto at=[&](int i,int flank){
            float y=flank?.637f:.108f;
            float z=1.938f+.059f*fsin(i*1.1f)+(flank?-.21f:0);
            return V{u+w*.912f*(float(i)/n-.5f),y,z};
        };
        V a=at(j,1),b=at(j+1,1);
        Color mat=j%4==0?mix(fabric,bone,.56f):fabric;
        quad(at(j,0),at(j+1,0),b,a,mat);
        quad(a,b,sumV(b,{.011f,.057f,-.187f}),sumV(a,{0,.056f,-.152f+.108f*jitter(j+k)}),mat);
    }
    finish(start);
    if(room(2))ruin::streamer(u+w*.29f,.313f,h-.28f,.541f,1.97f,k);
}
static void radiator(float u,float w,float h,unsigned k,Color light){
    float y=h*.53f;
    slab(u,.069f,y,w*.921f,.21f,h*.58f,black);
    int n=w>2.53f?5:3;
    for(int j=0;j<n;++j){
        float x=u+((j+.5f)/n-.5f)*w*.812f;
        slab(x,.167f,y,w*.712f/n,.214f,h*.566f,steel);
        slab(x,.218f,y,w*.49f/n,.211f,h*.499f,deep);
        if(j%2||k%3==1)glass(x,.331f,y+.14f,.077f,.054f,h*.281f,light);
    }
    slab(u,.136f,y-h*.294f,w,.461f,.161f,accent);
    if(room(2)){
        for(int j=0;j<4;j++)slab(u,.381f,y-.54f+j*.094f,w*.87f,.066f,.047f,iron);
        wire({u-w*.437f,.493f,y+.9f},{u+w*.46f,.41f,y+.631f},.56f,.071f,tar,.082f);
    }
}
static void building(const Facade &f){
    V p=f.p,d=f.tangent;
    float w=f.span;
    if(!inRange({p.x,p.y,2.24f},3.8f+w*.5f))return;
    const unsigned k=f.key;
    if(!lights)masonry(f);
    const float hulk=breaches::wall(f);
    if(hulk>.31f && w>.72f)return breaches::broken(f,hulk,f.low);
    if(f.low)return;
    bool tower=town&&w>2.2f&&!f.inner;
    bool grand=w>=3.29f;
    bool split=k%7==3;
    const float h=f.height;
    origin(p.x,p.y);
    rc=d.x;rs=d.y;
    Color lamp=window(k);
    if(lights){
        if(w>=1.61f&&room(1)){
            halo(0,.387f,h-.91f,1.13f,lamp,117);
            beam(0,.38f,h-.906f,.65f,3.54f,min2(.71f,w*.19f),lamp,60);
            spill(.11f,1.27f,1.44f,2.362f,lamp,52,.35f);
            if(k%3==2&&room(2))ruin::vapor(-w*.376f,.436f,1.347f,jitter(k+1),0x92acb5,.93f);
        }
        return;
    }
    if(w<1.46f||!room(1)){
        if(w>1.3f)glass(0,.112f,h-.81f,w*.61f,.14f,.152f,lamp);
        return;
    }
    int n=int(w/2.54f)+1;
    float bay=w/n;
    for(int j=0;j<n;++j){
        float x=bay*((j+.5f)-n*.5f);
        if(town||f.inner||k%3!=0){
            float bottom=h>3.54f?1.98f:.84f;
            if(h-bottom>1.074f)clerestory(x,bay-.247f,bottom,h-bottom-.427f,lamp,(k+j)%5==2);
            if(bottom>1.1f){
                if(town&&!f.inner)market(x,bay,h,k+j);
                else{
                    slab(x,.103f,1.209f,bay-.29f,.33f,1.295f,seal);
                    slab(x,.24f,1.17f,bay-.43f,.23f,.814f,deep);
                    if(room(2)){
                        for(int m=0;m<5;m++)slab(x,.363f,.946f+.139f*m,bay-.48f,.107f,.067f,steel);
                        glass(x,.359f,1.607f,.361f,.096f,.069f,lamp);
                    }
                }
            }
        }else radiator(x,bay,h,k,lamp);
        if(j>0)slab(x-bay*.5f,.081f,h*.51f,.201f,.447f,h*.907f,deep);
    }
    // One brace per joint. The next bay owns its incoming corner.
    if(w>2.17f){
        brace(-w*.5f+.45f,h,-1,tower,split);
        const int next=nodes[f.to].out;
        if(next<0||walls[next].low||walls[next].span<=2.17f)
            brace(w*.5f-.45f,h,1,tower,false);
    }
    if(grand&&room(2)){
        // Two rails follow the broken span of a lost roof. Cable sag
        // changes independently of the triangular web above it.
        float high=h+.64f+(tower?.52f:.0f);
        for(int s=-1;s<=1;s+=2){
            float x=s*(w*.5f-.15f);
            if(split&&s<0)continue;
            girder(x,h-.16f,0,high,.19f,.198f,.743f,iron);
            girder(x,h-.325f,0,high-.233f,.23f,.066f,.321f,copper);
            for(int m=1;m<=3;++m){
                float u=m*.22f;
                girder(x*u,h-.067f,x*(u-.085f),high-(high-h)*u-.148f,.014f,.093f,.154f,steel);
            }
        }
        wire({-w*.45f,.331f,h-.24f},{w*.441f,.371f,h-.07f},split?1.69f:.91f,.167f,tar,.094f,10);
        if(!town)wire({-w*.43f,.317f,h-.249f},{w*.453f,.329f,h-.15f},.63f,.123f,copper,.049f,11);
        ruin::chain(w*.394f,.458f,h-.122f,h*.63f);
        if((k&1)&&!town)ruin::streamer(-w*.378f,.353f,h-.243f,.681f,h*.496f,k);
        // Brake drums, slag or a live transfer wheel tucked into an
        // existing blocked footprint, never a new obstacle on a path.
        if(!town&&k%3!=1&&room(3)){
            float z=h*.526f;
            slab(0,.12f,z,1.64f,.618f,1.947f,tar);
            for(int i=-2;i<=2;++i){
                glass(.261f*i,.434f,z,.115f,.037f,1.24f-.081f*fabsf(i),coals);
            }
            ruin::wheel(0,.687f,z,.864f,time*.257f,bone);
        }
    }
}

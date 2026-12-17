// Service bays of the extended hull. The gallery and the cross bulkheads
// share a repeating frame. Close up, reveal the original individual working
// parts. From afar keep the structural silhouettes, clerestory and lamps.
static void bay(float x,int pattern,bool cut,bool lights){
    if(!inView(x,-1,5.1f))return;
    if(fieldView::local){
        if(cut)sill(x,4.08f,lights);
        else{
            buttress(x-2.04f,4.12f,lights);
            if(pattern==3)hatch(x,false,lights);
            else vault(x,pattern,lights);
        }
        return;
    }
    if(lights){
        halo(x,0,cut?.24f:2.f,cut?.51f:1.04f,cut?amber:signal,65);
        return;
    }
    if(cut){
        slab(x,-.71f,-.04f,4.08f,1.51f,.31f,iron);
        slab(x,-.05f,.12f,4.08f,.18f,.18f,patina);
        slab(x,-.67f,.14f,4.08f,.26f,.17f,trim);
        slab(x+1.57f,-.71f,.24f,.27f,1.51f,.21f,steel);
        glass(x,.012f,.19f,.32f,.11f,.058f,amber);
        return;
    }
    slab(x,-.99f,1.77f,4.1f,1.22f,3.8f,iron);
    slab(x,-.7f,3.82f,4.08f,1.32f,.27f,patina);
    slab(x,-.17f,3.97f,4.08f,.25f,.19f,trim);
    slab(x-2.04f,-.42f,2.1f,.67f,1.56f,4.42f,patina);
    slab(x-2.04f,.31f,1.88f,.18f,.34f,3.7f,trim);
    glass(x-2.04f,.47f,1.03f,.20f,.086f,.49f,flame);
    arch(x,-.02f,1.51f,2.38f,1.19f,.2f,.45f,steel);
    for(int s=-1;s<=1;s+=2)
        girder(x-2.04f,1.8f,x-2.04f+s*1.48f,3.8f,.17f,.17f,.27f,trim);
    if(pattern==1){
        int start=countV;
        for(int i=0;i<10;i++){
            float a=i*PI/5;
            V p={x+1.27f*fcos(a),-.21f,1.81f+1.27f*fsin(a)};
            V q={x+1.27f*fcos(a+.49f),-.21f,1.81f+1.27f*fsin(a+.49f)};
            tri(p,q,{x,-.06f,1.81f},i%2?steel:dark);
        }
        finish(start);
        slab(x,-.036f,1.8f,.55f,.13f,.64f,trim);
    }else{
        for(int i=-1;i<=1;i++){
            float u=x+i*.81f;
            slab(u,-.24f,1.62f,.62f,.32f,i?2.16f:2.79f,pattern==2?copper:dark);
            glass(u,-.067f,1.81f,.25f,.056f,i?1.17f:1.91f,signal);
        }
    }
}
static void extendedHull(int s,bool lights,float t){
    // Thirteen longitudinal modules align to the hull corners. The open
    // side is a through section, low enough to expose every edge centre.
    origin(0,-s*16.61f,0,s==1?0:PI);
    bool cut=rx*s<-.019f;
    for(int j=-6;j<=6;j++){
        float x=j*4.08f;
        int pattern=j==3||j==-2?3:j%3==0?0:(kind+j+7)%3;
        bay(x,pattern,cut,lights);
        if(!inView(x,-4.73f,5.16f))continue;
        lum=.48f;
        if(fieldView::local){
            if(j==3)aisle(x,lights);
            else pumpRoom(x,(j+kind+6)%3,lights);
        }else if(!lights){
            slab(x,-4.27f,-.54f,4.08f,6.51f,1.06f,dark);
            slab(x-1.94f,-4.27f,.26f,.25f,6.51f,.72f,steel);
            if(pattern==0){
                skiff(x,-4.42f);
            }else if(pattern==1){
                cyl(x,-4.2f,.27f,1.24f,1.23f,patina,8);
                cyl(x,-4.2f,.92f,1.07f,.15f,steel,8,.77f);
                cyl(x,-4.2f,1.13f,.64f,.29f,iron,8);
            }else{
                for(int i=0;i<3;i++){
                    slab(x,-2.61f-1.88f*i,.12f,3.14f,1.62f,.96f,(i+j)%3?patina:red);
                    slab(x,-2.61f-1.88f*i,.61f,2.21f,.54f,.14f,iron);
                }
            }
            glass(x+1.79f,-3.38f,.46f,.11f,.7f,.08f,amber);
        }
        lum=1;
    }
    origin((12.24f+fieldView::marginX)*s,0,0,s*.5f*PI);
    cut=ry*s>.019f;
    if(inView(0,-2.83f,6.85f)){
        sleeve(s,cut,lights,t);
        if(s==1&&lights)vapor(t);
    }
    for(int sign=-1;sign<=1;sign+=2){
        for(int i=0;i<3;i++)bay(sign*(5.02f+i*4.08f),(kind+i)%3,cut,lights);
        if(!lights&&inView(sign*10,-5,10)){
            slab(sign*16.f,-.62f,cut?.08f:1.92f,1.58f,1.67f,cut?.19f:3.85f,iron);
            lum=.42f;
            slab(sign*10.f,-5.f,-.78f,14.f,8.1f,.96f,dark);
            for(int j=0;j<10;j++){
                float x=sign*(3.52f+j*1.39f);
                rod({x,-1.7f,-.11f},{x,-8.6f,-.11f},j%3?.43f:.62f,j%3?steel:trim,6);
                for(int k=0;k<4;k++)
                    slab(x,-2.51f-1.37f*k,.43f,1.41f,.33f,.49f,iron);
                if(j%3==1){
                    slab(x,-5.43f,.74f,3.24f,3.86f,.27f,patina);
                    cyl(x,-5.43f,1.11f,1.33f,.53f,steel,10);
                    cyl(x,-5.43f,1.41f,1.08f,.23f,iron,10,.63f);
                    cyl(x,-5.43f,1.56f,.44f,.14f,trim,8);
                    glass(x+.76f,-4.13f,1.01f,.49f,.12f,.09f,amber);
                }
            }
            lum=1;
        }
    }
    if(!lights){
        origin((19.52f+fieldView::marginX)*s,0,0,s*.5f*PI);
        if(!inView(0,-5,24))return;
        lum=.29f;
        slab(0,-5.95f,-.591f,48.f,11.64f,.96f,iron);
        for(int i=-5;i<=5;i++){
            float x=i*4.08f;
            if(!inView(x,-5,8))continue;
            slab(x,-2.37f,1.12f,3.8f,1.21f,2.38f,iron);
            slab(x,-2.21f,2.23f,3.34f,.78f,.36f,i?patina:red);
            for(int k=-1;k<=1;k++)rod({x+k,-2.7f,1.01f},{x+k,-11.27f,1.01f},.296f,k?patina:trim,6);
        }
    }
}

// Maintenance runs or cliff strata join the revealed contours to the
// lower levels. Place all pieces by world noise, with a notch around
// known ground. Nothing here queries an unexplored wall or obstacle.
static void davit(unsigned k,float w,float h){
    Color mat=k%3?seal:iron;
    slab(0,0,h*.5f,w,.47f,h,mat);
    slab(0,-.29f,h-.08f,w,.66f,.183f,steel);
    slab(0,.27f,h-.381f,w*.9f,.11f,.144f,copper);
    float half=w*.47f;
    for(int s=-1;s<=1;s+=2){
        float x=s*half;
        slab(x,.017f,h*.52f,.341f,.814f,h+.24f,black);
        slab(x,.362f,h*.5f,.269f,.246f,h,steel);
        if(k%2&&s==1){
            slab(x,.354f,h+.231f,.117f,.611f,.58f,deep);
            glass(x,.307f,h+.541f,.128f,.572f,.09f,amber);
        }
        if(k%4==0&&s<0)continue;
        girder(x,h,0,h+.89f,-.167f,.17f,.451f,iron);
        girder(x,h-.17f,0,h+.71f,.018f,.081f,.31f,steel);
    }
    int n=int(w*.81f);
    if(k%5<3){
        for(int j=0;j<n;++j){
            float x=w*.764f*((j+.5f)/n-.5f);
            slab(x,.193f,h-.78f,.37f,.18f,.863f,tar);
            glass(x,.297f,h-.882f,.131f,.084f,.721f,k%2?0xa78a51:0x73c1d9);
        }
        wire({-half,.374f,h+.17f},{half,.491f,h+.15f},1.06f,.336f,black,.113f);
    }else{
        for(int j=-1;j<=1;++j)
            rod({-half,.391f,h-.874f+j*.244f},{half,.391f,h-.874f+j*.244f},.106f,j?steel:copper,5);
    }
}
// Irregular foundations run under the whole section. Rib spacing and
// axis change from line to line. There is deliberately no field of
// repeated parcels or individual columns matching the broad phase grid.
static void viaduct(float angle,float lateral,float level,unsigned k,bool deck){
    const float u=fcos(angle),v=fsin(angle);
    float x=-v*lateral,y=u*lateral;
    float run=40+1/sx+1/sy;
    float a=cx*u+cy*v;
    bool near=1/sx+1/sy<44;
    float r=deck?1.713f:.84f;
    origin(x,y,level,angle);
    for(int s=-1;s<=1;s+=2){
        slab(a,r*s,-.671f,run*2,.412f,1.66f,deep);
        slab(a,r*s,.187f,run*2,.314f,.286f,s==1?iron:steel);
        slab(a,r*s,.38f,run*2,.164f,.122f,copper);
    }
    slab(a,0,-.591f,run*2,r*2,.433f,black);
    float step=deck?13.6f:9.72f;
    for(int j=-12;j<=12;j++){
        unsigned l=hash(k+j*517);
        float start=step*(j+.817f*jitter(l)),end=step*(j+1+.817f*jitter(hash(k+(j+1)*517)));
        float span=end-start,c=(start+end)*.5f;
        if(!onscreen(x+u*c,y+v*c,level,span*.5f+6))continue;
        float reach=2.27f+1.131f*jitter(l+12);
        slab(start,0,-1.58f,.671f,r*2+1.13f,3.83f,iron);
        slab(start,0,.391f,1.179f,r*2+.96f,.301f,steel);
        for(int s=-1;s<=1;s+=2){
            float yy=(r+.47f)*s;
            girder(start,-2.61f,start+s*reach,.089f,yy,.391f,.344f,steel);
            slab(start+s*.43f,yy,.39f,.264f,.211f,.473f,copper);
        }
        if(l%3==1){
            float width=span*(.41f+.293f*jitter(l+17));
            slab(c,0,.18f,width,r*1.94f,1.344f,seal);
            slab(c,0,.829f,width-.211f,r*1.768f,.192f,steel);
            if(near){
                for(int m=-2;m<=2;m++)slab(c+m*width*.173f,0,.983f,.18f,r*1.69f,.164f,iron);
                glass(c,r,.454f,width*.34f,.117f,.16f,amber);
            }
        }else if(near){
            for(int m=-1;m<=1;m++)rod({start,m*.59f,0},{end,m*.59f,0},m?.144f:.292f,m==1?copper:steel);
            wire({start,r+.47f,0},{end,r+.47f,-.21f},1.731f,1.22f,tar,.18f,9);
        }
        if(l%5==1)glass(start,r,.62f,.197f,.286f,.16f,l%2?amber:ice);
    }
}
// The distant line of chimneys is a single industrial complex: elevated
// transport spurs, sheds, furnaces and a workshop running along the lane.
static void districtLine(float angle,float lateral,float level,unsigned k){
    const float u=fcos(angle),v=fsin(angle);
    float x=-v*lateral,y=u*lateral;
    bool near=1/sx+1/sy<51;
    origin(x,y,level,angle);
    auto at=[&](int i){return 12.31f*(i+.64f*jitter(k+i));};
    for(int i=-12;i<=12;++i){
        float a=at(i),b=at(i+1),w=b-a,c=(a+b)*.5f;
        if(!onscreen(x+c*u,y+c*v,level,w*.53f+9))continue;
        unsigned l=hash(k+unsigned(i)*37131u);
        float s=(l%2?1.f:-1.f),d=4.62f+2.613f*jitter(l+32);
        float h=2.4f+3.16f*jitter(l+1);
        slab(c,0,-2.1f,w+.114f,d,4.14f,deep);
        if(l%7!=2){
            slab(c,s*d*.457f,-1.18f,w+.41f,d,h+1.21f,iron);
            slab(c,s*d*.382f,h*.485f-.714f,w,d+.571f,.471f,seal);
            if(near){
                for(int m=0;m<int(w*.59f);++m){
                    float t=a+.67f+m*1.71f;
                    slab(t,s*d*.373f,h*.47f-.412f,.191f,d+.434f,.168f,steel);
                    if(hash(m+l)%3==0)glass(t,s*d*.818f,h*.457f-.322f,.376f,.129f,.095f,amber);
                }
            }
        }
        if(l%5==0||w<6.13f)continue;
        if(town){
            // Weathered church roofs, plus occasional cupolas and a
            // brightly glazed arcade below their projecting cornice.
            float step=w/(w>12.41f?2:1);
            for(float q=a+step*.5f;q<b;q+=step){
                float half=step*.5f;
                slab(q,0,h*.5f,w*.34f,d,h,deep);
                for(int z=-1;z<=1;z+=2){
                    girder(q+z*half,h*.31f,q,h+1.271f,d*.654f,.66f,d*1.29f,0x443832);
                    if(near)girder(q+z*half,h*.31f,q,h+1.271f,d*.671f,.162f,.284f,copper);
                }
                if(near)for(int m=-2;m<=2;++m)
                    glass(q+half*.211f*m,d*.534f,h*.781f,.188f,.153f,h*.49f-fabsf(m)*.109f,amber);
            }
            if(l%3==0){
                float height=h+2.13f;
                cyl(a,-1,height*.5f,1.54f,height,iron,7,1.191f);
                cyl(a,-1,height+.593f,1.29f,1.62f,0x305457,7,.471f);
                cyl(a,-1,height+1.62f,.461f,.911f,steel,7,.091f);
            }
        }else{
            float j=1.84f+.86f*jitter(l+12);
            for(int m=0;m<(l%2?1:2);m++){
                float h2=m?h*.61f+.49f:h+.611f,p=c+(m?2.16f:-1.417f);
                cyl(p,-s*d*.33f,h2*.5f-1.6f,j,h2+2.9f,deep,9,j*.814f);
                cyl(p,-s*d*.33f,h2-.091f,j*.88f,.391f,steel,9,j*.713f);
                if(near){
                    cyl(p,-s*d*.33f,h2+.161f,j*.569f,.191f,iron,9);
                    cyl(p,-s*d*.33f,h2+.271f,j*.44f,.13f,l%3?black:copper,9);
                    slab(p-.137f,-s*d*.33f,h2+.43f,j*1.48f,.241f,.188f,steel);
                }
            }
            if(near){
                slab(a,0,h*.61f,.441f,4.17f,h+1.71f,seal);
                girder(a,h+.662f,c,h+.29f,-1.108f,.461f,.587f,steel);
                wire({a,-1.44f,h+.861f},{b,-1.68f,h+.67f},1.41f,.84f,tar,.113f);
            }
        }
    }
}
// Surface details are anchored to world coordinates. None are generated
// from the contents of the hidden cells. A silhouette can extend above
// the walking plane only when there is no surveyed foreground in its way.
static void nearby(){
    bool natural=mine||wild;
    float span=natural?4.92f:7.6f;
    int reach=int(min2(18,(1/sx+1/sy)/span+2));
    int originX=int(cx/span),originY=int(cy/span);
    const int start=countV;
    bool near=1/sx+1/sy<57;
    for(int i=originX-reach;i<=originX+reach;i++)for(int j=originY-reach;j<=originY+reach;j++){
        unsigned k=hash(seed+unsigned(i)*717u+unsigned(j)*259u);
        if(k%5==1)continue;
        float x=(i+.94f*jitter(k+13))*span,y=(j+.991f*jitter(k+2))*span;
        if(!onscreen(x,y,0,6))continue;
        if(countV-start>19600)continue;
        float safe=64;
        for(int z=0;z<count;z++){
            V q=map[visible[z]].p;
            safe=min2(safe,squared(x-q.x,y-q.y));
        }
        if(dock&&x< -31&&x> -45&&fabsf(y-gateY)<5.4f)continue;
        if(safe<3.41f)continue;
        float angle=k%3?0:halfPi;
        bool tall=safe>21&&!cut({x,y,0},{1,0,0},3.36f,2.4f,5.6f);
        if(natural){
            float w=2.141f+1.316f*jitter(k+4);
            float h=tall?4.398f+2.691f*jitter(k+6):1.21f;
            origin(x,y,-1.92f,angle);
            sites::block(0,0,0,w*1.49f,w,h,k,sites::bed.shale);
            if(tall&&near)sites::block(-1.04f,-.34f,0,w,w*1.379f,h*.83f,k+13,sites::bed.cap);
            continue;
        }
        float w=5.614f+2.73f*jitter(k+14);
        if(!tall||!near||k%7==2)continue;
        origin(x,y,-2.814f-.962f*jitter(k+18),angle);
        float high=town?5.83f:4.83f;
        slab(0,-.78f,high*.5f,w-.163f,1.709f,high-.236f,deep);
        davit(k,w,high);
        if(k%4==0)ruin::streamer(.291f,.316f,high-.49f,1.231f,2.34f,k);
    }
}
static void distance(){
    if(lights)return;
    // The leading triangle specifies the environment for the suit and
    // shadow shaders. The distant floor fills even extreme aspect ratios.
    origin(cx,cy);
    int start=countV;
    float r=2*(1/sx+1/sy)+32;
    tile(0,0,-15.31f,r,r,0x080c10);
    if(mine||town)sites::material(start,201);
    else finish(start);
    start=countV;
    bool natural=mine||wild;
    float axis=.66f*jitter(seed+773);
    for(int n=-6;n<=6;++n){
        unsigned k=hash(seed+unsigned(n)*1033u);
        if(natural){
            for(int j=-10;j<=10;++j){
                unsigned l=hash(k+unsigned(j)*211u);
                float y=n*14.14f+7.86f*jitter(l+13);
                float x=j*10.91f+8.64f*jitter(l+11);
                float w=6.83f+4.62f*jitter(l+38);
                if(onscreen(x,y,-8,12)&&countV-start<18700){
                    origin(x,y,-12.16f,axis);
                    sites::block(0,0,0,w,w*1.37f,5.6f+3.614f*jitter(l+41),l,sites::bed.shale);
                }
            }
        }else{
            float angle=axis+.158f*jitter(k+16),offset=n*15.3f+9.11f*jitter(k);
            districtLine(angle,offset,-6.84f+2.24f*jitter(k+4),k);
        }
        if(n%2==0&&!wild&&countV-start<23400)
            viaduct(axis+.661f+.177f*jitter(k+12),n*11.41f+7.71f*jitter(k+8),-3.74f+.74f*jitter(k+6),k,!mine&&!town);
    }
    nearby();
    for(int i=start;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(240u<<24);
}

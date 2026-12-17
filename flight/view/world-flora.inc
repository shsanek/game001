// Branches are tapered solids, with a second layer of leaf blades grouped
// along the sunlit boughs. All heights shrink on the approach to a legal hex.
static void taper(V a,V b,float root,float end,Color c,int n=4){
    V t={b.x-a.x,b.y-a.y,b.z-a.z};
    V x=unitV(crossV(t,fabsf(t.z)>.7f?V{1,0,0}:V{0,0,1}),1);
    V y=unitV(crossV(t,x),1),prev=x;
    for(int i=1;i<=n;i++){
        float theta=2*PI*i/n;
        V next=sumV(planets::scaled(x,fcos(theta)),planets::scaled(y,fsin(theta)));
        quad(sumV(a,planets::scaled(prev,root)),sumV(a,planets::scaled(next,root)),
             sumV(b,planets::scaled(next,end)),sumV(b,planets::scaled(prev,end)),c);
        prev=next;
    }
}
static void tuft(V at,float h,unsigned k,Color leaf,int n){
    for(int j=0;j<n;j++){
        float a=PI*2*jitter(k+j);
        float u=fcos(a),v=fsin(a),s=h*(1+.79f*jitter(k+j*27));
        float w=h*(biome==1?.18f:.079f);
        V root=sumV(at,{.25f*s*u,.25f*s*v,-h*.23f});
        V mid=sumV(root,{.41f*s*u,.41f*s*v,s*.69f});
        V tip=sumV(root,{.91f*s*u+h*.24f,.91f*s*v,s*(.62f+.86f*jitter(k+104+j))});
        V p=sumV(mid,{-w*v,w*u,0}),q=sumV(mid,{w*v,-w*u,0});
        Color c=mix(leaf,bed.earth,.27f+.46f*jitter(k+j+45));
        tri(root,p,q,c);
        tri(tip,q,p,leaf);
    }
}
static void branch(V from,V to,float r,unsigned k,Color bark){
    V elbow=suits::blend(from,to,.52f);
    elbow.x+=r*1.72f*jitter(k);elbow.z-=r*1.23f;
    taper(from,elbow,r,r*.75f,bark);
    taper(elbow,to,r*.76f,r*.16f,bark,3);
    V twig={to.x+r*2.7f,to.y+r*3.1f*jitter(k+9),to.z+r*5.2f};
    taper(suits::blend(elbow,to,.72f),twig,r*.45f,.002f,bark,3);
    if(biome!=7)return;
    for(int i=0;i<6;i++){
        V p={to.x+r*5.6f*jitter(k+6*i),to.y+r*6.2f*jitter(k+6*i+1),to.z+r*3.6f*jitter(k+6*i+2)};
        Color c=mix(0x711f11,0xdf5222,.54f+.91f*jitter(k+3*i));
        V left=sumV(p,{r*2,r*2,r*2.7f*jitter(k+i)});
        V right=sumV(p,{-r*3,r*4,r*3});
        tri(to,left,right,c);tri(p,left,right,c);
    }
}
static void snag(float x,float y,float z,float h,unsigned k){
    const Color bark=biome==4?0x393435:biome==0?0x493426:0x322827;
    float r=h*.067f;
    V root={x,y,z-.32f},fork={x+.11f*h,y+.06f*h,z+.53f*h};
    V top={x+.26f*h,y-.04f*h,z+h};
    taper(root,fork,1.56f*r,r,bark,6);
    taper(fork,top,1.03f*r,.28f*r,bark);
    for(int j=0;j<7;j++){
        float a=j*2.37f+1.6f*jitter(k+j);
        V base=j<3?suits::blend(root,fork,.65f+j*.14f):suits::blend(fork,top,.18f*(j-2));
        float w=h*(.26f+.18f*jitter(k+j+44));
        V p={base.x+w*fcos(a),base.y+w*fsin(a),base.z+w*.82f};
        branch(base,p,r*(j<3?.69f:.46f),k+31*j,bark);
    }
    for(int j=0;j<4;j++){
        float a=j*1.72f;
        taper(sumV(root,{0,0,h*.23f}),{x+3.51f*r*fcos(a),y+3.19f*r*fsin(a),z-.13f},1.26f*r,r*.18f,bark);
    }
}
static void pine(float x,float y,float z,float h,unsigned k){
    V root={x,y,z-.39f},tip={x+.17f*h*jitter(k),y+.19f*h*jitter(k+15),z+h};
    taper(root,tip,h*.066f,h*.007f,0x382a22,5);
    bool frost=biome==4;
    for(int j=0;j<32;j+=fieldView::local?1:3){
        float u=.34f+.66f*j/32,a=2.36f*j+jitter(k+743+j);
        V base=suits::blend(root,tip,u);
        float r=h*(.26f+.091f*jitter(k+j))*(1.3f-u);
        float dx=r*fcos(a),dy=r*fsin(a);
        V p={base.x+dx,base.y+dy,base.z-.43f*r};
        Color c=mix(0x13221b,0x455b35,.57f+.92f*jitter(k+41*j));
        Color top=frost?0xc2ced0:mix(c,0x85964e,.24f);
        V crown=sumV(base,{0,0,r*.47f});
        for(int i=-1;i<=1;i+=2){
            V end=sumV(p,{-dy*.26f*i,dx*.26f*i,-.41f*r});
            V fin=sumV(suits::blend(base,p,.56f),{-dy*.43f*i,dx*.43f*i,-.26f*r});
            tri(crown,fin,p,top);
            tri(fin,p,end,c);
            tri(fin,base,p,c);
        }
    }
}
static void grove(){
    origin();
    int start=countV;
    bool forest=biome==1||biome==7;
    // Low cover comes from the board. Only perimeter vegetation is tall.
    const int budget=wide?fieldView::local?16600:11300:27800;
    for(int i=0;i<(forest?98:45)*(wide?3:1)&&countV-start<budget;i++){
        unsigned k=hash(seed+2731*i);
        float side=(i&1)?-1:1,depth=3.12f+4.9f*jitter(k+3);
        float x=i&2?side*(11.7f+marginX+depth):(32.f+2*marginX)*jitter(k+2);
        float y=i&2?(21.5f+2*marginZ)*jitter(k+2):side*(6.9f+marginZ+depth);
        if(!onscreen(x,y,0,4.f)||noise(x*.33f,y*.27f,seed+7)>.24f)continue;
        float z=sample(x,y).p.z;
        float h=min2(edge(x,y)-.25f-z,(forest?2.67f:1.75f)+2.4f*jitter(k+55));
        if(h<.83f||biome==3||biome==5)continue;
        if(!forest&&i%3==0)continue;
        if(biome==1||biome==4)pine(x,y,z,h,k);
        else snag(x,y,z,h,k);
    }
    for(int i=0;i<(wide?3050:850)&&countV-start<(wide?budget+11600:49500);i++){
        unsigned k=hash(seed+7489*i);
        float x=(32.f+2*marginX)*jitter(k),y=(21.f+2*marginZ)*jitter(k+1);
        if(!onscreen(x,y,0,1.f)||biome==4||biome==3)continue;
        float f=noise(x*.43f,y*.51f,seed+391);
        if(f<(forest?-.08f:biome==5?.015f:.13f))continue;
        float h=.16f+.28f*(jitter(k+13)+.44f);
        if(edge(x,y)<.36f)h*=.66f;
        else h*=1.51f;
        float z=sample(x,y).p.z;
        tuft({x,y,z},h,k,bed.leaf,fieldView::local?7:4);
    }
    material(start,221);
}

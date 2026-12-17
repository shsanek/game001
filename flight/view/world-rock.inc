// Split a weathered boulder into jointed faces. A common tilt on its cap
// and several angular satellites give the local rock a direction of bedding.
static void block(float x,float y,float z,float w,float d,float h,unsigned k,Color stone,bool loose=false){
    V foot[7],body[7],lip[7],crown[7];
    const int n=5+int(k&1);
    float slant=.31f*jitter(k+198),fault=.16f+.28f*jitter(k+199);
    float shift=jitter(k+14)*.45f;
    Color cap=mix(stone,bed.cap,.61f);
    if(biome==4)cap=mix(cap,0xe2e8e4,.68f);
    if(biome==1)cap=mix(cap,0x646e3a,.36f);
    for(int i=0;i<n;i++){
        float a=(i+.28f*jitter(k+i))*2*PI/n+.7f*jitter(k+12);
        float u=fcos(a),v=fsin(a),r=1+.39f*jitter(k+80+i);
        float dx=w*u*r,dy=d*v*r;
        float rake=h*(slant*u+fault*v+.08f*jitter(k+i+41));
        foot[i]={x+dx*.73f,y+dy*.82f,z-h*(loose?.39f:.26f)};
        body[i]={x+dx,y+dy,z+h*(.12f+.21f*jitter(k+i+34))};
        float top=.75f+.16f*jitter(k+i+59);
        lip[i]={x+dx*top+shift*w,y+dy*top,z+h*(.69f+.14f*jitter(k+i+11))+rake};
        crown[i]={x+dx*.53f+shift*w,y+dy*.51f,z+h*.88f+rake*.59f};
    }
    const Color side=mix(bed.shale,stone,.68f);
    for(int i=0;i<n;i++){
        int j=(i+1)%n;
        Color face=mix(stone,bed.shale,.23f+.45f*jitter(k+303+i));
        if(loose||h>.28f)quad(foot[i],foot[j],body[j],body[i],side);
        tri(body[i],body[j],lip[i],face);
        tri(lip[i],body[j],lip[j],stone);
        quad(lip[i],lip[j],crown[j],crown[i],mix(stone,cap,.68f));
        tri(crown[i],crown[j],{x+shift*w,y,z+h},cap);
        if(loose)tri(foot[i],foot[j],{x,y,z-h*.78f},side);
    }
}
static void chip(float x,float y,float z,float w,float h,Color c,unsigned k){
    const float a=3.14f*jitter(k);
    float dx=w*fcos(a),dy=w*fsin(a),r=.61f+.26f*jitter(k+2);
    V u={x-dx,y-dy,z-h*.48f},v={x+r*dy,y-r*dx,z-h*.41f};
    V b={x+dx,y+dy,z-h*.35f},m={x-r*dy,y+r*dx,z-h*.39f};
    V p={x-dx*.29f,y-dy*.31f,z+h},q={x+.46f*dx,y+.46f*dy,z+h*.72f};
    tri(u,v,p,c);tri(v,b,q,c);tri(b,m,q,c);tri(m,u,p,c);
    tri(v,p,q,c);tri(p,m,q,c);
}
static void scree(float x,float y,float z,float radius,unsigned k,int n){
    for(int j=0;j<n;j++){
        unsigned l=hash(k+j*71);
        float a=PI*2*jitter(l),r=radius*(.54f+.87f*jitter(l+2));
        float w=radius*(.031f+.207f*sq(jitter(l+4)+.5f));
        Color c=mix(bed.shale,bed.cap,jitter(l+3)+.49f);
        chip(x+r*fcos(a),y+.79f*r*fsin(a),z,w,w*(.73f+.57f*jitter(l+1)),c,l);
    }
}
static void split(int id,unsigned k){
    // A fractured lip beside the passable centre. Broken faces continue
    // under the walk plane. The dark slit and the flakes indicate slow ground.
    Color seam=biome==3?0xff5420:biome==4?0x25627c:0x110e0d;
    float a=PI*jitter(k),u=fcos(a),v=fsin(a);
    auto point=[&](float t,float d,float z){return V{t*u-v*d,t*v+u*d,z};};
    V p={},q={};
    for(int i=0;i<=7;i++){
        float t=.2f*i-.7f,dx=.32f*jitter(k+i),w=(.105f+.1f*jitter(k+27+i))*(1-t*t*1.78f);
        V r=point(t,dx-w,-.027f),s=point(t,dx+w,-.024f);
        if(i)quad(p,r,s,q,seam);
        if(i>0&&i<7)for(int sign=-1;sign<=1;sign+=2){
            auto pos=point(t,dx+(w+.109f)*sign,-.025f);
            float h=.095f+.089f*jitter(k+i+sign);
            chip(pos.x,pos.y,pos.z,.194f,h,mix(bed.shale,bed.cap,i*.079f),k+31*i+sign);
        }
        p=r;q=s;
    }
    scree(0,0,-.038f,.85f,k+id,9);
}
// Low material remains below a boot. Only validated cover gets mass at
// standing height. Reuse the game's .64 / 1.28 silhouette for object picking.
static void feature(int id,int type,int cover){
    int start=countV;
    unsigned k=hash(seed+id);
    auto &tile=cells[id];
    if(wide&&fieldView::count>350){
        if(cover!=OPEN){
            float h=cover==HIGH_COVER?1.27f:.63f;
            Color c=mix(bed.shale,bed.cap,.59f+.38f*jitter(k+54));
            block(.03f,-.04f,-.036f,.45f,.46f,h,k,c);
            chip(-.29f,.19f,0,.29f,h*.63f,c,k+81);
        }else if(type==ROUGH)scree(0,0,-.021f,.84f,k,8);
        else if(type==DIFFICULT){
            V a={-.54f,.31f,-.013f},b={.48f,-.28f,-.013f};
            V c={.02f,-.22f,-.012f},d={-.04f,.14f,-.014f};
            quad(a,c,b,d,biome==3?0xff5420:biome==4?0x25627c:0x110e0d);
            scree(0,0,-.015f,.74f,k,4);
        }
    }else if(cover!=OPEN){
        bool high=cover==HIGH_COVER;
        float h=high?1.27f:.63f;
        float dir=jitter(k)>0?1:-1;
        Color c=mix(bed.shale,bed.cap,.54f+.43f*jitter(k+54));
        float split=.11f*jitter(k+83);
        block(.098f*dir,-.07f,-.036f,.394f+split,.421f-split,h,k,c);
        block(-.311f*dir,.135f,-.062f,.233f,.351f,h*(.69f+.34f*jitter(k)),k+188,c);
        block(.21f*dir,.312f,-.076f,.257f,.178f,h*.34f,k+230,bed.shale);
        scree(0,0,-.021f,.79f,k,fieldView::local?17:8);
    }else if(type==ROUGH){
        scree(-.04f,-.07f,-.018f,.83f,k,fieldView::local?16:9);
        if(fieldView::local)scree(.21f,.31f,-.01f,.43f,k+33,8);
        for(int i=0;i<4;i++){
            float a=PI*(i*.5f+.18f*jitter(k+i));
            chip(.41f*fcos(a),.41f*fsin(a),-.021f,.199f,.103f,i%2==0?bed.light:bed.cap,k+i*9);
        }
    }else if(type==DIFFICULT)split(id,k);
    else if(!tile.occupied && (k&3)!=0){
        float x=.55f*fcos(k%100),y=.59f*fsin(k%100);
        scree(x,y,-.021f,.28f,k+397,4);
    }
    material(start,211);
}
static void cliffBand(){
    // Offset clusters along several discordant faults. Leave wide gaps for
    // open ground and put low scree at the toe of the larger ledges.
    int start=countV;
    int groups=biome==5?51:biome==1?67:biome==7?61:94;
    if(wide)groups*=3;
    int budget=wide?fieldView::local?22300:17700:38700;
    for(int i=0;i<groups&&countV-start<budget;i++){
        unsigned k=hash(seed+12997*i);
        float t=jitter(k)*2,sign=(i&1)?1:-1;
        float offset=wide?4.7f+9.1f*jitter(k+1):2.92f+5.73f*jitter(k+1);
        float x=i&2?sign*(11.7f+marginX+offset):t*(17.4f+marginX);
        float y=i&2?t*(9.5f+marginZ):sign*(6.9f+marginZ+offset);
        if(!onscreen(x,y,0,4.f)||noise(x*.36f,y*.33f,seed+7)<-.08f)continue;
        float r=1.05f+1.37f*jitter(k+2);
        for(int j=0;j<(wide&&!fieldView::local?2:4);j++){
            unsigned l=k+37*j;
            float u=x+r*2.7f*jitter(l+5),v=y+r*2.1f*jitter(l+49);
            float d=edge(u,v);
            float w=min2(d+.33f,r*(.81f+1.12f*jitter(l+117)));
            if(w<.18f)continue;
            if((biome==0 && sq(u+5.4f)+sq(v+8.84f)<5)||
               (biome==1 && sq(u-4.3f)+sq(v+8.83f)<5)||
               (biome==7 && sq(u+3.1f)+sq(v+8.64f)<5))continue;
            float z=sample(u,v).p.z-.26f*w;
            float h=min2(d+.25f,w*((biome==3?1.55f:1.08f)+1.2f*jitter(l+138)));
            h=min2(h,d-.03f-z);
            if(h<.13f)continue;
            Color c=mix(bed.shale,bed.cap,.36f+.57f*jitter(k+j+113));
            block(u,v,z-.14f,w,(.78f+.52f*jitter(l))*w,h+.11f,l,c);
            if(j==1&&fieldView::local)scree(u-w*.69f,v,z+.01f,r,l+100,9);
        }
    }
    material(start,211);
}

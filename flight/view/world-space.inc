// The same perimeter that closes the upper crust becomes a continuous
// undercut all the way around. Rotate the camera to see the back fracture.
static void coreStone(float time){
    int start=countV;
    V lower[rimSize],upper[rimSize];
    for(int i=0;i<rimCount;i++)upper[i]=rim[i].p;
    for(int layer=0;layer<5;layer++){
        for(int i=0;i<rimCount;i++){
            unsigned k=seed+layer*839+i;
            auto p=rim[i].p;
            float broken=noise(p.x*.62f,p.y*.46f,seed+79)+.47f*jitter(k+15);
            float fall=.061f*layer*layer;
            float shrink=1-.39f*fall+.13f*broken+.021f*jitter(k+289);
            float z=-(1.26f+layer*1.02f)+1.2f*broken;
            lower[i]={p.x*shrink+.47f*jitter(k+119),p.y*shrink+.42f*jitter(k+131),z};
        }
        for(int i=0;i<rimCount;i++){
            int next=(i+1)%rimCount;
            if(wide&&!onscreen(upper[i].x,upper[i].y,upper[i].z,7))continue;
            Color c=mix(bed.shale,bed.cap,.35f+.42f*jitter(seed+i*11)-.086f*layer);
            tri(upper[i],upper[next],lower[i],c);
            tri(lower[i],upper[next],lower[next],mix(c,bed.shale,.34f));
        }
        for(int i=0;i<rimCount;i++)upper[i]=lower[i];
    }
    for(int i=0;i<rimCount;i+=wide?rimCount/110:3){
        unsigned k=hash(seed+1891*i);
        auto p=rim[i].p;
        if(wide&&!onscreen(p.x,p.y,p.z,4))continue;
        float r=.76f+1.23f*jitter(k+5);
        float z=p.z-1.11f+1.71f*jitter(k+39);
        Color c=mix(bed.shale,bed.cap,.48f+.56f*jitter(k+78));
        block(p.x,p.y,z,r,.81f*r,1.3f*r,k,c,true);
        if((k&3)==0)block(p.x*1.046f,p.y*1.057f,z-1.42f,r*.85f,r*.72f,r*1.48f,k+87,c,true);
    }
    material(start,211);
    // Detached rubble sits well below the combat plane. Different angular
    // velocities describe a loose stream with no gameplay silhouettes.
    for(int i=0;i<127;i++){
        unsigned k=hash(seed+721*i);
        float t=PI*2*jitter(k)+time*(.008f+.007f*jitter(k+6));
        float yshift=jitter(k+16)*1.6f;
        float r=.09f+1.32f*sq(sq(jitter(k+2)+.5f));
        float radius=wide?36.f+12.17f*jitter(k+8):20.6f+8.54f*jitter(k+8);
        float x=radius*fcos(t),y=(wide?.76f:.86f)*radius*fsin(t)+yshift,z=-5+2.6f*jitter(k+3);
        if(!onscreen(x,y,z,2*r))continue;
        origin(x,y,z,time*(.16f+.23f*jitter(k+99))+t);
        start=countV;
        Color c=mix(bed.shale,bed.light,.42f+.79f*jitter(k+45));
        block(0,0,0,r,.76f*r,1.13f*r,k,c,true);
        if(r>.5f)block(r*.67f,0,-r*.19f,r*.78f,.51f*r,.76f*r,k+125,c,true);
        material(start,211);
    }
}

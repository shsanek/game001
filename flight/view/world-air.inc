// Wind carries very small, depth-tested flecks through a second pass.
// They catch the light only intermittently and are absent in vacuum.
static void air(float time){
    origin();
    bool snow=biome==4,fire=biome==3||biome==7;
    Color c=snow?0xdcf1ff:fire?0xff8134:biome==1?0xabbc6d:0xf7dfaf;
    for(int i=0;i<350;i++){
        unsigned k=hash(seed+7919*i);
        float speed=(.82f+.49f*jitter(k+567))*(snow?.17f:.086f);
        float u=time*speed+jitter(k+39);
        u-=__builtin_floorf(u);
        float x=(36+2*marginX)*jitter(k+15)+u*(fire?1.54f:4.34f)+.41f*fsin(8*u+i);
        float y=(27+2*marginZ)*jitter(k+16)+u*.6f;
        float z=snow?4.3f-4.9f*u:fire?u*3.86f:.51f+1.5f*u+.28f*fsin(i+u*6);
        if(!onscreen(x,y,z,.2f))continue;
        float radius=(snow?.053f:.039f)*(.95f+.83f*jitter(k+234));
        float dx=rx*radius,dy=-ry*radius,dz=radius*(snow?2.16f:1.28f);
        V v[]={{x+dx,y+dy,z},{x,y,z+dz},{x-dx,y-dy,z},{x,y,z-dz}};
        unsigned alpha=unsigned(clip(.56f*fsin(PI*u)+.25f*jitter(k))*(fire||snow?250:123));
        Color rgb=rgba(c,1)&0xffffff;
        for(int j=0;j<4&&countV<=MAX_VERTS-3;j++){
            vertex({x,y,z},rgb|(alpha<<24));
            vertex(v[j],rgb);vertex(v[(j+1)%4],rgb);
        }
    }
}

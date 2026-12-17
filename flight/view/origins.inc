// A moving inspection camera above the limb of a planet. The foreground
// vessel uses the same opaque hull, lighting and engine passes as the yard.
// The distant bodies sit behind the whole hull and share the orbital
// shaders. This scene owns neither simulation time nor campaign state.
namespace title {
static void disc(float x,float y,float radius,float w,float h,unsigned material,unsigned index){
    constexpr int indices[]={0,1,2,2,3,0};
    for(int k:indices){
        const unsigned u=k==1||k==2,v=k>=2;
        vertices[countV++]={2*(x+(u?radius:-radius))/w-1,1-2*(y+(v?-radius:radius))/h,
                            .5625f,255*u|(255*v<<8)|(index<<16)|(material<<24)};
    }
}
static void scene(float w,float h,float t,int hull,bool configuring){
    const bool narrow=w<900;
    const float drift=fsin(.19f*t),rock=fcos(.28f*t);
    const float yaw=-.71f+.15f*drift,tilt=.391f+.065f*rock;
    rx=fcos(yaw);ry=fsin(yaw);
    rise=fcos(tilt);dip=fsin(tilt);
    cx=cy=0;
    float span=narrow?.64f*w:.528f*w;
    if(span>h*(narrow?.58f:1.04f))span=h*(narrow?.58f:1.04f);
    if(configuring){
        span=(narrow?.29f:.315f)*w;
        if(span>(narrow?.20f:.73f)*h)span=h*(narrow?.20f:.73f);
    }
    const float zoom=span/25;
    sx=2*zoom/w;sy=2*zoom/h;
    originX=(configuring?(narrow?.565f:.549f):(narrow?.138f:.443f))+.012f*drift;
    originY=(configuring?(narrow?.845f:.05f):(narrow?.294f:-.106f))+.017f*rock;
    depthScale=.003f;
    origin();modelScale=7;
    yardLight=true;
    yard::ship(hull,true,false);
    yardLight=false;
    const float norm=rx*rx+ry*ry;
    cameraData[0]=1/sx;cameraData[1]=1/sy;
    cameraData[2]=rx/norm;cameraData[3]=ry/norm;
    cameraData[4]=originX;cameraData[5]=originY;
    cameraData[6]=rise;cameraData[7]=dip;
    cameraData[43]=float(hull);
    cameraData[44]=2;cameraData[45]=2.1f+.027f*t;
    cameraData[46]=-1;cameraData[47]=0;
    opaque=countV;

    // Leftward sunlight, blue gas giant, close crescent, passing moon.
    const float basis=w<h?w:h;
    cameraData[8]=-1;cameraData[9]=-.09f;cameraData[10]=-.42f;cameraData[11]=48.7f;
    cameraData[12]=-.58f;cameraData[13]=-1;cameraData[14]=-.17f;cameraData[15]=13.21f;
    cameraData[16]=-1;cameraData[17]=-.05f;cameraData[18]=-.41f;cameraData[19]=7.1f;
    if(!(narrow&&configuring)){
        disc((narrow?.309f:.522f)*w,(narrow?.157f:.195f)*h,basis*.165f,w,h,163,0);
        disc(w*.952f+basis*drift*.008f,h*(narrow?.016f:.018f),basis*.55f,w,h,174,0);
        disc(w*.699f+basis*.019f*drift,h*(narrow?.144f:.19f)+basis*.004f*rock,basis*.037f,w,h,176,2);
    }
    if(!narrow)disc(w*.69f,h*1.59f,h*.905f,w,h,170,1);
    yard::ship(hull,true,true,t,.52f+.08f*fsin(2.4f*t));

    // Fine drifting ice. Specks at distinct distances slide past the ship
    // at distinct speeds, occluded by the hull in the rear layer.
    for(unsigned i=0;i<185;++i){
        const float k=.5f+jitter(i*7+3);
        float a=.5f+jitter(i*7+27)-t*(.013f+.044f*k);
        a-=(int(a)-int(a<0));
        float u=a*2.2f-1.1f;
        float v=2.28f*jitter(i*7+88)+u*.28f;
        float size=.49f+k*k*1.95f;
        const float d=k<.8f?.554f:.394f;
        unsigned col=rgba(i%4?0xb7d8f6:0xffe6bf,1)&0xffffff;
        for(int j=0;j<4;++j){
            vertices[countV++]={u,v,d,col|(unsigned(34+85*k)<<24)};
            for(int s=0;s<2;s++){
                const float angle=(j+s)*PI*.5f;
                vertices[countV++]={u+size*fcos(angle)*2/w,v+size*fsin(angle)*2/h,d,col};
            }
        }
    }
}
}

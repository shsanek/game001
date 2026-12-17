namespace sector {
static float ship(int key){return float(readGame(SHIP,0,key));}
static bool visible(float x,float y,float extent){
    float u=(x-cx)*rx-(y-cy)*ry,v=(x-cx)*ry+(y-cy)*rx;
    return fabsf(u)<1.f/sx+extent && fabsf(v)*.78f<1.04f/sy+extent;
}
// Stars at two depths. Anchor each layer in world space so the camera's
// motion remains visible even far from stations and planets.
static void dust(float scale){
    for(int layer=0;layer<2;layer++){
        float parallax=layer?.34f:.12f;
        float size=layer?118.f:76.f;
        int cellX=int(__builtin_floorf(cx/size)),cellY=int(__builtin_floorf(cy/size));
        float zoom=(layer?18.f:13.f)+scale*.25f;
        float step=size*parallax*zoom;
        float aspect=sy/sx;
        int spread=int(fsqrt(1+aspect*aspect)*scale/sy/step)+2;
        if(spread>10)spread=10;
        for(int j=cellY-spread;j<=cellY+spread;j++)for(int i=cellX-spread;i<=cellX+spread;i++){
            unsigned cell=(unsigned(i)*125489u+unsigned(j)*786433u+layer)*197u;
            for(unsigned k=0;k<37;k++){
                unsigned seed=cell+k*5;
                float x=((i+jitter(seed)+.5f)*size-cx)*parallax*zoom/scale;
                float y=((j+jitter(seed+1)+.5f)*size-cy)*parallax*zoom/scale;
                if(fabsf(x*rx-y*ry)*sx>1.01f || fabsf(x*ry+y*rx)*sy>1.04f)continue;
                origin();ox=x;oy=y;depthBias=.25f;
                float w=(.6f+jitter(seed+2))*(layer?1.55f:1.04f)/scale;
                Color c=rgba(k%7?0x92beed:0xffcea5,.63f+.51f*jitter(seed+3));
                if(countV>=32000)return;
                vertex({-w,0,0},c);vertex({w,0,0},c);vertex({0,w,0},c);
                vertex({-w,0,0},c);vertex({w,0,0},c);vertex({0,-w,0},c);
            }
        }
    }
}
#include "chart.inc"
#include "intercept.inc"
static void ports(float scale,float t,int hover,bool lights){
    int n=int(readGame(GAME,0,TILES)),chosen=int(ship(GOAL_ID));
    for(int i=0;i<n;++i){
        float x=readGame(TILE,i,X),y=readGame(TILE,i,Z),r=readGame(TILE,i,RADIUS);
        if(!visible(x,y,2.4f*r))continue;
        if(chart::station(i))planets::station(x,y,r,t,lights);
        else planets::planet(i,x,y,r,t,r*scale,lights);
        if(!lights && (hover==i || chosen==i)){
            origin(x,y,0,t*.1f);
            depthBias=.04f;
            float radius=i==0 || i==7?1.96f:chart::station(i)?1.21f:1.42f;
            ring(r*radius,0,i==chosen?demo::gold:demo::ice,96,1.35f/scale,true);
        }
    }
}
static void course(float x,float y,float scale,float t,float hullScale,bool lights){
    float gx=ship(GOAL_X),gy=ship(GOAL_Z),dx=gx-x,dy=gy-y;
    float d=fsqrt(dx*dx+dy*dy);
    if(!d)return;
    dx/=d;dy/=d;
    Color c=ship(PAUSED)?0xeeb66c:0x79eaff;
    float gap=1.f/scale;
    // Clip the visible span before dashing. Cost stays bounded on long routes.
    if(!lights){
        float center=(cx-x)*dx+(cy-y)*dy;
        float span=fsqrt(1/(sx*sx)+1/(sy*sy))*1.36f;
        if(fabsf((cx-x)*dy-(cy-y)*dx)>span)return;
        float offset=ship(PAUSED)?0:t*2;
        offset-=int(offset);
        float a=2.3f*hullScale+offset*13*gap;
        if(a<center-span)a+=int((center-span-a)/(13*gap))*13*gap;
        float b=d-14*gap;
        if(b>center+span)b=center+span;
        origin(x,y);rc=dx;rs=dy;depthBias=-.15f;
        for(int k=0;a<b && k<2048;k++,a+=13*gap)tile(a,0,0,6.6f*gap,1.45f*gap,c);
    }
    if(!visible(gx,gy,16*gap) || d<2*hullScale)return;
    origin(gx,gy);depthBias=-.16f;
    if(lights)glow(0,0,0,21*gap,c,175);
    else{
        ring(10*gap,0,c,40,1.6f*gap);
        ball(0,0,0,2.7f*gap,2.7f*gap,2.7f*gap,c);
    }
}
static void courier(float x,float y,float t,float size,bool lights){
    if(!visible(x,y,size*6))return;
    origin(x,y);
    rc=ship(HEADING_X);rs=ship(HEADING_Z);
    modelScale=size;depthBias=-.2f;
    bool thrust=ship(UNDERWAY) && !ship(PAUSED);
    if(readGame(GAME,0,SYSTEMS)>0)return yard::flight(t,lights,thrust?.62f:0);
    demo::hull(t,lights,thrust?.62f:0);
    if(lights){
        if(!thrust)glow(-.4f,0,0,3.8f,0x438de3,69);
        else for(int j=-1;j<=1;j+=2){
            for(int i=1;i<=5;i++)glow(-1.68f-i*.52f,j*.79f,0,.92f,0x348bff,155-i*24);
        }
    }
}
#include "stellar.inc"
static void scene(float scale,float t,int hover,float preview){
    float x=ship(SHIP_X),y=ship(SHIP_Z);
    float size=.61f;
    if(size*scale<5.4f)size=5.4f/scale;
    dust(scale);
    if(readGame(GAME,0,SYSTEMS)>0){
        if(size*scale>23)size=23/scale;
        if(hover==-2)stellar::atlas(scale,t,int(preview));
        else stellar::local(scale,t,hover,size);
        return;
    }
    for(int pass=0;pass<2;pass++){
        cartography(scale,t,pass);
        ports(scale,t,hover,pass);
        if(ship(UNDERWAY))course(x,y,scale,t,size,pass);
        raiders::draw(scale,t,pass);
        courier(x,y,t,size,pass);
        if(!pass)opaque=countV;
    }
}
} // namespace sector

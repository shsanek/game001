// Local copy of the portable projection and primitive builders in Kokon.
// No shared state, objects or runtime dependency on that project.
constexpr float PI=3.14159265358979323846f;
inline float fsqrt(float v){ return __builtin_sqrtf(v); }
inline float fabsf(float v){ return __builtin_fabsf(v); }
inline float fsin(float x){
    x-=int(x/(PI*2))*(PI*2);
    if(x>PI)x-=PI*2;
    if(x<-PI)x+=PI*2;
    float t=x*(1.27323954f-0.405284735f*fabsf(x));
    return t*(.775f+.225f*fabsf(t));
}
inline float fcos(float x){return fsin(x+PI*.5f);}
struct V{float x,y,z;};
using Color=unsigned;
constexpr int MAX_VERTS=320000;
static Vertex vertices[MAX_VERTS];
static int countV;
static float ox,oy,oz,rc,rs,sx,sy,rx,ry,cx,cy,originY,originX;
static float rise,dip; // Orthographic tilt. The portrait camera is nearly level.
static float lum,modelScale,depthBias,depthScale;
static Color tint;
// World-space sunlight for orbiting architecture and the small asteroids.
// Other scenes keep their own illumination.
static V keyLight;
static bool orbitalLight;
static bool yardLight;
static void origin(float x=0,float y=0,float z=0,float a=0){
    ox=x-cx;oy=y-cy;oz=z;rc=fcos(a);rs=fsin(a);tint=0;lum=1;modelScale=1;depthBias=0;
}
static void vertex(V v,Color c){
    float x=ox+(v.x*rc-v.y*rs)*modelScale,y=oy+(v.x*rs+v.y*rc)*modelScale,z=oz+v.z*modelScale;
    float horizontal=x*rx-y*ry,forward=x*ry+y*rx;
    vertices[countV++]={originX+sx*horizontal,originY+sy*(z*rise-forward*dip),
        .5f-(forward*rise+z*dip)*depthScale+depthBias,c};
}
static int channel(float k){return k>255?255:int(k);}
static Color rgba(Color c,float l){
    if(tint){c=((c&0xfefefe)>>1)+((tint&0xfefefe)>>1);}
    l*=lum;
    return 0xff000000u|channel((c>>16)*l)|(channel(((c>>8)&255)*l)<<8)|(channel((c&255)*l)<<16);
}
static Color light(V a,V b,V c,Color col){
    if(yardLight)return (rgba(col,1)&0xffffff)|(247u<<24);
    V u={b.x-a.x,b.y-a.y,b.z-a.z},v={c.x-a.x,c.y-a.y,c.z-a.z};
    float x=u.y*v.z-u.z*v.y,y=u.z*v.x-u.x*v.z,z=u.x*v.y-u.y*v.x;
    float f=1/fsqrt(x*x+y*y+z*z+1e-14f);
    if(orbitalLight){
        float u=x*rc-y*rs,v=x*rs+y*rc;
        // Face the visible side of double-sided facets toward the camera.
        float d=((u*ry+v*rx)*rise+z*dip)<0?-f:f;
        float direct=d*(keyLight.x*u+keyLight.y*v+keyLight.z*z);
        float fill=.22f+.16f*fabsf(z)*f;
        return rgba(col,fill+(direct>0?direct*1.12f:0));
    }
    float bright=fabsf((x*rc-y*rs)*.41f+(x*rs+y*rc)*.26f-z*.84f)*f;
    return rgba(col,.35f+bright*.78f+fabsf(z)*f*.08f);
}
static void tri(V a,V b,V c,Color color){
    if(countV>MAX_VERTS-3)return;
    Color packed=light(a,b,c,color);vertex(a,packed);vertex(b,packed);vertex(c,packed);
}
static void quad(V a,V b,V c,V d,Color color){
    if(countV>MAX_VERTS-6)return;
    Color packed=light(a,b,c,color);
    vertex(a,packed);vertex(b,packed);vertex(c,packed);vertex(a,packed);vertex(c,packed);vertex(d,packed);
}
static void tile(float x,float y,float z,float w,float h,Color c){
    w*=.5f;h*=.5f;
    quad({x-w,y-h,z},{x+w,y-h,z},{x+w,y+h,z},{x-w,y+h,z},c);
}
static void box(float x,float y,float z,float w,float d,float h,Color c,float angle=0){
    float co=fcos(angle),si=fsin(angle);
    V a[4],b[4];
    for(int i=0;i<4;i++){
        float dx=(i==0||i==3?-.5f:.5f)*w,dy=(i<2?-.5f:.5f)*d;
        a[i]={x+dx*co-dy*si,y+dx*si+dy*co,z-h*.5f};
        b[i]={a[i].x,a[i].y,z+h*.5f};
    }
    for(int i=0;i<4;i++){int j=(i+1)&3;quad(a[i],a[j],b[j],b[i],c);}
    quad(b[0],b[1],b[2],b[3],c);
    quad(a[0],a[1],a[2],a[3],c);
}
static void cyl(float x,float y,float z,float r,float h,Color c,int sides=8,float top=-1){
    if(top<0)top=r;
    float low=z-h*.5f,high=z+h*.5f;
    V a={x+r,y,low},b={x+top,y,high};
    for(int i=1;i<=sides;i++){
        float da=i*PI*2/sides,dx=fcos(da),dy=fsin(da);
        V d={x+dx*r,y+dy*r,low},e={x+dx*top,y+dy*top,high};
        quad(a,b,e,d,c);tri(b,e,{x,y,high},c);a=d;b=e;
    }
}
static void ball(float x,float y,float z,float w,float d,float h,Color c,int sides=6){
    V a={x+w,y,z};
    for(int i=1;i<=sides;i++){
        float da=i*PI*2/sides;
        V b={x+w*fcos(da),y+d*fsin(da),z};
        tri(a,b,{x,y,z+h},c);tri(a,b,{x,y,z-h},c);a=b;
    }
}
static V unitV(V v,float len){
    float k=len/fsqrt(v.x*v.x+v.y*v.y+v.z*v.z+1e-16f);return {k*v.x,k*v.y,k*v.z};
}
static V crossV(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static V sumV(V a,V b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
static void rod(V a,V b,float radius,Color c,int sides=5){
    V n={b.x-a.x,b.y-a.y,b.z-a.z};
    V x=unitV(crossV(n,fabsf(n.x)+fabsf(n.y)>.0001f?V{0,0,1}:V{0,1,0}),radius);
    V y=unitV(crossV(n,x),radius),last=x;
    for(int i=1;i<=sides;i++){
        float d=i*PI*2/sides,p=fcos(d),q=fsin(d);
        V k={x.x*p+y.x*q,x.y*p+y.y*q,x.z*p+y.z*q};
        quad(sumV(a,last),sumV(b,last),sumV(b,k),sumV(a,k),c);last=k;
    }
}
static void ring(float r,float z,Color color,int seg=48,float width=.03f,bool dash=false){
    float x=1,y=0;
    for(int i=1;i<=seg;i++){
        float a=i*PI*2/seg,u=fcos(a),v=fsin(a);
        if(!dash||i%2)quad({r*x,r*y,z},{r*u,r*v,z},{(r-width)*u,(r-width)*v,z},{(r-width)*x,(r-width)*y,z},color);
        x=u;y=v;
    }
}
static unsigned hash(unsigned v){
    v^=v>>16;v*=0x7feb352d;v^=v>>15;v*=0x846ca68b;return v^(v>>16);
}
static float jitter(unsigned i){return (hash(i)&65535)/65535.f-.5f;}

// A small round light with distance falloff. The coordinate system matches
// vertex() and the alpha blend happens in a depth-tested translucent pass.
static int opaque;
static void glow(float x,float y,float z,float r,Color color,int strength){
    float px=ox+(x*rc-y*rs)*modelScale,py=oy+(x*rs+y*rc)*modelScale,pz=oz+z*modelScale;
    r*=modelScale;
    float along=px*ry+py*rx;
    float u=originX+sx*(px*rx-py*ry),v=originY+sy*(pz*rise-along*dip);
    float d=.5f-(along*rise+pz*dip+r*.22f)*depthScale+depthBias;
    Color rgb=rgba(color,1)&0xffffff;
    auto band=[&](float a,float b,int alpha,int fade){
        for(int i=0;i<16;i++){
            if(countV>MAX_VERTS-6)return;
            auto spoke=[&](int j,float radius,int opacity){
                float th=2*PI*j/16;
                vertices[countV++]={u+sx*r*radius*fcos(th),v+sy*r*radius*fsin(th),
                                    d,rgb|(unsigned(opacity)<<24)};
            };
            spoke(i,a,alpha);spoke(i,b,fade);spoke(i+1,b,fade);
            spoke(i+1,b,fade);spoke(i+1,a,alpha);spoke(i,a,alpha);
        }
    };
    band(0,.27f,strength,strength/3);band(.27f,1,strength/3,0);
}

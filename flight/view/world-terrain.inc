// Fixed world space. A jittered, shared height field spans both the combat
// area and its surroundings. Sample the simulation near each hex centre and
// feather only the slopes. The visible mesh carries no picking state.
using fieldView::marginX;
using fieldView::marginZ;
using fieldView::wide;
using planets::clip;
using planets::blend;
using planets::mix;
static float max2(float a,float b){return a>b?a:b;}
static float min2(float a,float b){return a<b?a:b;}
static float ramp(float a,float b,float v){
    float t=clip((v-a)/(b-a));return t*t*(3-2*t);
}
static float sq(float x){return x*x;}
static float noise(float x,float y,unsigned seed=0){
    int i=int(__builtin_floorf(x)),j=int(__builtin_floorf(y));
    unsigned k=seed+unsigned(i)+unsigned(j)*1987;
    float u=ramp(0,1,x-i),v=ramp(0,1,y-j);
    return blend(blend(jitter(k),jitter(k+1),u),blend(jitter(k+1987),jitter(k+1988),u),v);
}
struct Geology {
    Color earth,light,shale,cap,leaf;
};
static Geology bed;
static Geology palette(int id){
    switch(id){
        case 0:return {0x8c6140,0xd1a773,0x44332f,0xae7850,0xb49659};
        case 1:return {0x444437,0x8d8b5a,0x283336,0x667369,0x92a05e};
        case 3:return {0x662e26,0xcd7553,0x281f24,0x9a4632,0xdf7034};
        case 4:return {0x64798b,0xe7eff1,0x1b2c38,0x8097a1,0xc0caca};
        case 5:return {0x364b4b,0x98aaa1,0x1b252c,0x5b797d,0x909a62};
        case 7:return {0x453e43,0x958380,0x201e27,0x67636a,0x973b35};
        default:return {0x514c47,0x999590,0x222127,0x727274,0x98969b};
    }
}
struct Sample {float x,y,h;int type,rock;bool seen,occupied;};
static Sample cells[fieldView::maxCells];
static int biome;
static bool space;
static unsigned seed;
static float edge(float x,float y){return max2(fabsf(x)-11.64f-marginX,fabsf(y)-6.94f-marginZ);}
static bool onscreen(float x,float y,float z,float r){
    x-=cx;y-=cy;
    return fabsf(x*rx-y*ry)<1/sx+r && fabsf(z*rise-(x*ry+y*rx)*dip+originY/sy)<1/sy+r;
}
static void begin(int site,int location){
    space=site==ASTEROID;
    biome=space?8:location;
    seed=hash(unsigned(readGame(GAME,0,SEED))^unsigned(location)*175163u);
    bed=palette(biome);
    if(space){
        if(location==5)bed={0x55575c,0xb3b6b8,0x272d33,0x797e86,0};
        if(location==6)bed={0x61473a,0xa58267,0x282324,0x845d43,0};
        if(location==7)bed={0x343338,0x878386,0x181a1d,0x4e5057,0};
    }
    for(int id=0;id<fieldView::rows*fieldView::columns;id++){
        cells[id]={coord(id,X),coord(id,Z),coord(id,Y),int(coord(id,TERRAIN)),
                   int(coord(id,COVER)),bool(coord(id,VISIBLE)),coord(id,OCCUPANT)>=0};
    }
}
// 201..209 are soil, 211..219 split rock, 221..229 organic matter or masonry.
// Shade tags never affect the additive pass, which owns its alpha byte.
static void material(int start,int type){
    const unsigned tag=unsigned(type+biome)<<24;
    for(int i=start;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffffu)|tag;
}
struct Relief {V p; Color col;};
static float crater(float x,float y,float radius,float &ash){
    float r2=(x*x+y*y)/(radius*radius);
    if(r2>2)return 0;
    float u=fsqrt(r2);
    float rim=ramp(.62f,.93f,u)*ramp(1.37f,.94f,u);
    float bowl=ramp(.95f,.48f,u);
    ash+=rim*.48f-bowl*.37f;
    return min2(.15f,.12f*radius)*rim-min2(.12f,.18f*radius)*bowl;
}
static Relief sample(float x,float y){
    const float d=edge(x,y);
    float a=noise(.24f*x+.12f*y,.22f*y,seed),b=noise(.65f*x-.37f*y,.8f*y,seed+57);
    float c=noise(x*1.76f,y*2.56f,seed+117),h=0,shade=1,stone=0;
    float ash=0,scree=0,well=0;
    float grain=a+.57f*b+.33f*c,warp=.62f*b+.32f*c;
    float broken=d+2.6f*a+1.6f*b+.7f*c;
    float out=space?ramp(-.15f,2.f,d):ramp(-.22f,3.8f,d)*(.6f+.4f*ramp(-1,1.3f,broken));
    float exposure=ramp(-3.1f,3.3f,broken);
    // The overlap of neighbouring basis functions only affects a narrow
    // shoulder. Normalise at corners where three different levels meet.
    if(d<1.6f){
        int row=int(__builtin_floorf(y/1.5f))+fieldView::rows/2;
        float sum=0;
        for(int j=row-1;j<=row+2;j++){
            if(j<0||j>=fieldView::rows)continue;
            int col=int(__builtin_floorf(x*.57735027f+.25f-(j&1)*.5f))+fieldView::columns/2;
            for(int i=col-1;i<=col+1;i++){
                if(i<0||i>=fieldView::columns)continue;
                auto q=cells[j*fieldView::columns+i];
                float r=sq(q.x-x)+sq(q.y-y);
                if(r>2.8f)continue;
                float dist=fsqrt(r);
                float body=ramp(1.32f,.49f,dist+warp*.13f);
                h+=q.h*body;sum+=body;
                float influence=ramp(.98f,.39f,dist+warp*.35f);
                if(!wide&&!q.seen)shade*=1-.46f*body;
                if(q.type==ROUGH)scree+=influence;
                if(q.type==DIFFICULT)well+=influence;
                if(q.rock!=OPEN||q.occupied){
                    float occlusion=ramp(1.11f,.36f,dist);
                    shade*=1-(q.rock==OPEN?.37f:.61f)*occlusion;
                    stone+=occlusion;
                }
            }
        }
        h/=max2(.72f,sum);
    }
    float pigment=clip(.51f+.98f*grain+.25f*a);
    Color albedo=mix(bed.earth,bed.light,pigment);
    if(space){
        // Bowl, raised ejecta rim and overlapping satellite impacts.
        float wx=x+.14f*c,wy=y+.11f*b;
        h+=crater(wx+.43f,wy,2.51f,ash);
        h+=crater(wx+6.6f,wy+5.33f,1.51f,ash);
        h+=crater(wx-4.9f,wy-5.58f,1.16f,ash);
        h+=crater(wx-9.9f,wy+5.98f,1.59f,ash);
        h+=crater(wx+6.12f,wy-3.61f,.93f,ash);
        h+=crater(wx+10.41f,wy+.27f,.73f,ash);
        h+=crater(wx-5.22f,wy+1.06f,.81f,ash);
        if(wide){
            h+=crater(wx+17.2f,wy-7.63f,4.35f,ash);
            h+=crater(wx+13.6f,wy-5.15f,1.42f,ash);
            h+=crater(wx+20.4f,wy+5.6f,2.27f,ash);
            h+=crater(wx-14.47f,wy+8.87f,3.15f,ash);
            h+=crater(wx-21.64f,wy-2.37f,1.73f,ash);
            h+=crater(wx-14.7f,wy-9.14f,1.11f,ash);
        }
        h+=out*(.64f*grain+.48f*c-.52f);
        if(wide)ash*=1.52f;
        albedo=mix(bed.earth,bed.light,.47f+grain+ash);
    }else{
        // Scarps, tilted beds and a meandering low course through the plain.
        float channel=y+.31f*x+2.55f*a-.23f;
        if(wide){
            channel+=3.8f*fsin(x*.24f+y*.141f);
            float ridge=noise(.079f*x+.034f*y,.119f*y,seed+52)+.22f*b;
            albedo=mix(albedo,bed.shale,.51f*ramp(-.08f,.41f,ridge));
            shade*=.79f+.46f*ramp(-.39f,.17f,ridge+.39f*a);
        }
        float trace=ramp(2.16f,.21f,fabsf(channel));
        if(biome==0)albedo=mix(albedo,0xc09265,trace*.54f);
        if(biome==1)albedo=mix(albedo,0x383c28,ramp(.07f,.47f,a+.72f*b));
        if(biome==3)albedo=mix(albedo,0x402c27,ramp(.27f,.63f,.29f-a+c)*.82f);
        if(biome==4)albedo=mix(albedo,0xc3d2d3,ramp(-.3f,.21f,grain+.28f));
        if(biome==5)albedo=mix(albedo,0x254244,ramp(.77f,.21f,pigment)*.85f);
        if(biome==7)albedo=mix(albedo,0x6a2f28,ramp(.19f,.44f,b-.51f*a));
        float cliffs=.97f*(a+.58f*b)+.68f*ramp(.04f,.29f,a+.33f*b)-.31f;
        if(biome==3)cliffs*=1.24f;
        h+=out*(cliffs-.38f*trace+.71f*noise(x*.16f,y*.085f,seed+967));
        if(biome==5)h=blend(h,max2(h-.62f,-.47f),out);
    }
    h+=.043f*b+.045f*c-.033f-.065f*well;
    albedo=mix(albedo,bed.shale,.46f*scree+.79f*well+.37f*stone);
    albedo=mix(albedo,bed.shale,exposure*(.43f+.41f*b));
    if(wide&&!space){
        float fault=noise(.11f*x+.067f*y,.147f*y,seed+635);
        float fray=ramp(.14f,5.1f,d+fault*1.41f);
        h+=fray*(1.9f*fault+.49f*a);
        shade*=1+fray*(.24f+.71f*fault);
    }
    shade*=(space?.97f:.8f)*(1+.12f*h*(1-out)-.17f*exposure);
    return {{x,y,h},(rgba(albedo,shade)&0xffffffu)|(unsigned(201+biome)<<24)};
}
static void triangle(const Relief &a,const Relief &b,const Relief &c){
    if(countV>MAX_VERTS-3)return;
    vertex(a.p,a.col);vertex(b.p,b.col);vertex(c.p,c.col);
}
static Relief node(int i,int j,int cols,int rows,float spacing=.30f){
    unsigned k=seed+unsigned(i+921*j);
    float x=(i+.48f*jitter(k))*spacing,y=(j+.48f*jitter(k+17))*spacing;
    if(space){
        // Map the outer rings into a lopsided mass. The distortion starts
        // beyond the last legal centre. The unwarped centre keeps the grid.
        float u=fabsf(float(i)/cols),v=fabsf(float(j)/rows);
        if(wide){
            // Perturb only the outer fringe, preserving every playable hex.
            float band=ramp(.03f,5.3f,edge(x,y));
            float split=noise(x*.177f,y*.178f,seed+161);
            float bump=noise(x*.57f,y*.47f,seed+36)+.18f*jitter(k+18);
            float corners=ramp(.64f,1,u)*ramp(.54f,1,v);
            float reach=band*(5.3f*split+1.84f*bump+1.7f*fsin(.41f*x+.24f*y)-3.4f*corners);
            reach=max2(reach,-.8f*max2(edge(x,y),0));
            x+=reach*(i<0?-1:1)*u;
            y+=reach*(j<0?-1:1)*v;
        }else{
        float corners=ramp(.52f,1,u)*ramp(.42f,1,v);
        float distance=ramp(.82f,1.f,max2(u,v));
        float bump=noise(x*.45f,y*.45f,seed+36)+.41f*jitter(k+18);
        float stretch=distance*(.093f*bump-.113f*corners+.049f*fsin(y*.53f+x*.37f));
        // Secondary lobes around one large angled fracture. Neither
        // recess extends into the playable centres.
        float lobe=ramp(.21f,.97f,fsin(x*.35f+y*.29f+.3f))*distance;
        x*=1+stretch+.106f*lobe;
        y*=1+stretch+.093f*distance*fsin(x*.46f)+.16f*lobe;
        }
    }else{
        // Nonuniform tessellation continues all the way past the frustum
        // even at minimum zoom in a very wide or tall window.
        auto extend=[](float v,float border){
            float d=max2(fabsf(v)-border,0);
            if(wide){
                float far=max2(d-4.1f,0);
                return v+(v<0?-1:1)*(.054f*d*d+.49f*far*far);
            }
            return v+(v<0?-1:1)*.39f*d*d;
        };
        x=extend(x,12.5f+marginX);y=extend(y,7.6f+marginZ);
        float radius=wide?138.f:min2(121.f,21.f+1.6f*(1.f/sx+1.f/sy));
        if(i==cols||i==-cols)x=(i<0?-1:1)*max2(radius,58);
        if(j==rows||j==-rows)y=(j<0?-1:1)*max2(radius,58);
    }
    Relief v=sample(x,y);
    // Under the industrial foundations the earth is graded below the
    // concrete, including on an impact rim. Leave the outer scarp intact.
    if(fieldView::district)v.p.z=blend(v.p.z,min2(max2(v.p.z,-.064f),-.027f),ramp(1.05f,.17f,edge(x,y)));
    if(space && (i==cols||i==-cols||j==rows||j==-rows))
        v.p.z-=.36f+.61f*jitter(k+411);
    return v;
}
constexpr int rimSize=768;
static Relief rim[rimSize];
static int rimCount;
// Cache relief in world space. Only a new layout, changed footprints, or
// a transition between mesh resolutions requires a fresh geological sample.
// A four-bit outcode rejects whole off-screen quads without clipping seams.
static void wideEarth(){
    float area=4/(sx*sy*dip);
    const float step=area<600?.30f:area<1130?.41f:area<1730?.48f:.58f;
    const int cols=int((space?31.f:33.f)/step)+1;
    const int rows=int((space?21.f:23.f)/step)+1;
    static Relief nodes[223*155];
    static unsigned stored;
    static float spacing;
    static int region;
    static unsigned char footprint[fieldView::maxCells];
    static bool graded;
    bool rebuild=stored!=seed||spacing!=step||region!=biome||graded!=fieldView::district;
    graded=fieldView::district;
    for(int id=0;id<fieldView::maxCells;id++){
        const auto &s=cells[id];
        unsigned char tag=int(s.h*4+.5f)+4*s.type+16*s.rock+64*int(s.occupied);
        if(footprint[id]!=tag)rebuild=true;
        footprint[id]=tag;
    }
    stored=seed;spacing=step;region=biome;
    const int stride=cols*2+1;
    unsigned char flags[2][223];
    rimCount=space?4*(rows+cols):0;
    for(int j=-rows;j<=rows;j++){
        int next=(j+rows)&1,prev=1-next;
        for(int i=-cols;i<=cols;i++){
            int u=i+cols;
            Relief &v=nodes[(j+rows)*stride+u];
            if(rebuild)v=node(i,j,cols,rows,step);
            if(space){
                int seg=2*(rows+cols);
                if(j==-rows)rim[u]=v;
                if(i==cols)rim[2*cols+j+rows]=v;
                if(j==rows)rim[seg+cols-i]=v;
                if(i==-cols&&j!=-rows)rim[seg+2*cols+rows-j]=v;
            }
            float dx=v.p.x-cx,dz=v.p.y-cy;
            float a=dx*rx-dz*ry,b=v.p.z*rise-(dx*ry+dz*rx)*dip+originY/sy;
            // Keep a margin for oblique light and for the shadow pass.
            float ex=1/sx+1.35f,ey=1/sy+1.35f;
            flags[next][u]=(a < -ex?1:a>ex?2:0)|(b < -ey?4:b>ey?8:0);
            if(j==-rows||!u||(flags[next][u]&flags[next][u-1]&flags[prev][u]&flags[prev][u-1]))continue;
            const Relief *p=&v;
            if((i^j)&1){
                triangle(p[-stride-1],p[-stride],v);
                triangle(v,p[-1],p[-stride-1]);
            }else{
                triangle(p[-stride-1],p[-stride],p[-1]);
                triangle(p[-1],p[-stride],v);
            }
        }
    }
}
static void earth(){
    origin();
    if(wide)return wideEarth();
    const int cols=space?46:55,rows=space?31:39;
    Relief last[111],row[111];
    rimCount=0;
    for(int j=-rows;j<=rows;j++){
        for(int i=-cols;i<=cols;i++){
            int u=i+cols;
            row[u]=node(i,j,cols,rows);
            if(space){
                int seg=2*(rows+cols);
                if(j==-rows)rim[u]=row[u];
                if(i==cols)rim[2*cols+j+rows]=row[u];
                if(j==rows)rim[seg+cols-i]=row[u];
                if(i==-cols&&j!=-rows)rim[seg+2*cols+rows-j]=row[u];
                rimCount=2*seg;
            }
            if(j==-rows||i==-cols)continue;
            if((i^j)&1){
                triangle(last[u-1],last[u],row[u]);
                triangle(row[u],row[u-1],last[u-1]);
            }else{
                triangle(last[u-1],last[u],row[u-1]);
                triangle(row[u-1],last[u],row[u]);
            }
        }
        for(int u=0;u<=cols*2;u++)last[u]=row[u];
    }
}

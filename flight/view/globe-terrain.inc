// A cube sphere with a shared integer lattice on all six faces. Recursion
// is view-dependent, but sample directions never slide with the camera.
// An edge fan includes the actual intermediate vertices of finer neighbours.
namespace terrain {
constexpr int grid=8, side=512, maxTiles=378;
struct Coord {
    int x,y,z;
    Coord operator+(Coord b)const{return {x+b.x,y+b.y,z+b.z};}
    Coord operator*(int k)const{return {x*k,y*k,z*k};}
    Coord half()const{return {x/2,y/2,z/2};}
    unsigned key()const{return unsigned(((x+side)*1025+y+side)*1025+z+side)+1;}
    Vec point()const{return normalized(Vec{double(x),double(y),double(z)});}
};
struct Tile{Coord corner,u,v;};
static Tile tiles[maxTiles];
static int count;
struct Sample {unsigned id,stamp;Vertex v;};
constexpr unsigned slots=1<<17;
static Sample cache[slots];
static unsigned frame;
static void reset(){
    for(auto &s:cache)s.id=0;
}
static bool visible(Vec centre,double size){
    if(dot(centre,eyeDir)+size<horizon-.37)return false;
    Vec arm=centre*(radius+1.6)-eye;
    double d=-dot(arm,back),r=size*(radius+4)+2.5;
    return d+r>0&&__builtin_fabs(dot(arm,right))<d*halfX+r*(1+halfX)&&
           __builtin_fabs(dot(arm,up))<d*halfY+r*(1+halfY);
}
static void divide(Coord a,Coord u,Coord v,int step,double quality){
    if(count>maxTiles)return;
    const auto mid=a+(u+v)*(step/2);
    Vec n=mid.point();
    double width=step/__builtin_sqrt(double(mid.x*mid.x+mid.y*mid.y+mid.z*mid.z));
    if(!visible(n,width*.83))return;
    Vec arm=n*(radius+1)-eye;
    double span=norm(arm);
    // Keep detail where relief breaks the skyline. Discard progressively
    // smaller cells behind the horizon, outside the actual viewport.
    double facing=-dot(arm,n)/(span+.001);
    double bias=1+1.87*(1-globe::smooth(-.23,.26,facing));
    if(step>grid && width*radius*quality>span*bias){
        int next=step/2;
        for(int i=0;i<4;i++)divide(a+u*((i&1)*next)+v*((i>>1)*next),u,v,next,quality);
    }else{
        if(count<maxTiles)tiles[count]={a,u*(step/grid),v*(step/grid)};
        count++;
    }
}
static Sample *sample(Coord c,bool insert){
    unsigned key=c.key(),idx=hash(key)&(slots-1),free=slots;
    for(unsigned i=0;;i++,idx=(idx+1)&(slots-1)){
        Sample &s=cache[idx];
        if(s.id==key){
            if(insert)s.stamp=frame;
            return s.stamp==frame?&s:nullptr;
        }
        if(!s.id||s.stamp!=frame){
            if(free==slots)free=idx;
            if(!s.id||i>=5)break;
        }
    }
    if(!insert)return nullptr;
    Vec n=c.point();
    double h=height(n),wet=globe::moisture(seed,climate,n);
    // Encode the normal in the east/north tangent frame. The vertex
    // shader decodes before interpolation, including cells touching a pole.
    Vec east=globe::east(n),north=cross(n,east);
    auto slope=[&](Vec dir){
        return (lift(h)-lift(height(normalized(n+dir*(.36/radius)))))/.36;
    };
    Vec normal=normalized(Vec{slope(east),slope(north),1});
    unsigned sx=unsigned(7.5+7*normal.x),sy=unsigned(7.5+7*normal.y);
    unsigned color=(201u<<24)|unsigned((h+4)*28.3+.5)|(unsigned(wet*255+.5)<<8)|(sx<<16)|(sy<<20);
    Sample &s=cache[free];
    s={key,frame,packed(n*(radius+lift(h)),color)};
    return &s;
}
static void fan(Vertex o,Coord a,Coord b,Vertex pa,Vertex pb){
    auto d=a+b;
    if(!((d.x|d.y|d.z)&1)){
        auto m=d.half();
        auto s=sample(m,false);
        if(s){
            fan(o,a,m,pa,s->v);fan(o,m,b,s->v,pb);return;
        }
    }
    vertices[countV++]=o;vertices[countV++]=pa;vertices[countV++]=pb;
}
static void emit(const Tile &tile){
    Vertex rows[2][grid+1];
    const auto [corner,u,v]=tile;
    for(int j=0;j<=grid;j++){
        Vertex *cur=rows[j&1],*prev=rows[1-(j&1)];
        for(int i=0;i<=grid;i++){
            Coord c=corner+u*i+v*j;
            cur[i]=sample(c,true)->v;
            if(!i||!j)continue;
            Vertex a=prev[i-1],b=prev[i],d=cur[i-1],e=cur[i];
            if(!(i==1||i==grid||j==1||j==grid)){
                vertices[countV++]=a;vertices[countV++]=b;vertices[countV++]=e;
                vertices[countV++]=a;vertices[countV++]=d;vertices[countV++]=e;
                continue;
            }
            Coord s=c+u*(-1),t=c+v*(-1),r=s+v*(-1);
            // Diagonal to the opposite corner of each split edge. If two
            // sides meet a finer region, pick their common opposite vertex.
            const bool flip=(i==1&&j==1)||(i==grid&&j==grid);
            auto piece=[&](Vertex o,Coord p,Coord q,Vertex x,Vertex y,bool edge){
                if(edge)fan(o,p,q,x,y);
                else{vertices[countV++]=o;vertices[countV++]=x;vertices[countV++]=y;}
            };
            if(flip){
                if(i==1){piece(e,r,s,a,d,true);piece(e,r,t,a,b,true);}
                else{piece(a,s,c,d,e,true);piece(a,c,t,e,b,true);}
            }else if(i==grid&&j==1){
                fan(d,r,t,a,b);fan(d,t,c,b,e);
            }else if(i==1&&j==grid){
                fan(b,r,s,a,d);fan(b,s,c,d,e);
            }else{
                if(i==grid)piece(a,t,c,b,e,true);
                else piece(e,r,t,a,b,j==1);
                if(i==1)piece(e,r,s,a,d,true);
                else piece(a,s,c,d,e,j==grid);
            }
        }
    }
}
static int end;
static void build(){
    if(++frame==0){reset();frame=1;}
    double quality=26;
    do{
        count=0;
        Coord axis[]={{1,0,0},{0,1,0},{0,0,1}};
        for(int i=0;i<3;i++)for(int s=-1;s<=1;s+=2){
            auto u=axis[(i+1)%3],v=axis[(i+2)%3];
            divide((axis[i]*s+(u+v)*(-1))*side,u,v,side*2,quality);
        }
        quality*=.875;
    }while(count>maxTiles);
    // Publish every boundary before a neighbouring tile inspects its edge.
    for(int i=0;i<count;i++){
        auto [a,u,v]=tiles[i];
        for(int j=0;j<grid;j++){
            sample(a+u*j,true);sample(a+v*(j+1),true);
            sample(a+v*grid+u*(j+1),true);sample(a+u*grid+v*j,true);
        }
    }
    for(int i=0;i<count;i++)emit(tiles[i]);
    end=countV;
}
static Vec decoded(Vertex p){return {p.x,p.y,(.5-p.z)*256};}
// Möller-Trumbore against the exact displayed ocean/land triangles. Only
// clicks cast rays. A near summit hides both land and the far hemisphere.
static double pick(double x,double y){
    Vec ray=right*x+up*y-back;
    double best=1e8;
    for(int i=0;i<end;i+=3){
        Vec a=decoded(vertices[i]),b=decoded(vertices[i+1])-a,c=decoded(vertices[i+2])-a;
        Vec h=cross(ray,c),s=eye-a;
        double det=dot(b,h);
        if(__builtin_fabs(det)<1e-12)continue;
        // A ray on a shared edge (notably a meridian through either
        // pole) can round just outside both accepted barycentric ranges.
        constexpr double eps=1.e-9;
        double u=dot(s,h)/det;
        if(u< -eps||u>1+eps)continue;
        Vec q=cross(s,b);
        double v=dot(ray,q)/det;
        if(v< -eps||v+u>1+eps)continue;
        double t=dot(c,q)/det;
        if(t>0&&t<best)best=t;
    }
    return best==1e8?-1:best;
}
} // namespace terrain

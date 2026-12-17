// Sweep a profile between two cross sections. On a turn the two panels
// use the identical section, including the bevel, footing and cap. The
// usual ship material keeps the grain and depth pass in world space.
struct WallStrip {
    V a,b,u,v;
    bool left,right;
    V at(bool end,float y,float z)const{
        V p=end?b:a,n=end?v:u;
        return {p.x+n.x*y,p.y+n.y*y,z};
    }
    void face(float y,float z,float s,float t,Color c)const{
        const V p=at(false,y,z),q=at(true,y,z),r=at(true,s,t),d=at(false,s,t);
        // A 60-degree return around a single solid hex can taper to
        // exactly one point on the inner edge. Avoid a zero-area normal.
        const bool start=squared(p.x-q.x,p.y-q.y)<.000001f;
        const bool end=squared(r.x-d.x,r.y-d.y)<.000001f;
        if(start&&end)return;
        if(start)tri(p,r,d,c);
        else if(end)tri(p,q,r,c);
        else quad(p,q,r,d,c);
    }
    void end(bool last,float y,float s,float z,float t,float bevel,Color c)const{
        quad(at(last,y,z),at(last,s,z),at(last,s-bevel,t),at(last,y,t),c);
    }
    void band(float y,float s,float z,float t,Color c,float bevel=0)const{
        face(y,z,y,t,c);
        face(s,z,s,t-bevel,c);
        if(bevel>0)face(s,t-bevel,s-bevel,t,c);
        face(y,t,s-bevel,t,c);
        if(left)end(false,y,s,z,t,bevel,c);
        if(right)end(true,y,s,z,t,bevel,c);
    }
};
static WallStrip profile(const Facade& f){
    const auto &a=nodes[f.from],&b=nodes[f.to];
    return {a.p,b.p,a.normal,b.normal,a.in<0,b.out<0};
}
// Offsetting an edge by 3/4 of a world unit reaches the solid cell
// centres exactly. Opposite ribbons on a one-cell wall then share a
// spine instead of overshooting each other at the tips.
static void masonry(const Facade& f){
    origin();
    const int first=countV;
    WallStrip wall=profile(f);
    const Color trim=town?bone:copper;
    wall.band(-.75f,.126f,-.82f,.46f,deep,.042f);
    wall.band(-.75f,.093f,.46f,.52f,iron);
    wall.band(-.75f,.112f,.52f,.57f,trim,.021f);
    if(f.low){
        wall.band(-.75f,.069f,.57f,.735f,steel,.067f);
        wall.face(-.168f,.736f,-.103f,.736f,iron);
        wall.face(-.142f,.737f,-.118f,.737f,trim);
    }else{
        const auto &a=nodes[f.from],&b=nodes[f.to];
        wall.left|=a.in>=0 && walls[a.in].low;
        wall.right|=b.out>=0 && walls[b.out].low;
        const float h=f.height;
        wall.band(-.75f,.004f,.57f,h-.486f,shell);
        wall.band(-.75f,.16f,h-.486f,h-.374f,accent,.034f);
        wall.band(-.75f,.115f,h-.374f,h-.14f,deep);
        wall.band(-.75f,.212f,h-.14f,h+.023f,town?bone:steel,.073f);
        wall.face(-.75f,h+.025f,-.187f,h+.025f,iron);
    }
    finish(first);
}

// In the rectangular districts the end of a horizontal course owns the
// corner. Its return stops flush against that course. The offset is
// different for the wall, the projecting plinth and the coping.
struct StreetWall {
    V p;
    float span,radius;
    bool across,left,right;
    void course(float z,float depth,float height,Color c)const{
        float d=(depth*.5f-radius)*(across?1:-1);
        slab((right-left)*d*.5f*(across&&rc<0?-1:1),0,z,span+(left+right)*d,depth,height,c);
    }
};
template<class Horizontal>
static StreetWall streetWall(int i,int j,bool across,float radius,Horizontal horizontal){
    const V a=map[i].p,b=map[j].p;
    const auto column=[](int k){return (k%columns-columns/2)*pitch;};
    auto meets=[&](int k){
        return map[i].wall()&&part(k,LOT_WALL)&&map[k].p.z==a.z&&horizontal(k)!=across;
    };
    if(across){
        bool l=meets(i-columns)||meets(i+columns),r=meets(j-columns)||meets(j+columns);
        float x=l?column(i)-radius:a.x-pitch*.5f;
        float y=r?column(j)+radius:b.x+pitch*.5f;
        return {{(x+y)*.5f,a.y,a.z},y-x,radius,true,l,r};
    }
    bool l=meets(i-columns),r=meets(j+columns);
    float x=a.y-(l?1.5f-radius:.75f),y=b.y+(r?1.5f-radius:.75f);
    return {{column(i),(x+y)*.5f,a.z},y-x,radius,false,l,r};
}

// Mine guards can run in any of the six directions. Use only mutually
// surveyed solid neighbours on the same level. Each arm ends exactly at
// the midpoint, so no geometry or light can cross an unobserved cell.
static bool guard(int i){
    return part(i,LOT_BENCH)&&(mine||wild||((town||model)&&!map[i].zone))&&
        coord(i,PIPE_END)<0&&coord(i,STAIR_TO)<0&&coord(i,PROP_SCORCH)<=0;
}
static void guardrail(int i){
    const SiteCell &a=map[i];
    int arms=0;
    for(int k=0;k<6;k++){
        int next=a.to[k];
        if(guard(next)&&a.p.z==map[next].p.z)arms|=1<<k;
    }
    if(!arms){
        if(!lights)barrier(pitch-.231f);
        else if(room(2))halo(0,0,.731f,.886f,ice,91);
        return;
    }
    const bool end=(arms&(arms-1))==0;
    for(int k=0;k<6;k++)if(arms&(1<<k)){
        V q=map[a.to[k]].p,d=unitV(offset(q,a.p),1),n={-d.y,d.x,0};
        const V p=end?sumV(a.p,suits::mul(d,-.75f)):a.p;
        if(!lights){
            origin(0,0,a.p.z);
            const int start=countV;
            for(int side=-1;side<=1;side+=2){
                int steps=1;
                while(!(arms&(1<<((k+6+steps*side)%6))))++steps;
                // cot(theta/2) for the angle to the next arm on this
                // side. Branches therefore share the same centre too.
                constexpr float slope[]={0,pitch,1/pitch,0,-1/pitch,-pitch,0};
                V m=sumV(n,suits::mul(d,side*slope[steps]));
                WallStrip run={p,middle(a.p,q),m,n,end,false};
                auto layer=[&](float r,float z,float h,Color c){
                    float y=side*r;
                    run.face(y,z,y,h,c);
                    run.face(0,h,y,h,c);
                    if(end)run.end(false,0,y,z,h,0,c);
                };
                layer(.355f,0,.277f,steel);
                layer(.234f,.277f,.55f,paint);
                layer(.279f,.55f,.644f,seal);
                run.face(.048f*side,.646f,.119f*side,.646f,brass);
            }
            finish(start);
        }
        if(!end)continue;
        origin(a.p.x,a.p.y,a.p.z);
        rc=d.x;rs=d.y;
        if(lights){
            if(room(2))halo(-.56f,0,.731f,.681f,amber,82);
        }else{
            slab(-.56f,0,.398f,.179f,.648f,.57f,clay);
            glass(-.56f,0,.712f,.091f,.342f,.054f,amber);
        }
    }
}

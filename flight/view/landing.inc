// A short-lived transport in the same world, light and depth passes as the
// suits. The aft sill is the local origin. +X points down the ramp.
namespace landing {
using namespace suits;
using sites::ramp;
static V sill;
static float height(float t){
    float approach=1-ramp(-.42f,.75f,t);
    return 3.65f*approach+9*ramp(2.21f,3.04f,t)+.04f*fsin(19*t)*ramp(.51f,.72f,t)*ramp(.97f,.72f,t);
}
static void locate(){
    float x=100,y=100,far=-100;
    for(int i=0;i<readGame(GAME,0,CREW_COUNT);i++){
        const int c=int(readGame(UNIT,i,CELL));
        if(c<0)continue;
        x=sites::min2(x,coord(c,X));
        y=sites::min2(y,coord(c,Z));
        far=sites::max2(far,coord(c,Z));
    }
    sill={x-2.46f,(far+y)*.5f,.47f};
    if(fieldView::towerFloor>=0){
        sill={coord(int(readGame(UNIT,0,ENTRY_CELL)),X)-6.5f,0,.47f};
    }else if(fieldView::precinct){
        if(!district18::town&&!district18::mine)sill={-34.31f,district18::precinct19::gateY,0};
        else sill.x=sites::min2(-33.2f,sill.x);
    }
}
// Three staggered files clear the ramp before spreading out. Send the
// outer ranks first so the last arrivals never walk through a settled row.
static bool deploy(V &p,V &look,float &walk,float &stride,int actor,float t){
    float dy=p.y-sill.y,dx=p.x-sill.x;
    auto file=[](float d){return fabsf(d)<1.17f?0:d>0?1:-1;};
    float lane=.68f*file(dy);
    int rank=0;
    for(int i=0;i<readGame(GAME,0,CREW_COUNT);i++){
        const int c=int(readGame(UNIT,i,CELL));
        if(c<0)continue;
        float offset=coord(c,Z)-sill.y;
        if(file(offset)!=file(dy))continue;
        if(fabsf(offset)>fabsf(dy)||(fabsf(offset)==fabsf(dy)&&i<actor))rank++;
    }
    bool sleeve=fieldView::precinct&&sill.z==0;
    float delay=(sleeve?.03f:.92f)+(fieldView::precinct?.118f:.18f)*rank+.034f*(file(dy)+1);
    if(t<delay)return false;
    float length=fsqrt(dx*dx+dy*dy);
    float duration=sites::min2(2.37f-delay,.29f+length*.146f);
    float u=(t-delay)/duration;
    if(u>=1)return true;
    float a=1-u;
    float travel=u<.8f?u/.9f:1-a*a/.36f;
    float turn=fieldView::precinct?sites::max2(.19f,1-5.8f/dx):.24f;
    float bend=ramp(turn,1,travel);
    p.x=sill.x-.27f+(dx+.27f)*travel;
    p.y=sill.y+lane+(dy-lane)*bend;
    float ground=fieldView::district?.008f:sites::sample(p.x,p.y).p.z+.008f;
    p.z=sleeve?.008f:sites::blend(.495f,ground,sites::clip((p.x-sill.x)/1.71f));
    float b=sites::clip((travel-turn)/(1-turn));
    V forward=unitV({dx+.27f,(dy-lane)*(fieldView::precinct?6/(1-turn):7.89f)*b*(1-b),0},1);
    walk=1-ramp(.78f,1,u);
    look=unitV(blend(forward,look,ramp(.79f,1,u)),1);
    stride=length*travel*(2*PI/1.53f)+.72f*actor;
    return true;
}
constexpr Color ivory=steel|0xdbe0d9,navy=steel|0x244662,sea=steel|0x157c98,
                rubber=hide|0x18202b,trim=gilt|0xcd8a42,blue=lamp|0x54f1fe,
                sun=lamp|0xff9638,glass=pane|0x174766;
static void hull(float hatch,float lift,float t){
    // Faceted pressure shell and wraparound cockpit. The last ring is
    // left open, with inset jambs around a real recess in the shuttle.
    const float x[]={-5.73f,-5.24f,-4.24f,-3.65f,-3.44f,-1.34f,-1.22f,-.21f,0};
    const float w[]={.51f,.98f,1.26f,1.29f,1.33f,1.35f,1.37f,1.38f,1.29f};
    const float roof[]={.76f,1.16f,1.99f,2.13f,2.19f,2.15f,2.14f,2.10f,2.02f};
    V a[8],b[8];
    for(int i=0;i<9;i++){
        float l=i<2?.13f:-.17f,h=roof[i],r=w[i];
        V row[]={{x[i],-.78f*r,l},{x[i],.78f*r,l},{x[i],r,l+.25f},{x[i],r,h*.72f},
                 {x[i],r*.72f,h},{x[i],-r*.72f,h},{x[i],-r,h*.72f},{x[i],-r,l+.25f}};
        for(int j=0;j<8;j++)b[j]=row[j];
        for(int j=0;j<8;j++){
            int k=(j+1)%8;
            Color c=j==0?rubber:j==1||j==7?navy:j==2||j==6?sea:ivory;
            if(i==2&&j>=3&&j<=5)c=glass;
            if(i==4||i==6)c=j<2?rubber:trim;
            if(i==8)c=navy;
            if(!i)face(b[j],b[k],{x[i]-.16f,0,.47f},navy);
            else panel(a[j],a[k],b[k],b[j],c);
        }
        for(int j=0;j<8;j++)a[j]=b[j];
    }
    auto rib=[](V a,V b,float w,Color c){flute(a,b,w,w,c,6);};
    for(int s=-1;s<=1;s+=2){
        rib({-5.22f,.33f*s,1.19f},{-4.23f,.47f*s,2.f},.034f,ivory);
        rib({-4.24f,.89f*s,2.f},{-5.23f,.71f*s,1.17f},.046f,navy);
        rib({-3.59f,.83f*s,2.17f},{-.29f,.92f*s,2.12f},.068f,navy);
        rib({-3.25f,.82f*s,2.19f},{-2.66f,.84f*s,2.19f},.029f,blue);
        rib({-.01f,1.18f*s,.04f},{-.01f,1.18f*s,1.57f},.161f,navy);
        rib({.033f,1.20f*s,1.52f},{.033f,.91f*s,1.91f},.151f,navy);
        rib({.116f,1.084f*s,.02f},{.116f,1.084f*s,1.63f},.048f,sun);
        rib({.116f,1.084f*s,1.63f},{.116f,.86f*s,1.85f},.048f,sun);
        panel({-.66f,1.08f*s,-.08f},{0,1.08f*s,-.08f},{0,1.08f*s,1.9f},{-.66f,1.08f*s,1.9f},iron);
        // Two swept outriggers with a ducted lift fan at each corner.
        for(int i=0;i<2;i++){
            float dx=i?-.78f:-3.78f,y=(i?2.45f:2.16f)*s;
            V root={dx-.78f,1.17f*s,1.31f},tip={dx-.48f,y,1.021f};
            V back={dx+.52f,y,1.02f},heel={dx+.79f,1.2f*s,1.32f};
            panel(root,tip,back,heel,navy);
            rib(root,tip,.11f,ivory);rib(back,heel,.12f,trim);
            V hub={dx,y,0};
            const Section fan[]={{-.06f,.42f,.42f,rubber},{.1f,.52f,.52f,navy},
                {.22f,.55f,.55f,blue},{.43f,.64f,.64f,iron},{1.15f,.67f,.67f,navy},
                {1.26f,.68f,.68f,trim},{1.49f,.65f,.65f,ivory},{1.56f,.59f,.59f,sea},
                {1.56f,.44f,.44f,ivory},{1.45f,.40f,.40f,rubber}};
            loft(heading(hub,0),fan,12,true,true);
            for(int j=0;j<9;j++){
                float angle=j*2*PI/9+s*t*8.15f;
                face({dx,y,1.48f},{dx+.39f*fcos(angle),y+.39f*fsin(angle),1.52f},
                     {dx+.38f*fcos(angle+.39f),y+.38f*fsin(angle+.39f),1.47f},chain);
            }
            rib({dx,y,1.45f},{dx,y,1.58f},.133f,trim);
            rib({dx,y,1.57f},{dx,y,1.61f},.071f,blue);
            V foot={dx+.05f,1.62f*s,-.43f+.41f*lift};
            rib({dx,1.21f*s,.31f},foot,.079f,chain);
            rib({dx-.22f,foot.y,foot.z},{dx+.22f,foot.y,foot.z},.085f,rubber);
        }
        V root={-1.42f,1.14f*s,1.86f},top={-.22f,1.54f*s,2.66f},heel={-.01f,1.32f*s,1.44f};
        face(root,top,heel,sea);
        rib(root,top,.048f,ivory);rib(top,heel,.067f,navy);
        rib(top,blend(top,heel,.15f),.049f,sun);
    }
    for(int s=-1;s<=1;s+=2){
        for(int j=0;j<3;j++){
            float a=-2.95f+.51f*j;
            V p={a,1.375f*s,1.17f},q={a+.31f,1.375f*s,1.17f};
            rib(p,q,.128f,rubber);
            rib(sumV(p,{0,.056f*s,0}),sumV(q,{0,.056f*s,0}),.089f,glass);
            rib(sumV(p,{0,.124f*s,.015f}),sumV(q,{0,.124f*s,.015f}),.017f,blue);
        }
        rib({-3.45f,1.36f*s,.78f},{-1.22f,1.38f*s,.78f},.057f,ivory);
        rib({-3.45f,1.36f*s,.61f},{-1.22f,1.38f*s,.61f},.026f,trim);
    }
    for(int i=0;i<7;i++){
        float u=-1.24f+.13f*i,h=2.166f-i*.006f;
        rib({u,-.57f,h},{u,.57f,h},.046f,iron);
    }
    rose({-2.35f,0,2.193f},{.93f,0,0},{0,.67f,0},{0,0,.081f},navy);
    rose({-2.35f,0,2.217f},{.72f,0,0},{0,.53f,0},{0,0,.106f},trim);
    rib({.016f,-.92f,1.95f},{.016f,.92f,1.95f},.136f,ivory);
    rib({.134f,-.77f,1.91f},{.134f,.77f,1.91f},.035f,blue);
    panel({-.64f,-1.2f,0},{-.64f,1.2f,0},{-.64f,1.2f,2.07f},{-.64f,-1.2f,2.07f},rubber);
    float angle=hatch*1.83f;
    auto rampPoint=[&](float x,float y,float off=0){
        return V{.038f+x*fsin(angle)-off*fcos(angle),y,x*fcos(angle)+off*fsin(angle)};
    };
    panel(rampPoint(0,-1),rampPoint(0,1),rampPoint(1.81f,1),rampPoint(1.81f,-1),navy);
    for(int i=0;i<11;i++){
        float x=.08f+i*.155f;
        rib(rampPoint(x,-.93f),rampPoint(x,.93f),.038f,chain);
    }
    for(int s=-1;s<=1;s+=2){
        rib(rampPoint(0,s),rampPoint(1.81f,s),.08f,trim);
        for(int j=0;j<6;j++){
            float x=j*.292f;
            rib(rampPoint(x,s*.89f,.04f),rampPoint(x+.16f,s*.89f,.04f),.033f,sun);
        }
    }
}
static void shuttle(float t,bool lights){
    float h=height(t),push=sites::max2(ramp(1.15f,.52f,t),ramp(1.97f,2.37f,t));
    float x=sill.x-h*.48f,y=sill.y,z=sill.z+h;
    origin(x,y,z);
    if(!lights){
        float open=ramp(.55f,.94f,t)*ramp(2.26f,1.92f,t);
        hull(open,ramp(.08f,1.7f,h),t);
        return;
    }
    for(int s=-1;s<=1;s+=2){
        ship::halo(.13f,s*1.09f,1.15f,.64f,0xff963d,62);
        ship::halo(-.21f,s*1.54f,2.64f,.38f,0xff963d,123);
        for(int i=0;i<2;i++){
            float dx=i?-.78f:-3.78f,dy=(i?2.45f:2.16f)*s;
            float thrust=push*(.94f+.06f*fsin(39*t+i*5+s));
            Color light=sites::space?0x9d8aff:0x50cfff;
            ship::halo(dx,dy,0,1.23f,light,96);
            for(int k=0;k<12;k++){
                float u=k/12.f;
                float down=u*sites::min2(z,(sites::space?3.7f:2.4f)*thrust);
                ship::halo(dx,dy,-down,.51f*(1-u*.58f),k<5?0xcffaff:light,int(thrust*98*(1-u)));
            }
            ship::halo(dx,dy,.06f-z,1.71f,light,int(94*thrust*ramp(3,0,h)));
            // Dust hangs low in air. In vacuum only ballistic grains fan
            // out, with slower, taller arcs and no suspended cloud.
            for(int j=0;j<34;j++){
                unsigned k=hash(j+83*i+s*59);
                float age=(t-.096f-.61f*(j/34.f))*(sites::space?.68f:1.04f);
                if(t>2)age=(t-1.98f-.38f*(j/34.f))*1.68f;
                if(age<0||age>=1)continue;
                float a=j*2.39f,reach=.26f+age*(2.45f+2.18f*jitter(k));
                float above=.072f+age*(1-age)*(sites::space?3.24f:1.29f)*(1+jitter(k+1));
                float u=dx+reach*fcos(a),v=dy+reach*fsin(a);
                float alpha=fsin(PI*age);
                if(!sites::space)
                    ship::halo(u,v,above-z,.46f+1.23f*age,sites::bed.light,int(51*alpha));
                ship::halo(u,v,above-z,.047f+.038f*jitter(k+7),sites::space?0xb7d2ef:0xffdea1,int(202*alpha));
            }
        }
    }
}
} // namespace landing

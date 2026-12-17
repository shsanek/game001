// Irt hulls are grown around a violet resonator. In plan the scout has
// two long forward tines, the escort two wide, recurved pairs of sails.
// Both keep their negative space and luminous edges at overview scale.
namespace irtShips {
constexpr Color sea=0x22cfbf,edge=0x94ffe0,ink=0x163658,deep=0x176475,
                iris=0xb079ff,bone=0xeaffd1,amethyst=0x664bb3;
static void chamber(float x,float y,float z,float r,bool lights,float t){
    if(lights){
        glow(x,y,z+r,1.9f*r,iris,185);
        glow(x,y,z+r,.8f*r,bone,212);
        return;
    }
    ball(x,y,z,r,r,r*.75f,ink,10);
    ball(x,y,z+r*.28f,r*.85f,r*.85f,r*.83f,amethyst,10);
    ball(x,y,z+r*.58f,r*.48f,r*.48f,r*.61f,iris,8);
    ball(x,y,z+r,r*.16f,r*.16f,r*.27f,bone,6);
    for(int i=0;i<6;++i){
        float a=t*.3f+i*PI/3;
        ball(x+r*.86f*fcos(a),y+r*.86f*fsin(a),z+.41f*r,.12f*r,.12f*r,.18f*r,edge);
    }
}
static void nursery(float x,float y,float scale,float t,bool lights,bool close,bool guard){
    if(!visible(x,y,2+14/scale))return;
    origin(x,y,0,t*.045f);
    depthBias=-.096f;
    if(!close || scale<8){
        // Three tuning prongs distinguish the beacon from a bounty.
        modelScale=1/scale;
        if(lights){glow(0,0,.7f,17,sea,125);return;}
        ring(7,0,edge,24,1.55f);
        ball(0,0,.24f,3,3,1,iris);
        for(int i=0;i<3;i++){
            const float a=PI*(2*i/3.f-.5f),u=fcos(a),v=fsin(a);
            tri({6*u-2*v,6*v+2*u,0},{12*u,12*v,.2f},{6*u+2*v,6*v-2*u,0},sea);
        }
        return;
    }
    modelScale=guard ? 1.22f : 1;
    chamber(0,0,.24f,.46f,lights,t);
    if(!lights){
        ring(.68f,.18f,edge,48,.025f);
        ring(.8f,.1f,sea,36,.094f,true);
        ring(.94f,.035f,deep,36,.074f);
    }
    for(int i=0;i<6;++i){
        const float a=PI*i/3,u=fcos(a),v=fsin(a);
        const float h=.41f+.16f*fsin(t*1.6f+i);
        const V crown={1.44f*u,1.44f*v,h},hub={.4f*u,.4f*v,.2f};
        if(lights){
            glow(crown.x,crown.y,h,.42f,sea,172);
            continue;
        }
        rod(hub,crown,.045f,ink);
        for(int s=-1;s<=1;s+=2){
            const V b={.91f*u-.4f*s*v,.91f*v+.4f*s*u,.05f};
            const V c={1.05f*u-.17f*s*v,1.05f*v+.17f*s*u,.44f};
            tri(hub,b,c,deep);tri(b,c,crown,sea);
            rod(b,crown,.024f,edge);
            rod(c,crown,.031f,edge);
            rod(c,hub,.027f,sea);
        }
        ball(crown.x,crown.y,h,.075f,.075f,.1f,bone);
        if(guard)rod(crown,{crown.x*.82f,crown.y*.82f,h+.46f},.036f,iris);
    }
}
static void wing(int side,float x0,float y0,float x1,float y1,float bend,float sweep,
                 float width,float h,float t,bool lights){
    V left{},spine{},right{};
    for(int i=0;i<=10;i++){
        const float u=i*.1f,k=4*u*(1-u),w=width*(k+.19f*(1-u));
        const float x=x0+(x1-x0)*u+bend*k,y=(y0+(y1-y0)*u+sweep*k)*side;
        const float z=.04f+h*u+.05f*fsin(2*t+3*u);
        if(lights){
            if(i==10)glow(x,y,z,.48f,edge,191);
            continue;
        }
        const float dx=x1-x0+4*bend*(1-2*u),dy=side*(y1-y0+4*sweep*(1-2*u));
        const auto n=unitV({-dy,dx,0},w);
        const V a{x+n.x,y+n.y,z},b{x,y,z+w*.75f},c{x-n.x,y-n.y,z};
        if(i){
            quad(left,a,b,spine,side>0 ? sea : deep);
            quad(spine,b,c,right,side>0 ? deep : sea);
            quad(left,right,c,a,ink);
            rod(side>0?left:right,side>0?a:c,.032f,edge,4);
            rod(b,spine,.025f,i%4==0 ? bone : sea,4);
            if(i%3==0)rod(b,side>0?a:c,.017f,ink,4);
        }
        left=a;spine=b;right=c;
    }
}
static void vessel(int id,float x,float y,float scale,float t,bool lights,bool guard,bool track){
    if(!visible(x,y,2+14/scale))return;
    origin(x,y);
    depthBias=-.182f;
    if(track && !lights)ring(1.42f+6/scale,0,demo::gold,36,1.4f/scale,true);
    rc=readGame(FLEET,id,FLEET_DX);rs=readGame(FLEET,id,FLEET_DZ);
    modelScale=scale<12 ? 8.5f/scale : .71f;
    chamber(0,0,.1f,guard?.54f:.38f,lights,t);
    if(!lights){
        ring(guard?.59f:.44f,.14f,sea,24,.055f);
        ball(-.65f,0,0,.51f,.27f,.21f,deep);
        ball(-.68f,0,.13f,.46f,.19f,.17f,sea);
        ball(-.78f,0,.25f,.19f,.072f,.12f,bone);
        if(guard)ball(.66f,0,.02f,.53f,.21f,.14f,sea);
    }else glow(-1.16f,0,.09f,1.04f,iris,194);
    for(int s=-1;s<=1;s+=2){
        if(!lights){
            // Forked, tapering wake, opposite the actual flight vector.
            const float l=-1.87f-.17f*fsin(5*t);
            tri({-.75f,.08f*s,.1f},{-.9f,.24f*s,0},{l,.32f*s,0},iris);
            tri({-.76f,.13f*s,.1f},{-.91f,.19f*s,.08f},{l+.26f,.27f*s,.03f},bone);
        }
        if(guard){
            wing(s,.67f,0,-.8f,1.91f,.51f,.16f,.34f,.34f,t,lights);
            wing(s,-.75f,.08f,.52f,1.72f,-.5f,.14f,.22f,.13f,t,lights);
        }else{
            wing(s,-.79f,.06f,1.78f,.21f,-.05f,.51f,.24f,.3f,t,lights);
            wing(s,-.75f,.08f,-1.2f,.98f,.15f,.03f,.14f,.1f,t,lights);
        }
    }
}
}

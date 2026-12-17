#include "irt.inc"
// The same world-space heading drives the hull and the engine wake. Miniature
// brass spires distinguish a fixed hideout from its moving red pennant.
namespace raiders {
constexpr Color garnet=0x9a2736, red=0xee4938, coal=0x28212c, brass=0xcb8f5e, ember=0xff994a;
static void hideout(float x,float z,float scale,bool lights,bool deserted){
    if(!visible(x,z,2))return;
    origin(x,z);
    modelScale=scale<9 ? 9/scale : 1;
    depthBias=-.068f;
    const Color light=deserted?demo::steel:0xffbc59;
    if(lights){
        if(!deserted){
            glow(0,0,1.42f,.56f,ember,144);
            if(scale>25)glow(.62f,.35f,.2f,.34f,ember,112);
        }
        return;
    }
    demo::stone(0,0,-.23f,.94f,.49f,109,0x514452);
    cyl(0,0,.14f,.66f,.2f,coal,8,.55f);
    ring(.58f,.25f,deserted?demo::steel:brass,8,.035f);
    if(scale>25){
        // A stepped gallery, braces over exposed rock, outlying skerries
        // and a short lit landing pier. Keep these out of the overview.
        cyl(0,0,.27f,.41f,.08f,0x574044,8,.34f);
        ring(.36f,.312f,brass,8,.018f);
        for(int i=0;i<8;i++){
            float a=i*PI/4,u=fcos(a),v=fsin(a);
            demo::stone(.78f*u,.68f*v,-.17f,.17f+jitter(i)*.16f,.19f,i+88,0x605565);
            demo::stone(1.13f*u,.94f*v,-.19f+jitter(i)*.62f,.08f,.055f,i+112,0x776a6f);
            box(.64f*u,.64f*v,.064f,.23f,.095f,.13f,0x655464,a);
            box(.55f*u,.55f*v,.275f,.09f,.074f,.06f,brass,a);
            rod({.22f*u,.22f*v,.32f},{.48f*u,.48f*v,.27f},.018f,brass);
            if(i%2)continue;
            rod({.12f*u,.12f*v,.81f},{.41f*u,.41f*v,.51f},.046f,coal);
            rod({.13f*u,.13f*v,.68f},{.41f*u,.41f*v,.49f},.022f,brass);
        }
        for(int i=0;i<6;i++)box(.36f+i*.054f,.2f+i*.031f,.27f,.045f,.17f,.07f,
                                 i%2?demo::steel:coal,.52f);
        for(int s=-1;s<=1;s+=2)
            box(.53f-s*.05f,.3f+s*.088f,.32f,.44f,.018f,.021f,light,.52f);
    }
    for(int i=0;i<5;i++){
        float a=i*PI/2,u=i?.45f*fcos(a):0,v=i?.45f*fsin(a):0;
        float h=i?.42f:.77f,w=i?.093f:.16f;
        cyl(u,v,h*.5f+.18f,w,h,0x866356,6);
        cyl(u,v,.21f+h,w*1.16f,.12f,coal,6);
        cyl(u,v,.38f+h,w*1.23f,.32f,garnet,6,0);
        if(scale>25){
            cyl(u,v,.26f+h,w*1.22f,.029f,brass,6);
            cyl(u,v,.19f+h,w*1.19f,.034f,light,6);
            for(int j=0;j<6;j++){
                const float a=j*PI/3;
                rod({u+w*fcos(a),v+w*fsin(a),.3f},
                    {u+w*fcos(a),v+w*fsin(a),.25f+h},.018f,coal);
            }
        }
    }
    if(!deserted){
        cyl(0,0,1.32f,.013f,.18f,brass,5);
        ball(0,0,1.42f,.055f,.055f,.1f,ember);
    }
}
static void hull(float time,bool lights,bool leaving){
    const Color signal=leaving?brass:0xff6147;
    using demo::shell;
    for(int s=-1;s<=1;s+=2){
        if(lights){
            glow(-1.28f,s*.33f,0,.83f,signal,208);
            glow(-1.12f,s*.33f,.08f,.32f,0xffdb9f,177);
            glow(.44f,s*.68f,.19f,.32f,ember,128);
            continue;
        }
        // Folded vanes sweep backwards into a crescent. Alternating red
        // panels and a bright leading rib keep the profile at map scale.
        const V nose{.93f,.1f*s,.07f}, hinge{.28f,.8f*s,.2f}, tip{-1.36f,1.27f*s,.43f};
        const V center{-.63f,.19f*s,.04f},tail{-.86f,.78f*s,.11f};
        tri(center,nose,hinge,red);
        tri(center,hinge,tail,garnet);
        tri(hinge,tail,tip,red);
        rod(nose,hinge,.037f,brass);
        rod(hinge,tip,.037f,brass);
        rod(center,hinge,.019f,coal);
        shell(-1.12f,.64f,s*.32f,0,0,.22f,.13f,.19f,.1f,coal);
        shell(-1.16f,-.89f,s*.32f,0,0,.24f,.24f,.21f,.2f,brass);
        shell(-1.19f,-1.1f,s*.32f,0,0,.22f,.25f,.19f,.21f,coal);
        shell(-.87f,-.35f,s*.32f,.04f,.05f,.21f,.17f,.18f,.15f,0x635059);
        for(int i=0;i<3;i++)
            box(-.8f+.14f*i,.37f*s,.217f,.074f,.2f,.04f,coal);
        box(-.21f,.39f*s,.15f,.065f,.17f,.04f,brass);
        box(-.12f,.39f*s,.15f,.035f,.17f,.04f,ember);
        rod({.63f,.19f*s,.15f},{1.32f,.07f*s,.091f},.02f,brass);
        rod({-.32f,.68f*s,.16f},{-.83f,.94f*s,.28f},.026f,coal);
        ball(.31f,s*.8f,.2f,.071f,.066f,.1f,brass);
        const float reach=.11f*fsin(7*time+s);
        shell(-1.9f+reach,-1.17f,s*.32f,0,0,.014f,.19f,.02f,.16f,red);
        shell(-1.63f+reach,-1.18f,s*.32f,.05f,.05f,.02f,.14f,.02f,.14f,ember);
    }
    if(lights)return;
    shell(-.87f,.61f,0,0,0,.32f,.37f,.21f,.23f,garnet);
    shell(.61f,1.62f,0,0,-.04f,.37f,.03f,.23f,.07f,red);
    shell(-.22f,.33f,0,.17f,.25f,.2f,.21f,.21f,.11f,coal);
    shell(.33f,.71f,0,.25f,.12f,.21f,.09f,.11f,.07f,0xffbf67);
    box(-.13f,0,.373f,.06f,.3f,.023f,brass);
    box(.32f,0,.36f,.025f,.26f,.023f,brass);
    tri({-.86f,0,.21f},{-.76f,0,.8f},{-.26f,0,.21f},coal);
    rod({-.54f,0,.16f},{-.76f,0,.8f},.036f,brass);
    ball(-.76f,0,.8f,.065f,.065f,.09f,ember);
}
static void draw(float scale,float t,bool lights){
    const int n=int(readGame(GAME,0,GROUPS));
    const int track=int(readGame(FLEET,-1,FLEET_TRACK));
    for(int id=0;id<n;id++){
        auto get=[&](int key){return float(readGame(FLEET,id,key));};
        if(get(FLEET_IRT)>0){
            const bool guard=get(FLEET_IRT)==IRT_MANTLE;
            irtShips::nursery(get(FLEET_BEACON_X),get(FLEET_BEACON_Z),scale,t,lights,get(FLEET_BASE)==1,guard);
            if(get(FLEET_VISIBLE)==1)
                irtShips::vessel(id,get(FLEET_X),get(FLEET_Z),scale,t,lights,guard,track==id);
            continue;
        }
        if(get(FLEET_BASE)==1)
            hideout(get(FLEET_BASE_X),get(FLEET_BASE_Z),scale,lights,get(FLEET_RESULT)==VICTORY);
        const int strength=int(get(FLEET_STRENGTH));
        if(strength>=7 && get(FLEET_RESULT)==ONGOING){
            origin(get(FLEET_BEACON_X),get(FLEET_BEACON_Z));
            depthBias=-.09f;
            float radius=(10+1.6f*fsin(3*t+id))/scale;
            if(lights)glow(0,0,.33f,1.4f*radius,ember,124);
            else{
                ring(radius,.36f,ember,6,1.2f/scale);
                for(int n=0;n<(strength-5)/2;n++)
                    ball((n-((strength-5)/2-1)*.5f)*4/scale,0,.4f,1.45f/scale,1.45f/scale,.08f,brass,4);
            }
        }
        if(get(FLEET_VISIBLE)!=1)continue;
        float x=get(FLEET_X),z=get(FLEET_Z);
        float size=scale<10 ? 5.2f/scale : .52f;
        if(!visible(x,z,5*size))continue;
        bool leaving=get(FLEET_STATE)==GOING_HOME;
        origin(x,z);
        depthBias=-.18f;
        if(!lights&&!leaving){
            Color cue=track==id ? demo::gold : 0xff7261;
            float radius=1.1f+7/scale;
            // Small brackets leave the approaching player's silhouette clear.
            for(int s=-1;s<=1;s+=2){
                for(int d=-1;d<=1;d+=2){
                    V a={s*radius,0,0},b={s*(radius-2/scale),0,0};
                    V c={s*radius*.73f,d*radius*.46f,0};
                    tri(a,b,c,cue);
                }
            }
        }
        rc=get(FLEET_DX);rs=get(FLEET_DZ);
        modelScale=size*(strength>=7?1.32f:1);
        depthBias=-.182f;
        hull(t,lights,leaving);
    }
}
} // namespace raiders

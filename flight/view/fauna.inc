// The extra organs are anchored to the same rolling body, tilting head or
// swaying crown as each animal. Keep the outline even in the distant LOD.
constexpr Color flash=lamp|0x80faff,plume=hide|0x276d85,pearl=lamp|0xfff8bf,
    pollen=lamp|0xd7ff52,sprig=hide|0x6bb562;
static void crest(Track& pose,const Frame& f,float t){
    if(pose.form==WILD_ELDER){
        // A pale ruff, with three long cheek locks framing a darker face.
        for(int s=-1;s<=1;s+=2)for(int j=0;j<4;++j){
            V a=f.at(-.066f,s*.119f,.081f-.064f*j);
            V b=f.at(-.394f-.035f*j,s*(.291f+.055f*j),.427f-.16f*j);
            blade(a,b,mul(f.x,.114f),mul(f.y,.108f),coal,j==3?rust:cream,.6f);
        }
    }
    if(pose.form!=WILD_SPECIAL)return;
    const bool warn=pose.phase==WILD_WARNING,call=pose.phase==WILD_RELEASE;
    const float flare=warn?.61f+.066f*fsin(4*t):call?.46f:.135f;
    const float height=warn?.73f:call?.83f:.52f;
    for(int s=-1;s<=1;s+=2){
        V a=f.at(-.113f,s*.034f,.121f);
        V mid=f.at(-.282f,s*flare*.61f,height*.62f);
        V b=f.at(-.359f,s*flare,height+.041f*fsin(t*3));
        blade(a,b,mul(f.y,.128f),mul(f.x,.097f),coal,pose.phase?flash:plume,.49f);
        blade(mid,f.at(-.499f,s*flare*.88f,height-.12f),mul(f.y,.071f),mul(f.x,.062f),plume,flash);
        flute(a,mid,.059f,.041f,plume);
        flute(mid,b,.046f,.024f,flash);
        bulb(heading(b,0),.059f,.059f,.091f,pose.phase?pearl:flash);
        pose.signal(b);
    }
    if(call&&!studio)for(int j=0;j<3;++j){
        // Three travelling sound fronts, centred on the lifted crest.
        const float u=t*.41f+j/3.f-__builtin_floorf(t*.41f+j/3.f);
        V center=f.at(-.189f,0,.62f+.37f*u);
        for(int i=0;i<16;++i){
            const auto spoke=[&](int k,float w){
                float a=PI*k*.125f,r=.19f+.74f*u-w;
                return sumV(center,{r*fcos(a),r*fsin(a),0});
            };
            const float w=.053f*(1-u);
            panel(spoke(i,0),spoke(i+1,0),spoke(i+1,w),spoke(i,w),flash);
        }
    }
}
static void carapace(Track& pose,const Frame& f,float t){
    if(pose.form==WILD_ELDER){
        for(int s=-1;s<=1;s+=2)for(int i=-1;i<=1;++i){
            V a=f.at(.284f*i,s*.225f,.418f);
            V b=f.at(.36f*i-.045f,s*.448f,.902f-.17f*fabsf(i));
            blade(a,b,mul(f.x,.189f),mul(f.y,.111f),shell,ivory,.63f);
        }
    }
    if(pose.form!=WILD_SPECIAL)return;
    // The folded scales rise like sails, then spread into a radial roof.
    const bool warn=pose.phase==WILD_WARNING,spread=pose.phase==WILD_RELEASE;
    const float r=spread?1.02f:warn?.693f+.053f*fsin(4*t):.433f;
    const float h=spread?.77f:warn?1.304f:.964f;
    for(int i=0;i<8;++i){
        const float a=PI*(i+.5f)*.25f,u=fcos(a),v=fsin(a);
        V root=f.at(.28f*u,.25f*v,.538f);
        V tip=f.at(r*u,r*v,h+.116f*fsin(t*3)*warn);
        V width=mul(sub(mul(f.y,u),mul(f.x,v)),spread?.321f:.194f);
        V ridge=mul(sub(mul(f.z,.53f),sumV(mul(f.x,u),mul(f.y,v))),.129f);
        blade(root,tip,width,ridge,deep,pose.phase?mint:jade,.72f);
        V p=sumV(blend(root,tip,.72f),ridge);
        flute(root,p,.044f,.039f,jade,4);
        flute(p,tip,.042f,0,pearl,4);
        if(i%2==0)pose.signal(tip);
    }
}
static void flower(Track& pose,const Frame& f,float t,bool sun){
    const bool warn=pose.phase==WILD_WARNING,active=pose.phase==WILD_RELEASE;
    if(pose.form==WILD_ELDER){
        for(int j=0;j<7;++j){
            const float a=2*PI*j/7+.14f*fsin(t),u=fcos(a),v=fsin(a);
            V w=sub(mul(f.y,v),mul(f.z,u));
            blade(f.at(-.144f,.087f*u,.087f*v),f.at(.028f,.773f*u,.773f*v),
                  mul(w,.222f),mul(f.x,.091f),vine,sun?cream:ivory,.75f);
            blade(f.at(.151f,.135f*u,.135f*v),f.at(.348f,.392f*u,.392f*v),
                  mul(w,.059f),mul(f.x,.063f),sun?ember:velvet,sun?pearl:nectar);
        }
    }
    if(pose.form!=WILD_SPECIAL)return;
    if(sun){
        // Twin satellites separate from the seed head, then swing across
        // the corolla to release two shorter bursts.
        for(int s=-1;s<=1;s+=2){
            const float a=active?t*1.35f:.44f*fsin(1.45f*t);
            const float u=fcos(a)*s,v=fsin(a)*s,r=warn?.776f:active?.632f:.399f;
            V core=f.at(.248f,r*u,r*v);
            flute(f.at(.107f,.12f*u,.12f*v),core,.064f,.022f,ember);
            bulb(heading(core,0),.141f,.151f,.146f,plume,8,true);
            bulb(heading(offset(core,f.x,.058f),0),.126f,.123f,.13f,pose.phase?flash:pearl,7,true);
            for(int j=0;j<6;++j){
                const float b=PI*j/3+t;
                V tip=offset(offset(core,f.y,.251f*fcos(b)),f.z,.251f*fsin(b));
                flute(core,tip,.084f,0,flash,4);
            }
            pose.signal(core);
        }
        return;
    }
    for(int i=0;i<5;++i){
        const float a=i*.4f*PI+.17f*fsin(t),u=fcos(a),v=fsin(a);
        const float r=warn?.641f+.06f*fsin(t*3):active?.807f:.399f;
        V stem=f.at(.02f,.173f*u,.173f*v);
        V pod=f.at(active?.131f:.339f,r*u,r*v);
        flute(stem,pod,.057f,.031f,sprig,5);
        const float w=warn?.145f:.09f;
        bulb(heading(pod,0),w,w,w*1.12f,pollen,7,true);
        pose.signal(pod);
        if(active&&!studio)for(int j=0;j<4;++j){
            const float q=t*.37f+j*.25f-__builtin_floorf(t*.37f+j*.25f);
            const float b=a+q*1.45f,x=(.117f+q*.81f);
            const V mote=sumV(pod,{x*fcos(b),x*fsin(b),.44f*q});
            bulb(heading(mote,0),.037f,.048f,.047f,pollen,4);
        }
    }
}

// Describe a visible, selected animal on the board. The rim uses the
// actual contact test for the dome. A pollen cloud crosses height steps.
struct Display {
    int cell=-1,phase=0,species=0,radius=0;
    explicit Display(int selected){
        if(selected<0)return;
        const int id=int(coord(selected,OCCUPANT));
        if(id<0 || readGame(UNIT,id,WILD_PHASE)<=WILD_IDLE)return;
        cell=selected;
        phase=int(readGame(UNIT,id,WILD_PHASE));
        species=int(readGame(UNIT,id,SPECIES));
        radius=int(readGame(UNIT,id,WILD_RADIUS));
    }
    bool inside(int id) const {
        return id>=0 && (id==cell || (species==SHELLBACK ? contact(cell,id)>0 : hexDistance(cell,id)<=radius));
    }
    void mark(int id,int actor,float time) const {
        if(cell<0 || !coord(id,VISIBLE))return;
        if(species==SPARKPAW && actor>=0 && readGame(UNIT,actor,SPECIES)==SPARKPAW &&
           readGame(UNIT,actor,WILD_FORM)==WILD_YOUNG && readGame(UNIT,actor,MORALE)!=FLEEING &&
           readGame(UNIT,actor,TAUNT_SOURCE)<0 && !readGame(UNIT,actor,STUN_TURNS)){
            // These indicate the source, not a promised route past blockers.
            origin(coord(id,X),coord(id,Z),coord(id,Y));
            const V dir=unitV({coord(cell,X)-coord(id,X),coord(cell,Z)-coord(id,Z),0},1);
            rc=dir.x;rs=dir.y;
            depthBias=-.00126f;
            for(int j=0;j<2;++j){
                const float x=.619f+.166f*j+.04f*fsin(6*time);
                for(int s=-1;s<=1;s+=2)
                    quad({x,s*.146f,.03f},{x+.121f,0,.03f},{x+.042f,0,.03f},{x-.079f,s*.146f,.03f},
                        phase==WILD_WARNING ? 0xffc859 : 0x85ffff);
            }
            return;
        }
        if((species!=SHELLBACK && species!=NEEDLEBLOOM) || !inside(id))return;
        origin(coord(id,X),coord(id,Z),coord(id,Y));
        depthBias=-.00127f;
        const Color tone=species==SHELLBACK?0x56ffd6:0xd9fc61;
        for(int k=0;k<6;++k){
            if(inside(neighbor(id,k)))continue;
            const auto cornerAt=[&](float f,float r){
                return blend(corner(k,r,.03f),corner(k+1,r,.03f),f);
            };
            const float edge=phase==WILD_WARNING?.17f:.02f;
            quad(cornerAt(edge,.991f),cornerAt(1-edge,.991f),
                 cornerAt(1-edge,.914f),cornerAt(edge,.914f),tone);
        }
    }
};

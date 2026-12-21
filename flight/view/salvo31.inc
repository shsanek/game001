// The angular marks describe gun traverse. They are deliberately short,
// not a range circle. Blue chevrons follow velocity even in a skidding turn.
static void guides(const Craft& s,int show){
    if(show==-2||s.health<=0)return;
    V center=offset(s.pos,{0,0,1},-.07f*s.length);
    auto point=[&](float a,float r){return offset(center,dir(a),r*s.length);};
    const bool automatic=s.get(NAV_AUTO_ENABLED)&&!s.power(PW_HIDDEN);
    for(int g=0;g<NAV_GROUPS;g++){
        bool pair=s.power(PW_BARRELS,g)>1;
        float a=s.get(NAV_CENTER,g),arc=s.get(NAV_HALF_ARC,g);
        // The gold sight is only the instrument being inspected. Other
        // batteries retain their own arcs and solutions simultaneously.
        bool focus=show>=0?show==g:s.get(NAV_TRACK_GROUP)==g;
        bool pending=s.get(NAV_PENDING,g);
        bool active=focus||pending||(automatic&&s.get(NAV_ARMED,g)&&s.get(NAV_AIM_TARGET,g)>0);
        float r=pair?.64f:.715f;
        bool ready=active&&(pending||s.get(NAV_REASON,g)==NAV_OK);
        Color c=!active?0x90b4d5:focus||pending?(ready?0xffc167:0xe98e6b):(ready?0x8af3bd:0x69c4b5);
        float alpha=active?.78f:.25f;
        int n=pair?40:28;
        for(int i=0;i<n;i++){
            float u=a-arc+2*i*arc/n,v=u+2*arc/n;
            ribbon(point(u,r),point(v,r),active?.105f:.064f,c,alpha,alpha);
            if(i%2==0){
                float tick=i==n/2?.045f:i%4==0?.021f:.011f;
                ribbon(point(u,r),point(u,r+tick),.092f,c,alpha,alpha*.55f);
            }
        }
        for(int i=-1;i<=1;i+=2){
            float b=a+i*arc;
            ribbon(point(b, r-.055f),point(b,r+.045f),.14f,c,alpha,alpha);
            if(active)ribbon(point(b,r+.045f),point(b,r+1.6f),.094f,c,.63f,0);
        }
        // Arc strength and recharge vary independently in each quadrant.
        float charge=s.power(PW_FIELD,g)/clip(s.power(PW_FIELD_MAX,g),1,10000);
        // The duty share widens this sector immediately, before the next
        // simulation tick adds any charge to it.
        float line=.067f+.236f*s.power(PW_SHARE,g);
        for(int i=0;i<32;i++){
            float u=a+PI*(i-16)/65.f;
            float radius=.552f;
            V p=point(u,radius),q=point(u+PI/65.f,radius);
            ribbon(p,q,line,charge<.14f?0xed644a:0x69c8ff,.11f+.31f*charge,.11f+.31f*charge);
        }
    }
    if(s.get(NAV_RESULT)!=NAV_LIVE)return;
    // Running light at the end of the bow (stern in reverse) traces its
    // own path. It still sweeps an arc during a turn on the spot.
    const float end=s.get(NAV_TARGET_SPEED)<0 || (!s.get(NAV_TARGET_SPEED) && s.get(NAV_SPEED)<0)?-1:1;
    auto tip=[&](int i){
        V p{s.get(NAV_PLOT_X,i),s.get(NAV_PLOT_Z,i),s.length*.024f};
        return offset(p,dir(s.get(NAV_PLOT_HEADING,i)),end*.55f*s.length);
    };
    constexpr Color mint=0x84ffba;
    auto width=[](V p){return clip(dot(sub(p,eye),forward)*2.65f/focal,.13f,.61f);};
    V a=tip(0);
    for(int i=1;i<=20;i++){
        V b=tip(i);
        if(dot(sub(b,a),sub(b,a))>1.e-6f)
            ribbon(a,offset(a,sub(b,a),.68f),width(b),mint,.92f,.86f);
        a=b;
    }
    V nose=dir(s.get(NAV_PLOT_HEADING,20));
    for(int i=-1;i<=1;i+=2){
        V wing=offset(a,{-nose.y,nose.x,0},i*.035f*s.length);
        ribbon(offset(wing,nose,-.065f*s.length),a,width(a)*1.45f,mint,.95f,1);
    }
    V vel{s.get(NAV_VX),s.get(NAV_VZ),0};
    float speed=s.get(NAV_PATH_SPEED);
    if(speed<.15f)return;
    V axis=unitV(vel,1);
    a=offset(s.pos,axis,.51f*s.length);
    a.z=.084f*s.length;
    V b=offset(a,vel,1.44f);
    ribbon(a,b,width(b),0x6dd8ff,.95f,.75f);
    for(int i=-1;i<=1;i+=2){
        V side=mul(V{-axis.y,axis.x,0},i*.031f*s.length);
        ribbon(offset(sumV(b,side),axis,-.058f*s.length),b,width(b)*1.5f,0xa6ecff,.87f,.99f);
    }
}

static void field(const Craft& s,int sector,V hit,float age,float damage){
    float life=clip(1-age/1.05f);
    float intensity=life*(.56f+.44f*clip(damage/22));
    float a=PI*.5f*sector;
    V impact=unitV(sub(hit,s.pos),1);
    const Color blue=s.id?0x58eccd:0x49b6ff;
    // Divide by the polar radius of the actual hit ellipse, so a change
    // of hull does not turn the four true 90-degree sectors into equal
    // pieces of the ellipse's eccentric anomaly.
    auto cell=[&](int i,int j){
        float u=a+(i-12)*(PI/48),e=(j-8)*.1275f;
        float x=fcos(u),y=fsin(u);
        float extent=.59f/fsqrt(x*x/(s.length*s.length)+y*y/(s.width*s.width));
        V p=s.point(x*extent*fcos(e),y*extent*fcos(e),s.width*.485f*fsin(e));
        float h=clip(1-fabsf(j-8.f)/8);
        V local=unitV(sub(p,s.pos),1);
        float d=fsqrt(clip(2-2*dot(local,impact),0,4));
        float wave=clip(1-fabsf(d-1.82f*age)*7);
        float edge=clip(1-fabsf(dot(local,unitV(sub(eye,p),1))));
        return Vertex{p.x,p.y,p.z,unsigned(255*h*intensity*clip(.14f+.61f*wave+.19f*edge))};
    };
    for(int i=0;i<24;i++)for(int j=0;j<16;j++){
        Vertex l=cell(i,j),m=cell(i+1,j),n=cell(i+1,j+1),o=cell(i,j+1);
        auto p=[](Vertex v){return V{v.x,v.y,v.z};};
        auto v=[&](Vertex q){emit(p(q),blue,q.rgba/255.f);};
        if(countV+6>MAX_VERTS)return;
        v(l);v(m);v(n);v(l);v(n);v(o);
        if(i%4==0||i==23)ribbon(i==23?p(m):p(l),i==23?p(n):p(o),.095f,blue,.56f*intensity,.56f*intensity);
        if(j%4==0)ribbon(p(l),p(m),.095f,blue,.45f*intensity,.45f*intensity);
    }
    V glow=offset(s.pos,sub(hit,s.pos),1.16f);
    flash(glow,11*life,blue,.88f*life);
    flash(glow,4*life,0xd1ffff,life);
}

static void spall(V hit,int g,float age,float damage){
    float life=clip(1-age/1.32f);
    flash(hit,11*life,0xff6030,life*.75f);
    flash(hit,4*life,0xffca64,life*.93f);
    for(int i=0;i<22+int(clip(damage,0,42));i++){
        unsigned k=i*19+g*701;
        V speed=mul({jitter(k),jitter(k+1),jitter(k+2)},20+16*jitter(k+4));
        V end=offset(hit,speed,age+.07f);
        ribbon(end,offset(end,speed,-.107f),.133f,i%3?0xff822c:0xffe399,life,0,.37f);
        flash(end,.41f,0xe6421b,.64f*life);
    }
}

static void salvo(const Craft& s,const Craft* all){
    for(int group=0;group<4;group++){
        auto get=[&](int k){return s.get(k,group);};
        float age=get(NAV_SHOT_AGE);
        if(age<0)continue;
        float hitAge=get(NAV_HIT_AGE);
        if(hitAge>=0&&hitAge<1.32f){
            const Craft& target=all[int(get(NAV_HIT_TARGET))];
            V hit{get(NAV_HIT_X),get(NAV_HIT_Z),0};
            int sector=int(get(NAV_HIT_SECTOR));
            // Follow the hull from the point at which the hit was recorded.
            V mark=offset(hit,{target.get(NAV_VX),target.get(NAV_VZ),0},hitAge);
            if(get(NAV_HIT_SHIELD)>0)field(target,sector,mark,hitAge,get(NAV_HIT_SHIELD));
            if(get(NAV_HIT_HULL)>0)spall(hit,group,hitAge,get(NAV_HIT_HULL));
        }
        bool flying=get(NAV_SALVO_FLYING);
        if(!flying&&age>.22f)continue;
        bool pair=s.power(PW_BARRELS,group)>1;
        bool beam=s.power(PW_WEAPON,group)==PW_ENERGY;
        Color bolt=beam?(s.id?0xff6642:0x4abaff):0xffaf55;
        Color hot=beam?(s.id?0xffe095:0xc9faff):0xffe6ac;
        V from{get(NAV_FROM_X),get(NAV_FROM_Z),0},to{get(NAV_TO_X),get(NAV_TO_Z),0};
        V axis=unitV(sub(to,from),1);
        V normal=pair?s.bow:s.beam;
        float duration=get(NAV_DURATION);
        float progress=duration>0?clip(age/duration):1;
        for(int i=0;i<1+int(pair);i++){
            V muzzle=offset(from,normal,pair?(i?-.095f:.095f)*s.length:0);
            muzzle.z=.064f*s.length;
            float strength=clip(1-age/.22f);
            flash(muzzle,pair?5.3f:3.64f,bolt,.83f*strength);
            flash(muzzle,2.1f,hot,strength);
            if(!flying)continue;
            // Keep each barrel's offset until convergence on the single
            // swept projectile, including the simulation's dispersion.
            V point=offset(muzzle,sub(to,muzzle),progress);
            float trail=clip(dot(sub(point,muzzle),axis),0,beam?74:25);
            V start=offset(point,unitV(sub(muzzle,to),1),trail);
            plume(start,point,beam?2.12f:1.26f,.57f,bolt,0,.68f);
            plume(start,point,beam?.44f:.32f,.74f,hot,0,1);
            flash(point,beam?4.7f:2.48f,bolt,.66f);
            flash(point,1.07f,hot,1);
        }
    }
}

// The simulation keeps all figures in their real cells throughout the shot.
// Heading, stance and footprints are reconstructed afresh for every frame.
namespace staging {
using sites::ramp;
static void guide(int start){
    // Projected UI must never cast shadows into a different part of a hall.
    for(int i=start;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(239u<<24);
}
static void marker(bool pirate,bool focus,float time,float zoom){
    const Color c=focus?0xffbe5b:pirate?0xff7350:0x78deea;
    float size=sites::min2(1.69f,sites::max2(.46f,39.f/zoom));
    rc=rx;rs=-ry;
    depthBias=-.00043f;
    // A pair of narrow, tapered accents. Open on friendly suits, split
    // points on pirates. Keep both clear of boots and condition gauges.
    for(int side=-1;side<=1;side+=2){
        float x=.5f*side;
        auto at=[&](float a,float b){return V{x+side*a*size,.136f+b*size,.018f};};
        for(int layer=0;layer<=1;layer++){
            float s=layer?1.f:1.28f;
            float w=layer?.043f:.066f;
            Color ink=layer?c:0x080c10;
            V a=at(w,0),b=at(-w,0);
            if(pirate){
                tri(a,at(-.079f*s,-.138f*s),b,ink);
                tri(a,b,at(-.079f*s,.138f*s),ink);
            }else{
                tri(a,at(-.024f*s,-.16f*s),b,ink);
                tri(a,b,at(-.024f*s,.094f*s),ink);
                tri(at(-.014f*s,.062f*s),at(-.119f*s,.138f*s),at(-.013f*s,.126f*s),ink);
            }
            depthBias-=.000008f;
        }
    }
    if(!focus)return;
    const float h=1.98f+.043f*fsin(2.33f*time);
    depthBias=-.008f;
    for(int layer=0;layer<2;layer++){
        float f=(layer?1.f:1.29f)*size;
        auto at=[&](float x,float z){return V{x*f,0,h+z*f};};
        V tip=at(0,-.211f),base=at(0,.13f),mid=at(0,.012f);
        lum=2.2f;
        for(int s=-1;s<=1;s+=2){
            V wing=at(s*.179f,.217f);
            tri(wing,mid,tip,layer?(s>0?c:0xffe6a3):0x07080b);
            tri(wing,mid,base,layer?(s>0?0xc57932:c):0x07080b);
        }
        lum=1;
        depthBias-=.000016f;
    }
}
struct Contact {
    V at,forward;
    int species;
    wildlife::Track track;
};
// One entry for each visible actor, collected before the light pass.
static Contact feet[32];
static int contacts;
static void shadows(bool aboard){
    for(int index=0;index<contacts;index++){
        const Contact &q=feet[index];
        origin(q.at.x,q.at.y,q.at.z);
        rc=q.forward.x;rs=q.forward.y;
        depthBias=-.000083f;
        // The soft penumbra is tied to the body, while each foot casts a
        // tighter shadow that lifts and diffuses as the leg swings forward.
        auto shade=[](float x,float y,float a,float b,float opacity){
            V prev={x+a,y,0};
            for(int i=1;i<=12&&countV<=MAX_VERTS-3;i++){
                V next={x+a*fcos(i*PI/6),y+b*fsin(i*PI/6),0};
                vertex({x,y,0},unsigned(opacity)<<24);
                vertex(prev,0);vertex(next,0);prev=next;
            }
        };
        modelScale=q.track.scale;
        shade(0,0,.60f,.53f,142);
        for(int side=0;side<q.track.steps;side++){
            V foot=q.track.feet[side];
            float lift=sites::max2(0,foot.z);
            shade(foot.x,foot.y,.244f+lift*.43f,.161f+lift*.58f,221.f/(1+lift*16));
        }
        if(q.species)q.track.illuminate(q.species);
        modelScale=1;
        // The high amber lamp over the sleeve throws a second, diverging
        // penumbra towards the hall. It fades into the overhead key.
        float x=q.at.x-fieldView::marginX;
        if(aboard && !fieldView::precinct && x>8 && fabsf(q.at.y)<3){
            float fade=ramp(8,10.48f,x)*ramp(3,1,fabsf(q.at.y))*ramp(13.71f,12,x);
            V away={x-13.28f,q.at.y,0};
            float distance=fsqrt(away.x*away.x+away.y*away.y);
            V axis=unitV(away,1);
            rc=axis.x;rs=axis.y;
            shade(.17f*distance,0,.36f+distance*.21f,.31f,114*fade);
            shade(.384f*distance,0,.24f+distance*.18f,.46f,126*fade);
        }
    }
}
// A short spill of condensate from each side of the seal. All glints
// and clouds have world depth, so legs can pass both behind and in front.
static void release(float t){
    if(t<=0||t>=1.74f)return;
    if(fieldView::precinct)origin(-34.f,district18::precinct19::gateY,0,PI);
    else origin(12.24f+fieldView::marginX,0,0);
    for(int s=-1;s<=1;s+=2){
        for(int i=0;i<42;i++){
            unsigned k=hash(313*i+s);
            float age=(t-.54f*(i/42.f)+.13f)*(.86f+.48f*jitter(k));
            if(age<0||age>1)continue;
            float w=age*(1.9f-age);
            float x=-.22f-w*(1.65f+1.53f*jitter(k+1));
            float y=s*(1.58f-w*(.62f+1.67f*jitter(k+2)));
            float h=.038f+age*(.91f+.91f*jitter(k+3));
            float radius=.16f+age*(.73f+.44f*jitter(k+4));
            int alpha=int((1-age)*ramp(0,.15f,age)*23);
            ship::halo(x,y,h,radius,i%3?0xc1b8a6:0xfdac59,alpha);
        }
        for(int i=0;i<28;i++){
            unsigned k=hash(726*i+s);
            float age=(t+.16f)*(.73f+.34f*jitter(k));
            if(age>1)continue;
            float x=-.07f-age*(1.52f+1.81f*jitter(k+1));
            float y=s*(1.57f+age*1.65f*jitter(k+2));
            float h=.17f+age*(1.61f+1.82f*jitter(k+3));
            ship::halo(x,y,h,.015f+.011f*jitter(k+4),0xffce81,int(223*fsin(PI*age)));
        }
    }
}
// The six boarders reach the sill in a staggered file. Far flanks peel
// away only after passing between the jambs. No map or encounter RNG.
static void boarding(V &p,V &look,float &walk,float &stride,int person,float t){
    float side=p.y<0?-1.f:1.f;
    float reach=fabsf(p.y);
    bool rear=reach>3.1f || (reach<.1f&&p.x>7);
    float lane=reach<.1f?0:side*(reach>2?.96f:.61f);
    float delay=rear?.86f:reach>2?.21f:reach>0?.56f:0;
    delay+=.13f*jitter(person+294);
    if(fieldView::wide){
        // Keep the six runners in separate staggered files even when their
        // assigned rank lies several rows above or below the centreline.
        int rank=person-12;
        lane=rank==0?0:rank%2?-.83f:.83f;
        delay=.18f*rank;
    }
    const float gate=12.14f+fieldView::marginX;
    float dx=p.x-gate,dy=p.y-lane;
    float length=fsqrt(dx*dx+dy*dy);
    float duration=fieldView::wide?length/5.3f:length/4.15f+.064f;
    float u=(t-delay)/duration;
    if(u>=1)return;
    float travel=u<.8f?u/.9f:1-(1-u)*(1-u)/.36f;
    // Cubic bend with parallel tangents at each end. The actor turns
    // along the derivative, then settles into the actual facing.
    float bend=sites::max2(0,travel*(1-travel));
    float adjustment=length+dx;
    p.x=gate+(travel<0?-length*travel:dx*travel-adjustment*bend*(1-2*travel));
    p.y=lane+dy*ramp(0,1,travel);
    p.z*=ramp(0,1,travel);
    V aim=unitV({dx-adjustment*(1-6*bend),dy*6*bend,0},1);
    walk=1-ramp(.78f,1,u);
    look=unitV(suits::blend(look,aim,1-ramp(.76f,.99f,u)),1);
    stride=length*travel*(2*PI/1.65f)+.72f*person;
}
static V gaze(V p,bool pirate,int person,float time,int units,const motion::Play &play,int waypoint){
    V forward={pirate?-1.f:1.f,0,0};
    float best=1.e6f;
    for(int j=0;j<units;j++){
        if((readGame(UNIT,j,SIDE)==PIRATES)==pirate)continue;
        int target=play.cell(j);
        if(j==play.mover)target=play.cells[waypoint];
        if(j==play.partner)target=play.cells[1-waypoint];
        if(target<0||coord(target,VISIBLE)!=1)continue;
        V q=motion::at(target);
        float dx=q.x-p.x,dy=q.y-p.y;
        float d=dx*dx+dy*dy;
        if(d>=best)continue;
        best=d;forward=unitV({dx,dy,0},1);
    }
    float shift=.31f*jitter(person+42)+.016f*fsin((person%suits::castCount)+1.5f*time);
    return unitV({forward.x-shift*forward.y,forward.y+shift*forward.x,0},1);
}
static void cast(float time,float zoom,int focus,bool aboard,float entry,motion::Play &play){
    const int units=int(readGame(GAME,0,UNITS));
    struct Pose {int person,actor;V p,look;float walk,stride;bool pirate;suits::Gesture gesture;};
    Pose poses[32];
    contacts=0;
    for(int actor=0;actor<units;actor++){
        bool pirate=readGame(UNIT,actor,SIDE)==PIRATES;
        bool crossing=aboard&&pirate&&entry>0&&fieldView::wide&&!fieldView::precinct;
        int id=play.cell(actor);
        if(id<0)id=play.fallen(actor);
        if(crossing)id=int(readGame(UNIT,actor,ENTRY_CELL));
        if(id<0||(!crossing&&coord(id,VISIBLE)!=1))continue;
        if(fieldView::towerFloor>=0){
            if(!fieldView::onFloor(id) && (actor!=play.mover || !fieldView::onFloor(play.cells[0])))continue;
        }else if(!fieldView::showGallery && coord(id,STOREY))continue;
        int person=pirate?actor:int(readGame(PERSON,actor,PROFILE_ID));
        V p=play.position(actor,id);
        if(play.pipe&&actor==play.mover&&play.runner.progress>.36f&&play.runner.progress<.64f)continue;
        // A new nearest opponent can otherwise snap the entire stationary
        // figure around halfway through a stride. Blend the two gazes at
        // the same rate as the approach to the next hex.
        int leg=play.mover>=0?int(play.runner.progress):0;
        V look=gaze(p,pirate,person,time,units,play,leg);
        if(play.mover>=0&&leg<play.steps&&actor!=play.mover&&actor!=play.partner){
            V next=gaze(p,pirate,person,time,units,play,leg+1);
            look=motion::turn(look,next,ramp(0,1,play.runner.progress-leg));
        }
        float walk=0,stride=0;
        if(aboard&&entry>0){
            if(fieldView::precinct){
                if(district18::precinct19::defending){
                    if(pirate){
                        const float u=sites::ramp(.11f*(actor-12),1.71f+.11f*(actor-12),entry);
                        p.x+=2.63f*(1-u);
                        walk=1-u;stride=8.9f*u;
                    }
                }else if(!pirate&&!landing::deploy(p,look,walk,stride,actor,entry))continue;
            }else if(pirate)boarding(p,look,walk,stride,person,entry);
        }
        const bool landing=!aboard&&entry>0&&!pirate;
        if(landing&&!landing::deploy(p,look,walk,stride,actor,entry))continue;
        suits::Gesture gesture;
        play.pose(actor,p,look,walk,stride,gesture);
        if(!sites::onscreen(p.x,p.y,p.z,1.84f))continue;
        if(!aboard&&!fieldView::district&&(!landing||walk==0))p.z=sites::sample(p.x,p.y).p.z+.008f;
        if(contacts<32)poses[contacts++]={person,actor,p,look,walk,stride,pirate,gesture};
    }
    // Pick a single detail level for the whole frame. Reserve room for
    // lights, markers, UI and the current movement or damage preview.
    const bool detail=zoom>76 && countV+contacts*13500<(fieldView::wide?281000:294000);
    for(int i=0;i<contacts;i++){
        const auto &[person,actor,p,look,walk,stride,pirate,gesture]=poses[i];
        origin(p.x,p.y,p.z);
        if(!(play.pipe&&actor==play.mover)&&(!entry||(aboard&&!fieldView::wide&&entry>2.16f))){
            int start=countV;
            marker(pirate,actor==focus,time,zoom);
            condition(actor,zoom,play);
            guide(start);
        }
        origin(p.x,p.y,p.z+.004f);
        rc=look.x;rs=look.y;
        int species=int(readGame(UNIT,actor,SPECIES));
        feet[i]={p,look,species,{}};
        auto &track=feet[i].track;
        const int post=int(readGame(UNIT,actor,FOE_ROLE));
        if(post>=CHOIR_VOICE)choir::model(track,post,actor,time,detail,walk,stride,gesture);
        else if(species)wildlife::model(track,species,actor,time,detail,walk,stride,gesture);
        else{
            suits::figure(person,pirate,time,detail?zoom:0,walk,stride,gesture,play.equipment(actor));
            track.plant(suits::soles[0]);track.plant(suits::soles[1]);
        }
        play.anchor(actor,p,look);
    }
}
} // namespace staging

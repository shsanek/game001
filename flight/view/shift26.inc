// The lift has two control heads on one vertical shaft. Workers share the
// protected part of the escort's tile, including during stair playback.
struct LiftCrew {
    int stage=int(readGame(JOB,-1,SHIFT_STAGE));
    int below=stage<0 ? -1 : int(readGame(JOB,-1,SHIFT_LOWER));
    int top=stage<0 ? -1 : int(readGame(JOB,-1,SHIFT_UPPER));
    int exit=stage<0 ? -1 : int(readGame(JOB,-1,SHIFT_EXIT));
    int group=stage<0 ? -1 : int(readGame(JOB,-1,SHIFT_WORKERS));
    static constexpr Color steel=0x29414a,gold=0xffb551,teal=0x6cf8da;

    static void worker(int side,float walk){
        const float x=-.36f,y=side*.47f;
        const Color jacket=side<0 ? 0xf57e38 : 0x53c1c6;
        for(int d=-1;d<=1;d+=2){
            const float stride=d*walk*.12f;
            rod({x,y+d*.076f,.55f},{x+stride,y+d*.08f,.13f},.081f,steel);
            box(x+stride+.036f,y+d*.08f,.109f,.23f,.135f,.16f,steel);
            rod({x,y+d*.146f,.756f},{x+.07f-stride,y+d*.182f,.52f},.064f,jacket);
            ball(x+.076f-stride,y+d*.182f,.50f,.078f,.069f,.079f,steel);
        }
        ball(x,y,.623f,.154f,.163f,.25f,jacket);
        box(x-.135f,y,.65f,.14f,.22f,.313f,steel);
        box(x-.168f,y,.695f,.1f,.222f,.05f,teal);
        ball(x,y,.957f,.18f,.18f,.178f,gold);
        ball(x+.114f,y,.953f,.107f,.16f,.115f,0x20343e);
        box(x+.213f,y,.99f,.033f,.14f,.03f,teal);
        ball(x+.01f,y,1.05f,.217f,.212f,.045f,gold);
    }
    void draw(int id,float time,bool lights,const motion::Play& play) const {
        const bool panel=id==below || id==top,gate=id==exit && stage>0;
        const bool live=(id==below && !stage) || (id==top && stage==1) || (gate && stage>=2);
        if(id==below && fieldView::showGallery && coord(top,EXPLORED))return;
        if(lights){
            if(live)glow(0,0,.37f,1.29f,teal,71+24*fsin(4*time));
            return;
        }
        if(panel || gate){
            const Color rim=live ? teal : gold;
            stripe(.90f,.83f,.059f,rim);
            for(int s=-1;s<=1;s+=2){
                const float y=s*.536f;
                box(.506f,y,.53f,.13f,.13f,1.04f,steel);
                for(int i=0;i<4;i++)box(.506f,y,.13f+.27f*i,.14f,.142f,.104f,rim);
                if(gate)box(.506f,y,1.27f,.10f,.12f,.61f,rim);
            }
            if(panel){
                box(.495f,-.524f,.84f,.28f,.33f,.443f,steel);
                box(.491f,-.696f,.88f,.236f,.04f,.19f,rim);
                for(int k=-1;k<=1;++k)box(.496f+.074f*k,-.703f,.713f,.05f,.055f,.041f,teal);
            }
        }
        if(stage>=2 && id>=top && id>group){
            for(int s=-1;s<=1;s+=2)
                quad({.12f,0,.028f},{-.08f,.2f*s,.028f},{.034f,.2f*s,.028f},{.236f,0,.028f},teal);
        }
        if(id!=group)return;
        float walk=0;
        if(stage>=3 && play.mover>=0 && play.mover<12 && play.steps && play.cells[play.steps]==group &&
           play.cells[0]>=top){
            const auto& p=play.runner.p;
            origin(p.x,p.y,p.z);
            walk=fsin(play.runner.stride)*play.runner.walk;
        }
        worker(-1,walk);
        worker(1,-walk);
    }
};

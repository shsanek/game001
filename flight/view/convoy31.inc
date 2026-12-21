// The rescue beacon, the cartridge rack and the mine recorder use the
// existing landing marker and follow the real carrier, including drops.
static bool distressCargo(int kind,int owner,float x,float h,float t){
    constexpr Color steel=0x30414d,glass=0x224357,cloth=0xfbbc3e,signal=0x89ffe6;
    if(kind==STORY_STAGE_CRASH){
        if(readGame(STORY,-1,STORY_RESULT)>40){
            cyl(x,0,h,.14f,.38f,steel);
            cyl(x,0,h+.155f,.162f,.088f,cloth);
            rod({x,0,h+.18f},{x,0,h+.53f},.018f,steel);
            ball(x,0,h+.54f,.057f,.057f,.075f,signal);
            const int parties=int(readGame(STORY,-1,STORY_RESCUE_LOAD))/3;
            if(parties)LiftCrew::worker(-1,0);
            if(parties>1)LiftCrew::worker(1,0);
            if(parties==3){
                const float a=rc,b=rs;
                rc=-a;rs=-b;
                LiftCrew::worker(-1,0);
                rc=a;rs=b;
            }
        }else{
            // The three adjacent canopies open together. A torn yellow
            // rescue blanket is tied to the aerial at the outer edge.
            for(int i=-1;i<=1;++i){
                const float dx=.46f*i;
                box(dx,0,.165f,.41f,1.08f,.19f,steel);
                for(int s=-1;s<=1;s+=2)cyl(dx,.42f*s,.28f,.2f,.37f,0xe7833a,8,.164f);
                box(dx,0,.33f,.395f,.805f,.25f,0xe3dbc1);
                box(dx,-.133f,.475f,.32f,.423f,.063f,glass);
                box(dx,-.202f,.515f,.217f,.042f,.042f,signal);
                for(int s=-1;s<=1;s+=2)box(dx,.335f*s,.45f,.417f,.053f,.085f,steel);
            }
            rod({-.54f,-.41f,.19f},{-.68f,-.47f,1.26f},.028f,steel);
            const float edge=-.4f+.077f*fsin(4*t);
            quad({-.68f,-.47f,1.23f},{-.19f,edge,1.14f},{-.25f,edge-.05f,.89f},{-.65f,-.47f,.93f},cloth);
        }
        return true;
    }
    const float k=owner>=0?.54f:.95f;
    if(kind==STORY_STAGE_FILTERS){
        const int sound=int(readGame(STORY,-1,STORY_RESCUE_LOAD));
        box(x,0,h,1.31f*k,.76f*k,.61f*k,cloth);
        box(x,0,h+.29f*k,1.18f*k,.79f*k,.14f*k,steel);
        for(int i=0;i<5;i++){
            const float dx=x+(i-2)*.223f*k;
            const Color cap=i<sound ? signal : 0xe15236;
            rod({dx,-.31f*k,h+.39f*k},{dx,.31f*k,h+.39f*k},.099f*k,cap);
            box(dx,.293f*k,h+.43f*k,.177f*k,.073f*k,.152f*k,steel);
        }
        return true;
    }
    if(kind==STORY_STAGE_PROOF){
        box(x,0,h,1.23f*k,.91f*k,.693f*k,0xc65830);
        box(x,0,h+.34f*k,1.18f*k,.84f*k,.095f*k,steel);
        for(int i=-1;i<=1;i+=2){
            const float dx=x+i*.255f*k;
            cyl(dx,0,h+.422f*k,.237f*k,.096f*k,0xd4e0dc,12);
            cyl(dx,0,h+.488f*k,.089f*k,.041f*k,glass);
            box(dx,0,h+.516f*k,.339f*k,.041f*k,.018f*k,steel,i*t);
        }
        box(x,.33f*k,h+.41f*k,.52f*k,.054f*k,.046f*k,signal);
        return true;
    }
    return false;
}

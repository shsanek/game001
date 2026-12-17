// Exposed floors facing the harbour. The intact service buildings retain
// their original entrances and picking intervals in front of this row.
static void recoveryBlock(unsigned key,float height,float width,int state){
    const bool works=state==WAR_REBUILDING;
    const int side=key&1 ? 1 : -1;
    const int floors=works?5:3+int(key%3);
    const float step=height/floors,r=.47f*width;
    constexpr Color concrete=0x7d7771,soot=0x302b2f,ochre=0xc48137;
    box(-side*r*.71f,-.2f,.5f*height,r*.49f,.65f,height,works?slate:soot);
    for(int j=0;j<floors;j++){
        const float z=j*step;
        const bool open=!works && j+2>=floors;
        const float end=open ? -.21f+.58f*jitter(key+11*j) : 1;
        box(side*r*(end-1)*.5f,0,z,r*(1+end),1.01f,.14f,concrete);
        for(int i=-1;i<=1;i++){
            if(i>end)continue;
            box(side*i*r,.41f,z+step*.5f,.11f,.17f,step,works?steel:soot);
        }
        if(!open && j<2){
            box(0,.37f,z+step*.5f,r*2,.1f,step*.82f,works?ivory:slate);
            for(int i=-1;i<=1;i++)
                box(r*.63f*i,.45f,z+step*.53f,r*.4f,.06f,step*.45f,works?blue:dark);
        }
        if(open){
            for(int i=1;i<=3;i++)
                rod({end*r*side,.49f-.23f*i,z},{(end+.43f)*r*side,.55f-.23f*i,z-.13f*i},.033f,soot,4);
        }
    }
    if(works){
        for(int i=-1;i<=1;i+=2)
            box(r*i,.59f,height*.5f,.072f,.081f,height,ochre);
        for(int j=0;j<floors;j++){
            const float edge=(j&1)?r:-r;
            rod({edge,.61f,j*step},{-edge,.61f,(j+1)*step},.053f,ochre,4);
            box(0,.63f,j*step,width,.24f,.069f,ochre);
        }
        box(.23f*side*r,.65f,3.54f*step,1.39f*r,.07f,.93f*step,roof);
        box(0,.59f,height,width,.25f,.18f,ochre);
    }else{
        // Slabs slumped into the breach; snapped supports still project
        // above the top floor, with a frayed service line hanging down.
        rod({-.18f*side,.47f,height-step},{r*side,.49f,height-2*step},.13f,concrete,4);
        for(int i=0;i<4;i++){
            const float x=-side*r*(.31f+.2f*i);
            rod({x,.24f,height-step},{x+.3f*jitter(key+i),.19f,height+.38f+i*.12f},.047f,soot,4);
        }
        cable({-.72f*side*r,.47f,height},{side*r,.51f,height-2*step},.76f,.028f,soot,7);
    }
}

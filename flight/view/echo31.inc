// Keep the mast behind the display. The red pilot light comes on with the
// broadcast. Completed segments remain lit if the operator steps away.
static void relayMast(float time,int done){
    constexpr Color steel=0x30414d,wire=0xe7be77;
    const Color signal=readGame(JOB,-1,DATA_CONNECTED)>0 ? 0xff6945 : 0x71312b;
    rod({0,-.8f,.93f},{0,-.8f,2.02f},.046f,steel);
    for(int i=0;i<3;i++){
        const float h=1.38f+.21f*i,r=.52f-.09f*i;
        rod({-r,-.8f,h},{r,-.8f,h},.03f,wire);
        cyl(0,-.8f,h,.085f,.09f,i<done ? 0x6affdf : steel);
    }
    ball(0,-.8f,2.08f,.106f,.106f,.128f+.014f*fsin(8*time),signal);
}
static bool echoCargo(int kind,int owner,float x,float h){
    if(kind!=STORY_STAGE_PAPERS && kind!=STORY_STAGE_TAPE)return false;
    constexpr Color steel=0x30414d,caseTop=0xfdb958,paper=0xffeed3;
    const float k=owner>=0?.58f:1.f;
    if(kind==STORY_STAGE_TAPE){
        box(x,0,h,1.26f*k,.83f*k,.33f*k,steel);
        box(x,0,h+.155f*k,1.23f*k,.81f*k,.09f*k,caseTop);
        for(int i=-1;i<=1;i+=2){
            const float dx=x+.3f*i*k;
            cyl(dx,0,h+.219f*k,.215f*k,.055f*k,0x293030,12);
            cyl(dx,0,h+.253f*k,.152f*k,.04f*k,paper,12);
            cyl(dx,0,h+.28f*k,.063f*k,.029f*k,steel,8);
        }
        box(x,-.3f*k,h+.23f*k,.67f*k,.077f*k,.04f*k,0xc43626);
    }else if(readGame(STORY,-1,DEBT_PROOF)<0){
        box(0,-.49f,.52f,1.08f,.62f,1.04f,steel);
        for(int i=0;i<3;i++){
            const float z=.18f+.32f*i;
            box(0,-.162f,z,.99f,.055f,.283f,0x93634a);
            box(0,-.12f,z,.4f,.038f,.113f,paper);
            box(0,-.089f,z,.28f,.051f,.049f,steel);
        }
        box(0,-.49f,1.055f,1.1f,.64f,.064f,caseTop);
    }else{
        box(x,0,h,1.06f*k,.78f*k,.2f*k,0xa84b21);
        box(x,0,h+.133f*k,1.05f*k,.76f*k,.119f*k,paper);
        box(x,0,h+.215f*k,1.06f*k,.78f*k,.05f*k,caseTop);
        box(x+.07f*k,0,h+.255f*k,.104f*k,.8f*k,.041f*k,steel);
        cyl(x+.07f*k,.12f*k,h+.29f*k,.102f*k,.056f*k,
            readGame(GAME,0,ROUND)<=readGame(STORY,-1,DEBT_DEADLINE)?0xd7281b:0x958880,10);
    }
    return true;
}

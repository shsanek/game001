// Second-hand escort from the ice runs. The oxidised frame keeps the
// footprint of the long outer fin even though the outer panel is gone.
constexpr Color oxide=0x9e442a, umber=0x673c32, enamel=0x9fb3ad,
    cold=0x41656d, boiler=0x353c44, putty=0xc6ad82, soot=0x16202a;
static void stay(V a,V b,float sag){
    V prev=a;
    for(int i=1;i<=9;i++){
        float t=i/9.f;
        V next{a.x+t*(b.x-a.x),a.y+t*(b.y-a.y),a.z+t*(b.z-a.z)-4*t*(1-t)*sag};
        rod(prev,next,.008f,soot,4);
        prev=next;
    }
}
// The patch is independent of panel wear. Even after refitting the ship
// retains its mismatched plating and the double bands on the donor motor.
static void fishplate(float x,float y,float z,float w,float d,Color c,float a){
    box(x,y,z,w,d,.019f,c,a);
    for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2){
        float u=w*.39f*i,v=d*.36f*j;
        cyl(x+u*fcos(a)-v*fsin(a),y+u*fsin(a)+v*fcos(a),z+.012f,.008f,.009f,steel,5);
    }
}
static void vesper(bool lights,float t,float power){
    motor(-1.51f,.743f,-.048f,.211f,lights,t,power);
    motor(-1.33f,-.727f,-.034f,.164f,lights,t,power);
    if(lights){
        glow(-.58f,0,.68f,.42f,0xff9635,138);
        glow(1.528f,0,.146f,.32f,blue,124);
        glow(-.89f,.99f,.281f,.12f,0xff5725,129);
        return;
    }
    shell(-1.353f,1.28f,0,-.074f,-.086f,.322f,.347f,.243f,.245f,soot);
    shell(-1.19f,.86f,0,.013f,0,.377f,.37f,.248f,.227f,boiler);
    shell(-1.24f,-1.06f,0,0,0,.34f,.384f,.28f,.24f,cold);
    shell(.704f,1.484f,0,0,-.044f,.433f,.227f,.277f,.202f,enamel);
    // Short, squared icebreaking prow with a split bow shoe.
    shell(1.446f,1.549f,0,-.047f,-.05f,.249f,.231f,.218f,.21f,oxide);
    shell(1.532f,1.602f,0,-.05f,-.06f,.211f,.198f,.189f,.169f,boiler);
    shell(-1.079f,.25f,0,.271f,.24f,.281f,.264f,.117f,.098f,cold);
    cabin(.39f,.228f,.691f,.182f);
    chapel(-.58f,0,.334f,.161f,.762f,soot);
    cyl(-.968f,0,.438f,.11f,.175f,umber);
    cyl(-.968f,0,.547f,.089f,.042f,soot);
    for(int s=-1;s<=1;s+=2){
        bool donor=s>0;
        float y=donor?.743f:-.727f;
        wing({-.78f,.24f,-.038f,1.68f,.19f},{-1.11f,.73f,0,1.27f,.119f},s,cold);
        if(donor){
            // A stump spar and triangular web replace the torn lifting vane.
            wing({-.92f,.77f,0,1.12f,.104f},{-1.17f,1.117f,.153f,.683f,.059f},s,oxide);
            rod({-1.21f,1.13f,.176f},{-.43f,1.13f,.166f},.047f,boiler,6);
            rod({-1.24f,1.12f,.181f},{-.68f,1.12f,.346f},.027f,steel,4);
            rod({-.665f,1.12f,.346f},{-.43f,1.12f,.163f},.032f,oxide,4);
        }else{
            wing({-.92f,.77f,0,1.14f,.104f},{-1.49f,1.25f,.289f,.336f,.045f},s,enamel);
            wing({-1.49f,1.25f,.289f,.336f,.045f},{-1.7f,1.42f,.52f,.025f,.012f},s,cold);
        }
        float r=donor?.262f:.208f;
        shell(donor?-1.226f:-1.113f,-.33f,y,0,.016f,r,.17f,r,.183f,donor?oxide:enamel);
        shell(-.33f,.443f,y,.016f,-.041f,.17f,.033f,.184f,.049f,boiler);
        shell(-.377f,-.312f,y,.016f,.016f,.185f,.185f,.211f,.211f,donor?steel:oxide);
        shell(donor?-1.276f:-1.17f,-1.048f,y,0,0,r,r+.017f,r,r+.013f,soot);
        rod({-.266f,y,.194f},{.5f,y,.018f},.021f,rim);
        shell(.054f,.839f,s*.325f,.081f,.056f,.124f,.094f,.161f,.155f,donor?umber:putty);
        rod({.776f,.405f*s,.102f},{1.646f,.139f*s,.048f},.029f,steel);
        box(1.52f,.144f*s,-.08f,.331f,.108f,.224f,boiler);
        if(!detail)continue;
        gallery(s,-.91f,.372f,.11f,8,.117f,.147f);
        gallery(s,-.274f,.862f,.001f,3,.111f,.123f);
        for(int j=0;j<5;j++){
            float x=-.94f+j*.212f;
            V a={x,.13f*s,.396f},b={x+.05f,.31f*s,.29f},c={x-.033f,.446f*s,.13f};
            rod(a,b,.022f,j==3?oxide:steel);rod(b,c,.023f,rim);rod(c,{c.x,c.y,-.072f},.027f,soot);
            if(!donor)box(x,y,.213f-j*.009f,.048f,.195f,.048f,boiler);
        }
        for(int j=0;j<3;j++){
            float x=.15f+.21f*j;
            rod({x,.108f*s,.218f},{x,.264f*s,.264f},.016f,rim);
            rod({x,.264f*s,.264f},{x-.041f,.437f*s,.141f},.016f,steel);
            rod({x-.041f,.437f*s,.141f},{x-.044f,.442f*s,.061f},.018f,boiler);
            box(1.518f,.205f*s,-.116f+.069f*j,.202f,.023f,.031f,j==1?lamp:cold);
        }
        // Ribbed supports on both sides of the working lantern.
        rod({-.58f,.119f*s,.693f},{-.764f,.49f*s,.258f},.029f,steel);
        rod({-.764f,.49f*s,.258f},{-1.06f,.714f*s,.177f},.022f,rim);
        stay({-.574f,.073f*s,1.018f},{.292f,.233f*s,.194f},.088f);
        stay({-.59f,.071f*s,1.017f},{-1.19f,.788f*s,.228f},.137f);
        // Long, riveted sacrificial plates under the old water line.
        for(int i=0;i<6;i++)box(-1.117f+.398f*i,.315f*s,-.195f,.35f,.078f,.143f,i==3?oxide:steel);
        for(int j=0;j<4;j++)box(.912f+.139f*j,(.398f-.043f*j)*s,-.015f,.085f,.062f,.113f,j==1?oxide:soot,-s*.24f);
    }
    if(!detail)return;
    for(int j=0;j<2;j++){
        float x=-.982f+j*.142f;
        float r=.269f-j*.017f;
        shell(x,x+.061f,.743f,0,0,r,r-.005f,r,r-.005f,putty);
    }
    fishplate(-.583f,.735f,.236f,.243f,.207f,steel,.14f);
    fishplate(-.188f,.006f,.369f,.314f,.278f,oxide,.164f);
    fishplate(.155f,.03f,.348f,.212f,.372f,boiler,-.113f);
    fishplate(-.624f,-.722f,.221f,.296f,.172f,cold,.031f);
    // One replacement brace in primer. The conduit bridges the old bolt holes.
    rod({-.912f,.981f,.178f},{-.912f,.981f,.291f},.019f,steel);
    ball(-.912f,.981f,.291f,.031f,.031f,.033f,0xff6a33);
    for(int i=0;i<7;i++){
        float u=-1.145f+.137f*i;
        rod({u,1.121f,.189f},{u+.039f,1.12f,.209f},.023f,i%2?putty:soot,4);
    }
    for(int j=-1;j<=1;j++){
        box(1.603f,.036f*j,.089f,.037f,.023f,.107f,j?lamp:blue);
        box(-1.36f,.084f*j,-.086f,.042f,.047f,.228f,cold);
    }
    for(int j=0;j<6;j++)box(1.149f+.05f*j,0,.218f-.008f*j,.029f,.177f,.027f,j==1?oxide:boiler);
}

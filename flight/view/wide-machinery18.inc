// Fixed installations in the loading district. All local origins are at
// the centre of a declared footprint, never the centre of a free hex.
static void spill(float x,float y,float a,float b,Color tone,int strength,float h){
    Color c=rgba(tone,1)&0xffffff;
    V last{x+a,y,h};
    for(int j=1;j<=16 && countV<=MAX_VERTS-3;j++){
        V next{x+a*fcos(j*PI/8),y+b*fsin(j*PI/8),h};
        vertex({x,y,h},c|(unsigned(strength)<<24));vertex(last,c);vertex(next,c);
        last=next;
    }
}
static void pipe(V a,V b,float r,Color color){
    int start=countV;
    rod(a,b,r,color,detail?7:5);
    finish(start);
}
static void drum(float x,float y,float z,float r,float h,Color c,float lip=-1){
    int start=countV;
    cyl(x,y,z,r,h,c,detail?16:10,lip);
    finish(start);
}
static void palletTug(float w,Color c,bool ore,bool motor){
    const float bed=motor?w-1.42f:w,off=motor?.68f:0;
    if(lights){
        if(!motor)return;
        for(int s=-1;s<=1;s+=2)halo(-w*.5f,.39f*s,.56f,.31f,amber,88);
        spill(-w*.5f-.29f,0,1.3f,.93f,amber,47);
        return;
    }
    slab(0,0,.26f,w-.06f,1.16f,.32f,black);
    slab(0,0,.43f,w,1.21f,.14f,steel);
    // Two recessed lift banks and landing shoes support the sealed
    // cargo cassette. The compact tug head is remotely piloted.
    for(int side=-1;side<=1;side+=2)for(int j=-1;j<=1;j+=2){
        float x=j*(w*.5f-.61f);
        slab(x,.436f*side,.091f,.832f,.423f,.164f,seal);
        slab(x,.561f*side,.261f,.958f,.327f,.216f,c);
        glass(x,.732f*side,.207f,.618f,.024f,.043f,ice);
    }
    if(motor){
        const float u=-.5f*w+.633f;
        slab(u,0,.631f,1.14f,1.241f,.33f,deep);
        slab(u+.483f,0,.899f,.157f,1.234f,.817f,c);
        for(int s=-1;s<=1;s+=2){
            const float y=.334f*s;
            drum(u-.068f,y,.913f,.261f,.388f,c,.307f);
            drum(u-.068f,y,1.133f,.306f,.048f,steel,.277f);
            drum(u-.068f,y,1.172f,.241f,.061f,black);
            drum(u-.068f,y,1.22f,.093f,.072f,brass);
            glass(u-.583f,y,.661f,.033f,.311f,.076f,ice);
            if(detail)for(int i=-1;i<=1;i++)slab(u-.068f+i*.108f,y,1.209f,.037f,.357f,.018f,edge);
        }
    }
    if(ore){
        slab(off,0,.66f,bed-.121f,.997f,.441f,steel);
        for(int s=-1;s<=1;s+=2){
            slab(off,.537f*s,.874f,bed,.124f,.841f,c);
            slab(off+.5f*(bed-.14f)*s,0,.874f,.146f,1.18f,.841f,c);
            slab(off,.537f*s,1.262f,bed,.153f,.083f,edge);
            for(int j=-1;j<=1;j++)slab(off+.301f*bed*j,s*.604f,.879f,.094f,.051f,.733f,black);
        }
        int start=countV;
        for(int i=0;i<24;i++){
            unsigned k=hash(plan.district+i*151u);
            float x=off+jitter(k)*(bed-.54f);
            float y=jitter(k+1)*.62f;
            float w=.198f+.107f*jitter(k+2);
            sites::chip(x,y,1.039f+.11f*jitter(k+3),w,w*1.25f,i%4?0x595253:0xd49749,k);
        }
        finish(start);
        return;
    }
    // Corrugated cargo body with raised corner castings and door locks.
    slab(off,0,.886f,bed-.06f,1.10f,.861f,c);
    int ribs=int(bed/.309f);
    for(int i=1;i<ribs;i++){
        float x=off+bed*(float(i)/ribs-.5f);
        slab(x,0,1.328f,.079f,1.f,.04f,mix(c,paint,.21f));
        if(detail)slab(x,0,.897f,.052f,1.139f,.738f,mix(c,black,.23f));
    }
    for(int s=-1;s<=1;s+=2){
        float x=off+(bed*.5f-.105f)*s;
        slab(x,0,.91f,.11f,1.224f,.91f,edge);
        slab(off,s*.584f,1.29f,bed,.112f,.084f,brass);
        slab(off,s*.583f,.522f,bed,.101f,.081f,seal);
        slab(off+.5f*bed,s*.293f,.913f,.067f,.054f,.728f,edge);
        if(detail)slab(off-.23f*bed,s*.594f,.801f,.316f,.035f,.199f,salt);
    }
    panel(off-.259f*bed,0,1.352f,.53f,.36f,salt);
    panel(off-.259f*bed,0,1.355f,.31f,.059f,deep);
}
// An anchored bridge hoist with outboard guides, travelling clamp, counterweight
// and twin cables wound onto a brake drum. Its hook hangs over the load.
static void crane(){
    Color beam=mine?0xe58126:0xe9a33e;
    if(lights){
        float pulse=.61f+.39f*fsin(4.5f*time);
        halo(1.81f,0,2.84f,.47f,amber,int(142*pulse));
        for(int s=-1;s<=1;s+=2){
            halo(-.64f,.701f*s,1.57f,.44f,ice,98);
            spill(-.61f,s*1.29f,1.51f,.98f,ice,44);
        }
        return;
    }
    slab(0,0,.18f,4.59f,2.4f,.37f,seal);
    slab(0,0,.386f,4.44f,2.24f,.134f,edge);
    for(int s=-1;s<=1;s+=2){
        float x=s*1.874f;
        slab(x,0,.457f,.683f,2.58f,.561f,beam);
        slab(x,0,1.37f,.32f,.871f,1.732f,seal);
        slab(x,0,2.188f,.784f,1.34f,.452f,beam);
        for(int k=-1;k<=1;k+=2){
            pipe({x,k*1.091f,.612f},{x,k*.443f,2.12f},.138f,beam);
            pipe({x+.18f,k*.493f,.751f},{x+.18f,k*.493f,2.19f},.056f,edge);
        }
        slab(0,s*.457f,2.312f,4.76f,.289f,.193f,beam);
        slab(0,s*.457f,2.79f,4.76f,.285f,.113f,beam);
        for(int j=0;j<9;j++){
            float u=(j-4.5f)*.51f;
            girder(u,j%2?2.746f:2.395f,u+.51f,j%2?2.395f:2.746f,
                   s*.467f+.07f,.085f,.139f,beam);
        }
        slab(-.62f,s*.502f,2.547f,.291f,.311f,.511f,seal);
        pipe({-.62f,s*.408f,1.54f},{-.62f,s*.408f,2.298f},.035f,steel);
        glass(-.62f,s*.564f,1.47f,.363f,.082f,.063f,ice);
    }
    slab(-.62f,0,2.891f,.803f,1.512f,.218f,black);
    slab(-.62f,0,3.012f,.515f,1.284f,.105f,beam);
    glass(1.81f,0,2.712f,.148f,.14f,.181f,amber);
    slab(.296f,0,.893f,2.308f,1.424f,.901f,paint);
    for(int s=-1;s<=1;s+=2){
        slab(.29f+s*.816f,0,.919f,.11f,1.47f,.927f,black);
        slab(.29f+s*.816f,0,1.4f,.108f,1.47f,.095f,brass);
    }
    slab(-.62f,0,1.44f,.692f,1.16f,.208f,seal);
    if(detail){
        hazard(1.864f,0,.75f,.628f,.617f);
        for(int i=-3;i<=3;i++)slab(1.651f,-.58f,1.38f+i*.197f,.314f,.17f,.056f,edge);
    }
}
static void reservoir(bool open){
    Color body=mine?0xb27540:town?0x799a8a:0x96aab2;
    if(lights){
        for(int s=-1;s<=1;s+=2)halo(1.12f*s,0,1.933f,.71f,open?amber:ice,68);
        return;
    }
    slab(0,0,.197f,4.641f,2.443f,.425f,deep);
    for(int s=-1;s<=1;s+=2){
        float x=1.147f*s;
        drum(x,0,.442f,1.053f,.292f,steel);
        drum(x,0,1.094f,.977f,1.161f,body);
        drum(x,0,.933f,1.004f,.253f,accent);
        drum(x,0,1.547f,1.014f,.144f,deep);
        if(open){
            drum(x,0,1.933f,.973f,.731f,accent,1.125f);
            drum(x,0,2.303f,1.157f,.122f,steel);
            drum(x,0,2.381f,1.038f,.04f,black);
            int start=countV;
            for(int i=0;i<12;i++){
                float a=i*PI/6;
                sites::chip(x+.618f*fcos(a),.618f*fsin(a),2.404f,.233f,.222f,
                            i%3?0x70696b:0xc88135,i*732);
            }
            finish(start);
            drum(x,0,2.416f,.474f,.067f,deep);
        }else{
            drum(x,0,1.744f,.966f,.203f,body,.777f);
            drum(x,0,1.927f,.776f,.163f,edge,.47f);
            drum(x,0,2.026f,.362f,.119f,deep);
            drum(x,0,2.113f,.269f,.066f,brass);
        }
        for(int k=-1;k<=1;k+=2){
            float y=k*.989f;
            pipe({x,y,.447f},{x,y,1.531f},.066f,deep);
            slab(x,y,1.086f,.26f,.157f,.67f,steel);
            glass(x,y*1.081f,1.118f,.089f,.038f,.351f,open?amber:ice);
        }
    }
    if(detail)for(int i=0;i<9;i++)slab(0,-.96f,.448f+i*.172f,.317f,.147f,.066f,brass);
    pipe({-.87f,-.93f,.597f},{.87f,-.93f,.597f},.101f,brass);
}
static void shed(bool vents){
    if(lights){
        for(int s=-1;s<=1;s+=2)halo(.43f,s*1.24f,1.418f,.484f,ice,74);
        return;
    }
    // A solid utility block. The rooms in section have a different roofline.
    slab(0,0,.209f,4.693f,2.411f,.518f,seal);
    slab(0,0,1.197f,4.458f,2.207f,1.701f,shell);
    slab(0,0,2.055f,4.665f,2.391f,.201f,deep);
    slab(0,0,2.181f,4.474f,2.236f,.096f,paint);
    slab(0,0,2.237f,4.136f,1.965f,.046f,shell);
    for(int s=-1;s<=1;s+=2){
        slab(0,s*1.151f,1.359f,4.026f,.113f,.478f,black);
        for(int i=-2;i<=2;i++){
            slab(i*.724f,s*1.223f,1.354f,.621f,.061f,.317f,0x436976);
            if(i%2)glass(i*.724f,s*1.262f,1.366f,.527f,.042f,.078f,0xffca8f);
        }
        for(int j=-1;j<=1;j+=2)slab(s*2.08f,j*1.109f,1.113f,.178f,.19f,1.83f,accent);
    }
    if(vents)for(int s=-1;s<=1;s+=2){
        float x=s*1.01f;
        drum(x,0,2.374f,.771f,.131f,steel);
        drum(x,0,2.482f,.69f,.107f,black);
        int start=countV;
        for(int j=0;j<8;j++){
            float a=j*PI*.25f+time*.97f*s;
            auto p=[&](float b,float r){return V{x+r*fcos(b),r*fsin(b),2.564f};};
            quad(p(a,.13f),p(a+.286f,.666f),p(a+.721f,.607f),p(a+.392f,.189f),edge);
        }
        finish(start);
        drum(x,0,2.602f,.166f,.143f,brass);
        if(detail)for(int j=-3;j<=3;j++)slab(x+j*.17f,0,2.691f,.025f,1.218f,.036f,black);
    }else{
        slab(-.835f,0,2.404f,1.447f,1.23f,.298f,deep);
        for(int i=-3;i<=3;i++)slab(-.836f+i*.175f,0,2.604f,.104f,1.102f,.087f,steel);
        for(int i=-1;i<2;i++)pipe({.344f,.399f*i,2.363f},{1.777f,.399f*i,2.363f},.122f,brass);
    }
}
static void bench(float w){
    if(lights)return;
    slab(0,0,.293f,w-.3f,.774f,.593f,seal);
    slab(0,0,.538f,w-.07f,.818f,.151f,paint);
    for(int s=-1;s<=1;s+=2){
        slab(s*w*.289f,0,.63f,.642f,.51f,.069f,black);
        glass(s*w*.289f,0,.692f,.491f,.322f,.064f,0x398590);
        if(detail)for(int j=-2;j<=2;j++)
            slab(s*w*.289f+j*.106f,.277f,.704f,.074f,.136f,.044f,edge);
    }
    drum(0,0,.679f,.205f,.152f,steel);
}
static void parcel(float x,float w,Color color){
    slab(x,0,.082f,w,1.091f,.176f,deep);
    slab(x,0,.359f,w-.074f,1.037f,.473f,color);
    slab(x,0,.577f,w-.044f,1.08f,.118f,mix(color,edge,.4f));
    for(int s=-1;s<=1;s+=2){
        float a=x+.329f*s*w;
        slab(a,0,.382f,.087f,1.12f,.533f,seal);
        slab(a,0,.646f,.082f,1.106f,.044f,edge);
        if(detail)slab(x,.536f*s,.334f,.417f,.058f,.173f,seal);
    }
    panel(x,0,.643f,.411f,.275f,salt);
    if(detail)for(int i=-2;i<=2;i++)panel(x+i*.042f,0,.647f,.024f,.19f,black);
}
static void barrier(float w){
    if(lights)return;
    slab(0,0,.138f,w,.711f,.279f,steel);
    slab(0,0,.324f,w,.468f,.59f,paint);
    slab(0,0,.599f,w,.559f,.087f,seal);
    hazard(0,0,.647f,w-.14f,.313f);
    for(int s=-1;s<=1;s+=2){
        slab(s*(w*.5f-.186f),0,.398f,.179f,.648f,.57f,clay);
        glass(s*(w*.5f-.186f),0,.712f,.091f,.342f,.054f,amber);
    }
}
static void fixture(const estate::Fixture& f){
    using namespace estate;
    Lot q=f.lot;
    float x=midX(q),y=midY(q),w=width(q)-.37f;
    if(!onscreen(x,y,1,w*.5f+2.35f))return;
    origin(x,y,coord(plan.cell(q.l,q.t),Y));
    if(f.part<=Gantry && occupiedBehind(x,y,w*.5f,depth(q)*.5f,oz+3.03f)){
        if(lights)return;
        // A section through the same sump, fan duct or crane bed. Keep
        // its complete footprint and the high-cover silhouette visible.
        slab(0,0,.493f,w-.19f,2.274f,1.094f,deep);
        slab(0,0,.441f,w-.12f,2.331f,.311f,accent);
        slab(0,0,1.063f,w-.187f,2.279f,.129f,steel);
        if(f.part==Tank || f.part==Hopper){
            for(int s=-1;s<=1;s+=2){
                drum(1.121f*s,0,1.186f,.992f,.111f,paint);
                drum(1.121f*s,0,1.244f,.876f,.037f,deep);
            }
        }else for(int i=-5;i<=5;i++)slab(i*.39f,0,1.177f,.204f,2.097f,.122f,seal);
        return;
    }
    switch(f.part){
        case Hopper: reservoir(true); break;
        case Warehouse: shed(false); break;
        case Tank: reservoir(false); break;
        case Workshop: shed(true); break;
        case Gantry: crane(); break;
        case Hauler: palletTug(w,mine?brass:clay,mine,true); break;
        case Freight: palletTug(w,accent,false,false); break;
        case Railcar: palletTug(w,brass,true,false); break;
        case Bench: bench(w); break;
        case Barrier: barrier(w); break;
        case Pallet:
            if(!lights)for(int i=q.l;i<=q.r;i++)
                parcel((i-(q.l+q.r)*.5f)*pitch,1.392f,i%2?brass:accent);
            break;
    }
}

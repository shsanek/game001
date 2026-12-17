// Actions follow the existing journal clock, including reactions, cover and
// secondary flight. All paths use the real victim, never the selected tile.
static void needles(const Beat &b,bool lights,float size){
    float age=b.since(),fade=ramp(.218f,0,age);
    if(b.t<b.launch||fade<=0||((!b.miss()||b.continued)&&age>0))return;
    V a=b.scatter?b.source:b.hand;
    float u=sites::clip((b.t-b.launch)/(b.arrival-b.launch));
    V tip=blend(a,b.end(),u);
    if(age>0)tip=offset(tip,b.axis,age*5.7f);
    V axis=unitV(sub(b.end(),a),1),up=crossV(axis,b.side);
    if(b.species==SUNCROWN){
        const float r=.13f*size*fade;
        if(lights)halo(tip,r*3.5f,b.color(),155);
        else{
            wildlife::bulb(heading(tip,0),r,r,r,wildlife::gold,7);
            flute(offset(tip,axis,-r*5),tip,r*.08f,r,wildlife::gold);
        }
        return;
    }
    for(int i=-2;i<=2;i++){
        float reach=i*(.031f+.106f*fsin(PI*u)+.56f*sites::max2(0,age));
        V p=offset(offset(tip,b.side,reach),axis,-.14f*fabsf(i)*ramp(0,.14f,u));
        p.z+=.099f*fsin(i*2.35f)*u+.218f*fsin(u*PI);
        float scale=size*fade;
        if(lights){
            halo(p,.41f*scale,b.color(),97);
            continue;
        }
        V tail=offset(p,axis,-.56f*scale);
        wildlife::blade(tail,p,mul(b.side,.044f*scale),mul(up,.047f*scale),
                        wildlife::velvet,wildlife::nectar,.37f);
        flute(p,offset(p,axis,.146f*scale),.026f*scale,0,wildlife::gold);
        flute(tail,offset(tail,axis,-u*.43f*scale),.015f*scale,0,wildlife::iris);
    }
}
static void natural(const Beat &b,bool lights,float size){
    float age=b.since(),fade=ramp(.267f,.017f,age);
    if(fade<=0)return;
    if(!b.scatter&&lights){
        float power=ramp(0,b.launch,b.t)*ramp(.17f,-.044f,age);
        halo(b.hand,.54f*size,b.color(),int(119*power));
    }
    if(!b.near())return needles(b,lights,size);
    float u=ramp(b.launch-.08f,b.arrival,b.t);
    if(!u)return;
    if(b.species==NEEDLEBLOOM||b.species==SUNCROWN){
        // The tip of a tendril uncoils from the raised front root.
        V a=b.hand,prev=a;
        for(int i=1;i<=13;i++){
            float v=i/13.f;
            V p=blend(a,b.end(),v*u*fade);
            p=offset(p,b.side,.292f*fsin(PI*v)*fsin(5*v-16*b.t));
            p.z+=.38f*fsin(PI*v)*(1.47f-u);
            if(lights){
                if(i%3==1)halo(p,.29f*size,b.color(),int(94*fade));
            }else{
                float w=(.087f-.063f*v)*fade;
                flute(prev,p,w+.009f,w,i>9?wildlife::nectar:wildlife::velvet,6);
                if(i%2){
                    V q=offset(p,b.side,(i%4-2)*.108f*fade);
                    q.z+=.081f;
                    flute(p,q,.055f*fade,0,wildlife::iris);
                }
            }
            prev=p;
        }
        return;
    }
    if(b.species==SPARKPAW){
        // Three hot traces rake down from the leading paws.
        for(int j=-1;j<=1;j++){
            auto at=[&](float f){
                V p=offset(b.end(),b.axis,.235f*fsin(f*PI)-.362f*(1-u)-.131f*fabsf(j));
                p=offset(p,b.side,.249f*j+.457f*(.5f-f));
                p.z+=.662f-1.228f*f+.089f*j;
                return p;
            };
            for(int i=0;i<8;i++){
                float f=(i+.5f)*.125f;
                V p=at(u*i*.125f),q=at(u*(i+1)*.125f);
                if(lights){
                    if(i%2)halo(p,.327f*size,b.color(),int(99*fade));
                }else flute(p,q,.046f*fade*size*fsin(PI*f),.045f*fade*size*fsin(PI*f),
                            i<3?wildlife::ember:wildlife::gold,4);
            }
        }
        return;
    }
    // A broad bow wave driven by the carapace, plus dust off the ground.
    V front=blend(b.hand,b.end(),u);
    for(int s=-1;s<=1;s+=2){
        V prev=front;
        for(int j=1;j<=9;j++){
            float f=j/9.f;
            V q=offset(offset(front,b.axis,-1.121f*f*f),b.side,s*(.839f*f+.3f*(1-fade)));
            q.z-=.537f*f;
            if(lights)halo(q,.31f*size,b.color(),int(64*fade));
            else{
                float w=.053f*fade*(1-.67f*f);
                flute(prev,q,w,w*.89f,wildlife::mint);
                if(j%2){
                    V tip=offset(q,b.axis,-.135f*fade);
                    tip.z-=.16f*fade;
                    face(prev,q,tip,wildlife::jade);
                }
                V dust=offset(b.source,b.axis,1.281f*u*f);
                dust=offset(dust,b.side,s*(.497f+f*.391f));
                dust.z+=.108f+.384f*f*(.52f+jitter(j+61));
                ball(dust.x,dust.y,dust.z,.117f*fade,.091f*fade,.089f*fade,0xd3ac77,4);
            }
            prev=q;
        }
    }
}
static void shed(const Beat &b,bool lights,float size){
    float u=b.since()/(b.out?.725f:.434f);
    if(u<0||u>=1)return;
    bool paw=b.prey==SPARKPAW,crab=b.prey==SHELLBACK;
    V center=b.end();
    float fade=1-u;
    Color c=paw?0xff7c18:crab?0x58fbd5:0xf687ff;
    if(lights){
        halo(center,(b.out?1.24f:.67f)*size,c,int(fade*132));
        return;
    }
    // Sparks float up, petal tips flutter out and heavy scales tumble.
    const int n=b.out?26:b.remaining?7:14;
    for(int i=0;i<n;i++){
        unsigned seed=b.cell*17+i;
        float a=i*2.4f+.233f*jitter(seed);
        float r=(crab?.439f:.301f)+u*(b.out?1.23f:.99f)*(1+.72f*jitter(seed+2));
        V p=sumV(center,{r*fcos(a),r*fsin(a),.186f+u*(1.29f+1.54f*jitter(seed))});
        p.z-=u*u*(paw?.27f:crab?2.19f:1.438f);
        float w=fade*(b.out?.169f:.117f)*size;
        V end=sumV(p,{w*fcos(a+6*u),w*fsin(a+6*u),w*(paw?1.72f:fsin(i+11*u))});
        if(paw)flute(p,end,w*.305f,0,i%3?wildlife::ember:wildlife::gold);
        else wildlife::blade(p,end,{-w*.49f*fsin(a),w*.49f*fcos(a),0},{0,0,.37f*w},
                            crab?wildlife::deep:wildlife::velvet,crab?wildlife::mint:wildlife::iris);
    }
}

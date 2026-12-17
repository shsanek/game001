// Index effects by the equipped module that performed this journal action.
// Contact and pulse alone do not identify the item. On an unseen leg only
// the local hit and the target's own armour response can be observed.
static void diamond(V p,const Beat &b,float r,Color color){
    V high=p,low=p;
    high.z+=r;low.z-=r;
    for(int s=-1;s<=1;s+=2){
        V side=offset(p,b.side,s*.86f*r),tip=offset(p,b.axis,r*s);
        rod(high,side,.109f*r,color,4);rod(low,side,.109f*r,color,4);
        rod(side,tip,.11f*r,color,4);rod(high,tip,.11f*r,color,4);rod(low,tip,.11f*r,color,4);
    }
}
static void induction(const Beat &b,bool lights,float size,V a,V d,float progress,float fade){
    // A compact train of successively larger blue wavefronts.
    V front=blend(a,d,progress);
    for(int i=0;i<4;i++){
        float lag=i*.32f,dim=(1.f-i*.12f)*fade;
        if(dot(sub(front,a),b.axis)<lag)break;
        V p=offset(front,b.axis,-lag);
        float r=(.24f+.107f*i)*size*dim;
        if(lights)halo(p,r*2.1f,b.color(),int(99*dim));
        else{
            V prev{};
            for(int j=0;j<=10;j++){
                float t=PI*j/10;
                V q=offset(p,b.axis,r*(.5f*fsin(t)-.23f));
                q.z+=r*fcos(t);
                if(j)rod(prev,q,.035f*dim*size,i?b.color():0xbcf6ff,4);
                prev=q;
            }
            if(!i)ball(p.x,p.y,p.z,r*.66f,r*.41f,r*.41f,0xebffff,6);
        }
    }
}
static void arc(const Beat &b,bool lights,float size){
    // Two tangled filaments spiral out from the raised module.
    float fade=ramp(.23f,.025f,b.since()),u=ramp(b.launch-.038f,b.arrival,b.t);
    if(fade==0||u==0)return;
    for(int s=-1;s<=1;s+=2){
        V a=b.hand;
        for(int i=1;i<=12;i++){
            float v=i*u/12;
            V p=blend(b.hand,b.end(),v);
            float wave=fsin(PI*v);
            p=offset(p,b.side,wave*s*(.33f+.38f*jitter(337*i+s+17*int(28*b.t))));
            p.z+=wave*(.41f+.28f*jitter(i*31+s)+.095f*s);
            if(lights){
                if(i%2==0)halo(p,.34f*size,b.color(),int(41*fade));
            }else{
                rod(a,p,.027f*fade*size,b.color(),4);
                rod(offset(a,b.side,.021f),offset(p,b.side,.021f),.011f*fade*size,0xfffcab,3);
                if(i%3==1){
                    V q=offset(p,b.side,.162f*s*fade);
                    q.z+=.161f*s;
                    rod(p,q,.017f*fade*size,b.color(),3);
                }
            }
            a=p;
        }
    }
}
static void trail(const Beat &b,float size,bool lights){
    if(!b.seen||b.near()||b.since()>=.23f)return;
    // A miss trails past the shoulder. Never add a second impact flash.
    float t=b.since(),fade=ramp(.23f,0,t);
    V p=offset(b.end(),b.axis,t*4);
    if(lights)halo(p,size*.31f,b.color(),int(123*fade));
    else if(b.kind==DUPLEX)diamond(p,b,.21f*size*fade,b.color());
    else if(b.kind==COIL)orbit(p,b.side,.26f*size*fade,t*6,.053f*size*fade,b.color());
    else for(int s=-1;s<=1;s+=2){
        V q=offset(p,b.side,s*(.092f+.21f*t));
        q.z+=.143f*s*fsin(22*t);
        rod(q,offset(q,b.axis,.339f*fade),size*.021f*fade,b.color(),3);
    }
}
static void impact(const Beat &b,bool lights,float size){
    float u=b.since()/.44f,fade=1-u;
    V end=b.end();
    if(u<0||u>=1)return;
    bool cover=b.victim<0,shield=b.armor>0,broken=shield&&!b.remaining;
    Color hit=cover?0xffb354:shield?(broken?0xff9548:0x78d5ff):0xf0af82;
    Color energy=b.seen?b.color():hit;
    if(lights){
        halo(end,(shield||cover?1.18f:.79f)*size,energy,int(98*fade));
        halo(end,.66f*size,hit,int(128*fade*fade));
        return;
    }
    if(shield){
        // A tight collar round the hit zone if the shell held. When the
        // last point is gone the band splits and the fragments fall away.
        float radius=(b.critical?.21f:.33f)+.29f*u;
        for(int j=0;j<10;j++){
            float a=j*.628319f+.26f*u;
            float separate=broken?u*(.29f+.44f*jitter(j+61)):0;
            auto p=[&](float t,float h){
                float x=(radius+separate)*fcos(a+t),y=(radius+separate)*fsin(a+t);
                return sumV(end,{x,y,h-.05f-.15f*fsin(a)+separate*(1.68f-4.1f*u)});
            };
            V q=p(0,0),r=p(.51f,0);
            quad(q,r,p(.49f,.142f*fade),p(.05f,.117f*fade),j%3?hit:0xf9fcff);
            if(broken)tri(q,r,p(.31f,-.175f*fade),j%2?0x637787:0x39424a);
        }
    }
    // Debris off cover, sparks off a shell and a few short fabric motes
    // are separate from the colour and shape of the incoming discharge.
    lum=1.36f;
    int count=cover?14:shield?16:6;
    for(int i=0;i<count;i++){
        unsigned k=97*b.cell+3*i;
        float a=i*2.4f+.32f*jitter(k);
        auto streak=[&](float t){
            float reach=.181f+(shield||cover?.78f:.37f)*(.95f+.9f*jitter(k+1))*t;
            return sumV(end,{fcos(a)*reach,fsin(a)*reach,t*(1.04f+1.66f*jitter(k+2))-.89f*t*t});
        };
        rod(streak(u),streak(u+(shield||cover?.167f:.088f)*fade),size*.023f*fade,
            i%3?hit:energy,4);
    }
    if(!b.seen||cover)return;
    if(b.kind==DUPLEX)diamond(end,b,size*(.21f+.42f*u)*fade,energy);
    if(b.kind==COIL||b.kind==LENS)orbit(end,b.side,(.32f+u*.36f)*size,7*u,.048f*size*fade,energy);
}

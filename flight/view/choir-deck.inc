// Irt partitions grow in scalloped ribs around the surveyed rooms. A
// foreground rib is cut away with the same visibility test as a ship wall.
constexpr Color nacre=0x75bebe,abyss=0x192039,mint=0x90ffec,crystal=0xbc86ff;
static void ribs(const Facade& f){
    V p=f.p,d=f.tangent;
    float w=f.span;
    if(!inRange({p.x,p.y,1.3f},3.8f+w*.5f))return;
    bool low=rx*d.x-ry*d.y<.09f||cut(p,d,w*.5f,.66f,3.8f);
    if(!lights){
        origin();
        const int start=countV;
        profile(f).band(-.75f,.205f,-.141f,.549f,abyss,.054f);
        finish(start);
    }
    const float hulk=breaches::wall(f);
    if(hulk>.31f && w>.72f)return breaches::broken(f,hulk,low);
    origin(p.x,p.y);rc=d.x;rs=d.y;
    int n=int(w/1.82f)+1;
    const float span=w/n;
    for(int i=0;i<n;++i){
        float x=(i+.5f)*span-w*.5f;
        const float h=low?.63f:2.96f+.271f*fsin(x*1.6f);
        if(lights){
            if(room(1))halo(x,.04f,h*.77f,.87f,mint,low?49:113);
            continue;
        }
        int start=countV;
        for(int s=-1;s<=1;s+=2){
            const V a={x+s*span*.54f,.07f,.18f},b={x+s*span*.43f,.12f,h*.67f},c={x,-.26f,h};
            quad(a,b,c,{x,-.29f,.08f},s<0?0x2d537a:0x326578);
            rod(a,b,.094f,nacre);rod(b,c,.061f,nacre);
            if(room(1))rod({x+s*span*.186f,-.006f,h*.29f},c,.033f,crystal);
        }
        finish(start);
        if(room(1)){
            ball(x,-.062f,h*.71f,span*.133f,.137f,.231f*h,mint,6);
            ball(x,-.244f,h,.081f,.092f,.086f,crystal,4);
        }
    }
}
static void resonance(int id,unsigned k){
    const SiteCell& a=map[id];
    if(a.part==LOT_MACHINE || a.part==LOT_BENCH){
        const bool low=a.part==LOT_BENCH;
        const float size=low?.63f:1.26f;
        const Color glow=a.zone==BAY_NURSERY ? 0xfebf67 : low ? mint : crystal;
        if(lights){
            if(room(1))halo(0,0,size*.91f,size+.24f,glow,124);
            return;
        }
        if(model==DECK_MANTLE && a.zone==BAY_NURSERY && !low){
            // A brood cell holds three luminous pearls under a
            // split, inward-curving shell. Its feet share a low cup.
            cyl(0,0,.173f,.678f,.339f,abyss);
            cyl(0,0,.371f,.683f,.123f,nacre);
            for(int i=0;i<3;i++){
                const float theta=i*2*PI/3+.21f*(k%5);
                const V axis={fcos(theta),fsin(theta),0};
                const V edge={-axis.y,axis.x,0};
                auto point=[&](float r,float w,float z){return V{axis.x*r+edge.x*w,axis.y*r+edge.y*w,z};};
                int first=countV;
                const V root=point(.36f,0,.27f),tip=point(.22f,0,1.99f);
                for(int d=-1;d<=1;d+=2){
                    const V flank=point(.534f,d*.421f,.923f),elbow=point(.51f,d*.237f,1.47f);
                    quad(root,flank,elbow,tip,d<0?0x615987:0x554e86);
                    rod(flank,elbow,.047f,nacre);
                    rod(elbow,tip,.037f,mint);
                }
                finish(first);
                ball(-.31f*axis.x,-.31f*axis.y,1.021f+.027f*fsin(1.7f*time+theta),.278f,.278f,.496f,glow,6);
            }
            return;
        }
        int start=countV;
        cyl(0,0,.172f,.71f,.36f,abyss);
        cyl(0,0,.358f,.68f,.051f,nacre);
        for(int i=0;i<6;++i){
            float phi=i*PI/3;
            V root={.36f*fcos(phi),.36f*fsin(phi),.31f};
            V elbow={.62f*fcos(phi),.62f*fsin(phi),size*.69f};
            V tip={.33f*fcos(phi),.33f*fsin(phi),size*1.51f};
            rod(root,elbow,.089f,0x35608a);
            rod(elbow,tip,.054f,nacre);
        }
        finish(start);
        ball(0,0,.14f+.74f*size+.059f*fsin(time*2.7f+k%19),.389f,.389f,.54f*size,glow,8);
        return;
    }
    if(!a.open()||lights||!room(1))return;
    // Inlaid curves meet across neighbouring pressure cells. Dark seams
    // are inset below path overlays and never stand above the walk plane.
    int start=countV;
    for(int d=0;d<6;++d){
        V u=corner(d,.882f,-.005f),v=corner(d+1,.882f,-.005f);
        V m=suits::mul(sumV(u,v),.424f);m.z=-.004f;
        Color col=a.part==LOT_DOCK?0x356274:a.part==LOT_LANE?0x446983:0x456470;
        tri(u,v,m,col);
        if(k%3==0 || a.part==LOT_GATE)tri(corner(d,.899f,-.003f),u,m,0x7bc7c3);
    }
    finish(start);
    if(k%4==0)disk(0,0,.068f,.068f,-.003f,nacre);
}
static void sickbay(int id){
    const SiteCell& a=map[id];
    bool infirmary=a.zone==BAY_MEDICAL || a.zone==BAY_SICKBAY;
    bool broken=(a.zone==BAY_MEDICAL||a.zone==BAY_BUNKS) && readGame(HULL,infirmary?INFIRMARY:QUARTERS,MODULE_BROKEN)>0;
    Color light=broken?0xff622b:infirmary?mint:amber;
    if(a.part==LOT_GATE){
        if(!lights){
            pavement(0,0,.003f,1.42f,1.36f,deep);
            if(infirmary){
                pavement(0,0,.009f,1.1f,.315f,light);
                pavement(0,0,.011f,.315f,1.1f,light);
            }else for(int i=-1;i<=1;++i)pavement(0,.37f*i,.008f,1.14f,.155f,light);
        }
        return;
    }
    if(lights){
        if(room(1))halo(-.51f,.31f,.68f,.76f,light,106);
        return;
    }
    slab(0,0,.15f,1.57f,.96f,.32f,seal);
    slab(0,0,.326f,1.39f,.857f,.16f,infirmary?0x97e3dd:0x86614a);
    slab(-.424f,0,.418f,.441f,.8f,.14f,bone);
    slab(.207f,0,.447f,.956f,.891f,.144f,infirmary?0x427b85:0x415165);
    for(int s=-1;s<=1;s+=2)slab(0,s*.479f,.427f,1.6f,.054f,.233f,iron);
    glass(-.58f,.39f,.616f,.252f,.207f,.179f,light);
}

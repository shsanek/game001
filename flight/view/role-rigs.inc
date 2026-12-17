// Field hardware follows the torso and wrists, including the reconstructed
// kit during a replay. The cold enamel remains visible without a battery.
namespace rigs {
constexpr Color guard=0x68ddce,reach=0xcfb3ff,close=0xffad79,ranged=0x82caff;

// A convex kite with a folded rim. Both faces have a raised centre seam,
// so the silhouette survives a turn away from the tactical camera.
static V shield(Frame f,const GearPart &piece,bool detail){
    if(studio||piece.broken()){
        f.y=mul(f.y,.46f);f.z=mul(f.z,.41f);
    }
    const Color teal=piece.broken()?iron:steel|0x206465;
    const Color trim=piece.broken()?rubber:lamp|guard;
    const Color edge=finish(piece,false);
    constexpr float rim[][2]={{0,.44f},{.34f,.33f},{.32f,-.104f},{.23f,-.311f},
                              {0,-.52f},{-.23f,-.311f},{-.32f,-.104f},{-.34f,.33f}};
    auto point=[&](int i,float x,float r){
        const auto &p=rim[i%8];
        return f.at(x-fabsf(p[0])*r*.29f,p[0]*r,p[1]*r);
    };
    for(int i=0;i<8;i++){
        auto band=[&](float x,float a,float y,float b,Color c){
            panel(point(i,x,a),point(i+1,x,a),point(i+1,y,b),point(i,y,b),c);
        };
        band(-.011f,.95f,.064f,1,edge);
        band(.064f,1,.088f,.9f,chain);
        band(.088f,.9f,.09f,.814f,trim);
        band(.09f,.814f,.086f,.74f,oil);
        face(point(i,.086f,.74f),point(i+1,.086f,.74f),f.at(.139f),teal);
        band(-.011f,.95f,-.008f,.85f,trim);
        face(point(i,-.008f,.85f),point(i+1,-.008f,.85f),f.at(.065f),slate);
        if(detail&&!studio&&i%2){
            V a=point(i,.087f,.965f);
            flute(a,offset(a,f.x,.016f),.024f,.012f,brass);
        }
    }
    block(f.move(.138f,0,.013f),.017f,.039f,.218f,trim);
    block(f.move(.135f,0,.052f),.019f,.156f,.04f,trim);
    return f.at(.16f);
}

// The two violet vanes are repeated in the role glyph. Keep a compact
// version for the portrait camera, with the vanes facing the viewer.
static V vane(Frame f,const GearPart &piece){
    const Color trim=piece.broken()?iron:lamp|reach;
    const Color purple=piece.broken()?rubber:steel|0x55436d;
    const bool compact=studio||piece.broken();
    if(compact)f={f.at(0,0,-.12f),mul(f.z,.35f),f.x,mul(f.y,.83f)};
    flute(f.at(compact?0:-.8f),f.at(.685f),.038f,.049f,chain,6);
    if(!compact){
        flute(f.at(-.84f),f.at(-.72f),.014f,.065f,brass,5);
        flute(f.at(-.72f),f.at(-.65f),.063f,.043f,trim,5);
        flute(f.at(.16f),f.at(.47f),.048f,.055f,trim,5);
    }
    for(int j=0;j<2;j++){
        float x=.644f+.201f*j;
        for(int s=-1;s<=1;s+=2){
            V p=f.at(x),q=f.at(x-.202f,0,s*.188f);
            flute(p,q,.091f,.035f,purple);
            for(int t=-1;t<=1;t+=2)
                flute(f.at(x+.017f,t*.075f),f.at(x-.161f,t*.041f,s*.18f),.041f,.022f,trim);
        }
    }
    return f.at(.874f);
}

static void shoulders(const Frame &f,const Livery &l,int role){
    if(role==ROLE_GUARD){
        // Lamellae turn down over both shoulders. A second cross marks
        // the raised spine of the pack when the front panel is edge on.
        for(int s=-1;s<=1;s+=2){
            const Section collar[]={{-.163f,.147f,.129f,oil},{-.117f,.176f,.157f,iron},
                {-.083f,.183f,.162f,lamp|guard},{.041f,.172f,.155f,steel|0x245657},
                {.11f,.144f,.112f,chain,-.026f,0,0,-.034f*s}};
            loft(f.move(-.031f,s*.266f,0),collar,l.detail?8:5);
        }
        block(f.move(-.221f,0,-.059f),.072f,.145f,.172f,steel|0x21474d);
        for(int s=-1;s<=1;s+=2){
            V top=f.at(-.296f,s*.129f,.06f),foot=f.at(-.296f,s*.111f,-.132f);
            flute(f.at(-.296f,0,.094f),top,.014f,.014f,brass);
            flute(top,foot,.014f,.014f,brass);
            flute(foot,f.at(-.296f,0,-.205f),.014f,.014f,brass);
        }
        block(f.move(-.296f,0,-.043f),.012f,.026f,.104f,lamp|guard);
        block(f.move(-.296f,0,-.021f),.012f,.095f,.026f,lamp|guard);
    }else if(role==ROLE_CLOSE){
        // Low twin wedges and their opposed chevrons leave the head free.
        for(int s=-1;s<=1;s+=2){
            auto p=[&](float x,float y,float z){return f.at(x,y*s,z);};
            V a=p(-.188f,.152f,.084f),b=p(.124f,.174f,.067f);
            V c=p(.092f,.392f,-.111f),d=p(-.165f,.426f,-.062f);
            V e=p(-.21f,.31f,.134f),q=p(.101f,.308f,.101f);
            panel(a,b,q,e,steel|0x964629);
            panel(e,q,c,d,steel|0xbb5723);
            face(a,e,d,iron);face(b,q,c,iron);
            panel(a,b,c,d,oil);
            // Broken orange line down the bevel, echoed by the two
            // converging notches on the role icon.
            auto enamel=[&](float t,float h){
                return offset(blend(blend(e,q,t),blend(d,c,t),h),f.y,.008f*s);
            };
            for(int end=-1;end<=1;end+=2){
                const float endX=.5f+.24f*end,pointX=.5f+.07f*end;
                flute(enamel(endX,.18f),enamel(pointX,.5f),.014f,.017f,lamp|close);
                flute(enamel(endX,.82f),enamel(pointX,.5f),.014f,.017f,lamp|close);
                V inner=end<0?a:b,outer=end<0?d:c,peak=end<0?e:q;
                flute(inner,peak,.018f,.035f,lamp|close);
                flute(peak,outer,.035f,.023f,lamp|close);
            }
        }
    }else if(role==ROLE_RANGED){
        // A lifted lens on the left shoulder. Its open annulus and four
        // indexing tabs read even in the low-detail overview mesh.
        V foot=f.at(-.139f,-.128f,-.116f),hub=f.at(-.19f,-.386f,.188f);
        flute(foot,hub,.078f,.057f,iron,5);
        flute(f.at(-.176f,-.145f,.036f),hub,.05f,.041f,slate);
        flute(blend(foot,hub,.62f),blend(foot,hub,.78f),.068f,.065f,brass,5);
        Frame dial={hub,mul(f.y,-1),blend(f.x,mul(f.z,-1),.31f),blend(f.z,f.x,.31f)};
        dial.y=unitV(dial.y,1);dial.z=unitV(dial.z,1);
        auto point=[&](float a,float r,float h){return dial.at(r*fcos(a),r*fsin(a),h);};
        const int steps=l.detail?20:12;
        for(int i=0;i<steps;i++){
            float a=2*PI*i/steps,b=2*PI*(i+1)/steps;
            auto edge=[&](float r,float h,float t,float z,Color color){
                panel(point(a,r,h),point(b,r,h),point(b,t,z),point(a,t,z),color);
            };
            edge(.223f,-.049f,.246f,.013f,steel|0x315379);
            edge(.246f,.013f,.219f,.043f,chain);
            edge(.219f,.043f,.159f,.04f,lamp|ranged);
            edge(.159f,.04f,.165f,-.05f,oil);
            edge(.165f,-.05f,.223f,-.049f,slate);
        }
        for(int i=0;i<4;i++){
            float a=i*PI*.5f;
            flute(point(a,.055f,.0f),point(a,.17f,.011f),.019f,.019f,iron);
            flute(point(a,.137f,.035f),point(a,.27f,.043f),.025f,.039f,brass);
        }
        const Section lens[]={{-.069f,.058f,.058f,iron},{.019f,.078f,.078f,steel|0x314667},
                              {.058f,.049f,.049f,l.kit.charged?lamp|ranged:rubber}};
        loft(dial,lens,6);
    }
}
} // namespace rigs

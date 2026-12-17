// Port production halls. Z is up, +Y faces the guest arriving on the quay.
// All halls share a pedestrian entrance. The skyline above it belongs to
// the local industry. RGB red=254 is reserved for self-lit glass here.
constexpr Color hot=0xfe5012,pollen=0xfeb437;
constexpr Color coat[]={0x40877a,0xac3642,0xc5934a,0x964732,0x386559,0x61b8c2,0x675097,0xbf7137};
constexpr Color pane[]={0x9efe89,0xffde90,0xffde90,0xfe7437,0xfeb437,0x87faff,0xd78bff,0xfeb437};
#include "port-plan.inc"
static void band(float x,float y,float z,float r,float w,float h,Color c,int n=24){
    // Leave the inside open for the work, water or glass.
    V prev{x+r,y,z},inner{x+r-w,y,z};
    for(int j=1;j<=n;j++){
        float a=2*PI*j/n,u=fcos(a),v=fsin(a);
        V next{x+r*u,y+r*v,z},in{x+(r-w)*u,y+(r-w)*v,z};
        quad(prev,next,in,inner,c);
        quad(prev,next,{next.x,next.y,z-h},{prev.x,prev.y,z-h},c);
        prev=next;inner=in;
    }
}
static void leaf(V root,float angle,float radius,float height,Color c){
    // Fold down the two lobes either side of the midrib.
    float u=radius*fcos(angle),v=radius*fsin(angle);
    V tip=sumV(root,{u,v,height}),ridge=sumV(root,{u*.44f,v*.44f,height*.62f+radius*.34f});
    for(int s=-1;s<=1;s+=2){
        V side=sumV(root,{.53f*u+.28f*v*s,.53f*v-.28f*u*s,height*.44f+radius*.12f});
        tri(root,side,ridge,c);tri(side,ridge,tip,c);
    }
}
static void crown(float x,float y,float z,float r,unsigned key,int rows){
    for(int i=0;i<rows*9;i++){
        float a=i*2.39996f+key%11;
        float d=r*(1.f-.54f*float(i/9)/rows);
        const Color colors[]={0x236f58,0x86bf56,0x429151,0x64ab70,0xb7d880};
        leaf({x,y,z+.172f*r*(i/9)},a,d*(.98f+.3f*jitter(key+i)),
             r*(.15f+.38f*(i/9)+.36f*jitter(key+i+97)),colors[(i+key)%5]);
    }
}
static void greenhouse(float x,float y,float z,float r,float h,unsigned seed){
    // Green glass vault with an exposed crown of mature plants.
    cyl(x,y,z-.18f*h,r*.72f,.41f*h,roof,16,r);
    cyl(x,y,z,r*1.04f,.134f*h,gilt,20);
    const int ribs=12;
    auto point=[&](float a,float v){
        float width=r*fcos(v);
        return V{x+width*fcos(a),y+width*fsin(a),z+h*fsin(v)};
    };
    for(int j=0;j<ribs;j++){
        float a=PI*j/6;
        for(int i=0;i<5;i++){
            float v=i*.253f;
            V p=point(a,v),q=point(a,v+.253f);
            V u=point(a+PI/6,v),b=point(a+PI/6,v+.253f);
            quad(p,q,b,u,0x38ad78);
            rod(p,q,r*.022f,i<3?ivory:gilt,4);
            rod(p,u,r*.011f,rim,4);
            rod((j+i)%2?p:u,(j+i)%2?b:q,r*.006f,steel,4);
        }
    }
    cyl(x,y,z+h*.96f,r*.36f,.081f*h,rim,16);
    crown(x,y,z+h,r*.46f,seed,2);
}
static void farm(const Place& p,bool lights){
    if(lights){
        glow(0,1.58f,3.8f,2.1f,0x80fc80,78);
        glow(0,0,p.patched()?5.2f:5.93f,1.05f,0xf1ff7c,128);
        return;
    }
    // A tall terraced conservatory and two smaller propagation houses.
    cyl(0,0,1.84f,1.44f,2.68f,roof,12,1.11f);
    cyl(0,0,2.71f,1.33f,.49f,pane[PHYTOGEL],16);
    for(int j=0;j<16;j++){
        float a=j*PI/8;
        rod({1.45f*fcos(a),1.45f*fsin(a),1.97f},{1.35f*fcos(a),1.35f*fsin(a),3.12f},.074f,iron);
    }
    for(int i=0;i<2;i++){
        float z=2.22f+.78f*i;
        band(0,0,z,1.67f,.55f,.13f,gilt);
        for(int j=0;j<15;j++){
            float a=j*2*PI/15;
            crown(1.48f*fcos(a),1.48f*fsin(a),z,.43f,p.seed+j,1);
        }
    }
    float tall=p.patched()?1.31f:2.04f;
    greenhouse(0,0,3.46f,1.6f,tall,p.seed);
    // Freight lift bolted to one side of the glass, or twin collectors.
    int n=p.patched()?1:2;
    for(int i=0;i<n;i++){
        float u=p.side()*(i?-1.77f:1.69f);
        float h=p.plan()==Place::CANAL?3.77f:4.81f;
        for(int j=-1;j<=1;j+=2){
            float x=u+j*.194f;
            rod({x,-.29f,.42f},{x,-.29f,h},.085f,iron);
            rod({x,-.24f,h},{x*.57f,-.41f,h+.19f},.081f,steel);
        }
        for(int j=0;j<8;j++){
            float z=h-j*.215f;
            box(u,-.28f,z,.417f,.079f,.061f,rim);
        }
        box(u,-.26f,h-.09f,.64f,.67f,.42f,iron);
        box(u,.091f,h-.07f,.49f,.027f,.134f,pollen);
        cyl(u,-.27f,h+.53f,.17f,1.01f,steel,6,.015f);
    }
    for(int s=-1;s<=1;s+=2){
        float x=s*1.69f;
        cyl(x,.53f,1.15f,.47f,1.37f,ivory,12);
        cyl(x,.53f,1.81f,.5f,.28f,pane[PHYTOGEL],12);
        greenhouse(x,.53f,2.23f,.59f,.69f,p.seed+s);
        rod({x,.53f,2.8f},{x*.61f,.07f,4.35f},.056f,rim);
    }
    cyl(0,0,3.59f+tall,.49f,.28f,dark,10,.34f);
    cyl(0,0,3.89f+tall,.24f,.31f,pollen,10);
    cyl(0,0,4.26f+tall,.37f,.54f,slate,8,.014f);
}
static void bobbin(float x,float y,float z,float r,float h,Color thread){
    cyl(x,y,z+.5f*h,r,h,thread,20);
    for(int i=1;i<12;i++)
        cyl(x,y,z+h*i/12,r*1.013f,.022f,i%4?rim:ivory,20);
    for(int j=0;j<2;j++){
        cyl(x,y,z+h*j,1.25f*r,.135f,iron,20);
        cyl(x,y,z+h*j+.049f,1.26f*r,.07f,gilt,20);
    }
}
static void mill(const Place& p,bool lights){
    for(int s=-1;s<=1;s+=2){
        float x=1.62f*s;
        beacon(x,0,5.48f,.61f,lights);
        if(lights)continue;
        cyl(x,0,2.68f,.39f,4.9f,steel,8,.21f);
        bobbin(x,0,1.1f,.49f,1.58f,red);
        bobbin(x,0,2.96f,.39f,2.09f,s<0?ivory:red);
        cyl(x,0,5.27f,.45f,.46f,red,8,.09f);
    }
    if(lights){glow(0,1.2f,2.3f,1.4f,0xff6935,126);return;}
    box(0,0,1.22f,2.68f,2.19f,1.98f,dark);
    box(0,.12f,5.14f,3.96f,.36f,.23f,gilt);
    box(0,.11f,5.32f,2.67f,.29f,.19f,iron);
    // Each shuttle carries a pleated silk banner over a bank of heddles.
    for(int i=-2;i<=2;i++){
        float x=i*.478f,top=5.1f;
        auto silk=[&](float u,float v){
            return V{x+u,.31f+.71f*v+.081f*fcos(u*20)+.1f*fsin(7*v+i),
                     top-v*(2.94f-.27f*fabsf(i)+.29f*fcos(u*6.4f))};
        };
        for(int j=0;j<6;j++)for(int k=0;k<16;k++){
            float u=(j-3)*.07f,v=k*.0625f;
            bool trim=j==0||j==5||k==12||k==14;
            Color main=i%2?0xa82b4a:p.seed%2?0xe7774d:0xc74232;
            quad(silk(u,v),silk(u+.07f,v),silk(u+.07f,v+.0625f),silk(u,v+.0625f),trim?gilt:main);
        }
        for(int s=-1;s<=1;s+=2){
            V a=silk(0,.29f),b=silk(.139f*s,.48f),c=silk(0,.68f);
            a.y+=.04f;b.y+=.04f;c.y+=.04f;tri(a,b,c,ivory);
        }
    }
    for(int i=0;i<2;i++)rod({-1.48f,1.22f,2.19f+.23f*i},{1.48f,1.22f,2.19f+.23f*i},.093f,i?rim:steel,8);
}
static void quarry(const Place& p,bool lights){
    constexpr float x=.31f,z=3.96f;
    if(lights){glow(x,1.36f,z,.97f,0xffa629,156);return;}
    for(int j=0;j<5;j++)for(int i=0;i<(j<2?5:3);i++){
        float u=-1.71f+i*.834f+.24f*(j%2);
        box(u,.12f,.737f+.52f*j,.806f,1.8f,.502f,(i+j+p.seed)%3?0xbfa273:ivory);
    }
    for(int s=-1;s<=1;s+=2){
        rod({2.07f*s,.53f,.52f},{x,.68f,z},.281f,iron,6);
        rod({1.75f*s,.84f,.52f},{x,.88f,z},.107f,gilt,5);
    }
    // The digging wheel is mounted vertically, on an offset diagonal arm.
    auto at=[](float a,float r,float y){return V{x+fcos(a)*r,y,z+fsin(a)*r};};
    for(int i=0;i<40;i++){
        float a=i*PI/20,b=a+PI/20;
        for(int j=0;j<2;j++){
            float r=j?1.58f:1.21f;
            quad(at(a,r,.36f),at(b,r,.36f),at(b,r,1.09f),at(a,r,1.09f),iron);
            rod(at(a,r,1.105f),at(b,r,1.105f),.038f,gilt,4);
        }
        quad(at(a,1.58f,1.09f),at(b,1.58f,1.09f),at(b,1.21f,1.09f),at(a,1.21f,1.09f),i%4?0xd08935:dark);
        if(i%4)continue;
        rod(at(a,.31f,1),at(a+.37f,1.26f,1),.115f,steel,5);
        rod(at(a,.31f,1),at(a-.24f,1.26f,1),.061f,gilt,5);
        quad(at(a,1.55f,1),at(a+.04f,1.89f,1),at(a+.26f,1.89f,1),at(a+.31f,1.55f,1),wall);
        quad(at(a+.26f,1.89f,1),at(a+.31f,1.55f,1),at(a+.31f,1.55f,.25f),at(a+.26f,1.89f,.25f),iron);
        quad(at(a+.04f,1.89f,1),at(a+.26f,1.89f,1),at(a+.26f,1.89f,.25f),at(a+.04f,1.89f,.25f),ivory);
        V p=at(a+.08f,1.4f,1.11f);
        box(p.x,p.y,p.z,.076f,.07f,.076f,lamp);
    }
    for(int i=0;i<3;i++){
        float y=1+i*.12f;
        rod({x,y,z},{x,y+.16f,z},.49f-.126f*i,i==0?iron:i==1?rim:lamp,12);
    }
    ball(x,1.42f,z,.23f,.04f,.23f,lamp,12);
}
static void chimney(float x,float y,float h,float r,bool lights){
    if(lights){glow(x,y,h+.12f,r*2.85f,hot,182);return;}
    cyl(x,y,h*.5f,r,h,0x874737,12,r*.68f);
    for(int i=0;i<6;i++)cyl(x,y,h*(.2f+i*.14f),r*(1.04f-i*.043f),i%2?.13f:.24f,i%2?iron:rim,12);
    cyl(x,y,h,r*.91f,.26f,steel,12);
    cyl(x,y,h+.14f,r*.72f,.03f,hot,12);
    for(int j=0;j<6;j++){
        V a{x+r*fcos(j*PI/3),y+r*fsin(j*PI/3),.4f};
        rod(a,{x+(a.x-x)*.75f,y+(a.y-y)*.75f,h},r*.064f,rim,4);
    }
}
static void smelter(const Place& p,bool lights){
    for(int s=-1;s<=1;s+=2){
        chimney(1.61f*s,-.42f,5.18f+s*.43f,.5f,lights);
        chimney(1.94f*s,.68f,3.22f-s*.24f,.32f,lights);
        if(lights)continue;
        for(int j=0;j<9;j++){
            float h=4.72f+jitter(p.seed+j+s)*s+.78f*s;
            ball(1.61f*s-.12f+.25f*jitter(p.seed+j),-.41f,h+.46f,.018f,.012f,.056f,pollen,4);
        }
    }
    if(lights){
        glow(0,1.32f,3.02f,2.89f,hot,175);
        glow(0,.51f,4.68f,1.86f,hot,191);
        return;
    }
    cyl(0,0,1.56f,1.54f,2.41f,dark,12,1.23f);
    cyl(0,0,2.78f,1.11f,1.74f,hot,16,.91f);
    cyl(0,0,3.62f,1.21f,.31f,iron,16);
    cyl(0,0,4.05f,1.09f,.69f,red,16,.67f);
    cyl(0,0,4.4f,.79f,.24f,steel,16);
    cyl(0,0,4.53f,.66f,.023f,pollen,16);
    for(int j=0;j<14;j++){
        float a=j*PI/7,u=fcos(a),v=fsin(a);
        rod({1.37f*u,1.37f*v,1.81f},{1.04f*u,1.04f*v,3.61f},.176f,0x632f29,6);
        rod({1.19f*u,1.19f*v,3.61f},{.71f*u,.71f*v,4.41f},.057f,gilt,5);
    }
    band(0,0,2.34f,1.54f,.41f,.194f,rim);
    for(int s=-1;s<=1;s+=2)for(int j=0;j<3;j++){
        float x=s*(1.81f-.141f*j),y=1.08f+.16f*j;
        V a{x,y,1.89f+j*.52f};
        rod({x,y,.46f},a,.112f,rim,6);rod(a,{x*.39f,.21f,a.z},.112f,rim,6);
    }
}
static void tree(float x,float y,float z,float r,unsigned seed,bool lights){
    // Mature resin trees are grown over a crown of suspended collection jars.
    if(!lights){
        cyl(x,y,z+.98f*r,.24f*r,1.96f*r,0x714634,8,.112f*r);
        for(int i=0;i<5;i++)
            cyl(x,y,z+(.41f+i*.21f)*r,(.296f-i*.018f)*r,.062f*r,i%2?rim:iron,8);
    }
    for(int i=0;i<8;i++){
        float a=i*2.39f,reach=i==7?0:r*(.72f+jitter(seed+i)*.3f);
        V end{x+reach*fcos(a),y+reach*fsin(a),z+r*(1.34f+.37f*jitter(seed+i+11)+.102f*i)};
        V bend{x+(end.x-x)*.61f,y+(end.y-y)*.61f,end.z-.43f*r};
        if(lights){
            if(i%2==1)glow(end.x,end.y,end.z-.21f*r,.56f*r,0xffac20,108);
            continue;
        }
        rod({x,y,z+.71f*r},bend,.098f*r,0x79482d);
        rod(bend,end,.054f*r,0x93664a);
        for(int j=0;j<4;j++){
            float u=end.x+.23f*r*fcos(j*1.98f),v=end.y+.23f*r*fsin(j*1.98f);
            float h=end.z+.14f*r*jitter(seed+i+j);
            ball(u,v,h,.41f*r,.43f*r,.295f*r,j%2?0x278673:0x3d784a);
            crown(u,v,h+.12f*r,.57f*r,seed+i+j,2);
            if(j%2)continue;
            rod({u,v,h},{u,v,h-.27f*r},.021f*r,gilt);
            ball(u,v,h-.31f*r,.081f*r,.081f*r,.125f*r,pollen);
        }
    }
}
static void nursery(const Place& p,bool lights){
    if(!lights){
        cyl(0,0,1.24f,1.61f,1.71f,iron,14,1.36f);
        cyl(0,0,1.92f,1.64f,.35f,roof,14,1.89f);
        band(0,0,2.14f,1.89f,.32f,.11f,gilt);
        for(int j=0;j<19;j++)crown(1.43f*fcos(j*.344f),1.43f*fsin(j*.344f),2.18f,.52f,p.seed+j,2);
        for(int s=-1;s<=1;s+=2){
            float x=1.58f*s;
            cyl(x,.85f,1.21f,.31f,1.33f,pollen,10);
            for(int j=0;j<3;j++)cyl(x,.85f,.61f+j*.61f,.37f,.14f,j==1?iron:gilt,10);
            rod({x,.85f,1.91f},{.78f*s,0,2.57f},.066f,rim);
        }
    }
    tree(0,0,2.1f,1.65f,p.seed,lights);
}
static void shard(V base,V tip,float r,bool ice){
    // Hexagonal prism with uneven facets and a chipped termination.
    Color faces[]={0x994123,0xea6426,0xf6a039,0xdb6328,0x873a1d,0xaf4319};
    Color frost[]={0x318eae,0x72c8df,0xa0e6ea,0x297695,0x468fbd,0x3964a6};
    auto at=[&](int i,float u){
        float a=i*PI/3+.26f,w=r*(1.f-.26f*u);
        return V{base.x+(tip.x-base.x)*u+w*fcos(a),base.y+(tip.y-base.y)*u+w*fsin(a),base.z+(tip.z-base.z)*u};
    };
    for(int j=0;j<6;j++){
        V a=at(j,0),b=at(j+1,0);
        V c=at(j+1,.75f+.059f*fsin(j*2.1f)),d=at(j,.75f+.059f*fsin(((j+5)%6)*2.1f));
        quad(a,b,c,d,ice?frost[j]:faces[j]);
        tri(c,d,tip,ice?(j%2?blue:ivory):(j%2?pollen:lamp));
        rod(a,d,r*.032f,ice?blue:pollen,4);
        rod(c,d,r*.026f,ice?blue:lamp,4);
    }
}
static void brine(const Place& p,bool lights){
    if(lights){
        glow(0,.55f,4.07f,1.77f,0x30ebff,134);
        glow(0,1.64f,2.39f,1.3f,0x67d9ff,106);
        return;
    }
    cyl(0,0,1.02f,1.83f,1.19f,iron,16,1.26f);
    for(int i=0;i<3;i++){
        float z=1.91f+i*1.19f,r=2.14f-i*.628f;
        cyl(0,0,z-.43f,r*.52f,.84f,ivory,24,r);
        cyl(0,0,z-.042f,r,.1f,0x47e0f9,24);
        band(0,0,z,r+.016f,.069f,.16f,rim);
        if(!i)continue;
        cyl(0,0,z-.94f,r*.45f,.68f,steel,16);
        // Foaming overflows and ripples in successive basins.
        for(int j=0;j<7;j++){
            float a=j*2*PI/7+.36f;
            for(int k=0;k<8;k++){
                float b=a+k*.041f+.102f*i;
                auto point=[&](float v){
                    float w=r+.47f*v;
                    return V{w*fcos(b),w*fsin(b),z+.056f*v-1.24f*v*v};
                };
                for(int l=0;l<4;l++)
                    rod(point(l*.25f),point((l+1)*.25f),.034f,k%3?0x47e0f9:blue,4);
                V q=point(1);
                ball(q.x,q.y,q.z,.131f,.131f,.093f+.13f*jitter(p.seed+k),blue,4);
            }
        }
    }
    for(int j=-2;j<=2;j++){
        float x=j*.25f;
        shard({x,0,4.28f},{x*2.4f,0,6.18f-.55f*fabsf(j)},.24f,true);
    }
    for(int s=-1;s<=1;s+=2)for(int j=0;j<3;j++){
        float x=s*(1.43f+j*.19f);
        shard({x,1.06f,.49f},{x*1.21f,1.31f,2.47f-.39f*j},.24f,true);
    }
}
static void lens(float x,float y,float z,float r,float pitch,Color c,int n=48){
    // Armillary circles with different orbital inclinations.
    auto at=[&](int i){
        float a=i*PI*2/n;
        return V{x+r*fcos(a),y+r*fsin(a)*fcos(pitch),z+r*fsin(a)*fsin(pitch)};
    };
    for(int i=0;i<n;i++)rod(at(i),at(i+1),.032f*r,c,4);
}
static void photonics(const Place& p,bool lights){
    if(lights){
        glow(0,.97f,3.98f,2.72f,0xb354ff,88);
        glow(0,1.1f,3.91f,1.24f,0xb676ff,101);
        glow(0,0,5.89f,.69f,0x58ddff,174);
        return;
    }
    cyl(0,0,1.13f,1.58f,1.27f,steel,16,1.49f);
    cyl(0,0,1.91f,1.59f,.42f,iron,16,.91f);
    cyl(0,0,2.15f,.93f,.098f,pane[PHOTOFIBER],24);
    for(int i=0;i<3;i++)lens(0,0,3.91f,1.99f-i*.234f,1.88f-.526f*i,i==1?gilt:steel);
    lens(0,0,3.91f,1.89f,1.88f,pane[PHOTOFIBER]);
    for(int j=0;j<2;j++){
        float z=2.97f+j*1.86f;
        cyl(0,0,z,.81f,.15f,iron,24);
        cyl(0,0,z+.09f,.77f,.046f,gilt,24);
        cyl(0,0,z+.137f,.53f,.051f,blue,24);
    }
    cyl(0,0,3.96f,.375f,1.76f,pane[PHOTOFIBER],24);
    for(int k=0;k<2;k++)for(int j=0;j<104;j++){
        auto point=[&](int step){
            float a=.31f*step+k*PI,r=.58f+.074f*fcos(a*.4f);
            return V{r*fcos(a),r*fsin(a),3.12f+.0157f*step};
        };
        rod(point(j),point(j+1),.044f,k?blue:pane[PHOTOFIBER],5);
    }
    for(int s=-1;s<=1;s+=2){
        float h=3.96f+jitter(p.seed+311)*.67f;
        float x=s*2.04f;
        cyl(x,0,h*.53f,.36f,h,steel,8,.164f);
        cyl(x,0,h,.29f,.42f,gilt,8,.13f);
        ball(x,0,h+.31f,.108f,.108f,.265f,blue);
        rod({x,0,1.01f},{x*.58f,0,2.56f},.13f,rim);
    }
    ball(0,0,5.91f,.162f,.162f,.27f,blue);
}
static void mine(const Place& p,bool lights){
    if(lights){
        glow(0,.81f,4.46f,2.95f,0xff8118,91);
        glow(0,.81f,5.61f,1.71f,0xffab2a,93);
        return;
    }
    cyl(0,0,1.04f,1.71f,1.35f,steel,8,1.96f);
    band(0,0,1.78f,2.03f,.39f,.17f,gilt,12);
    shard({0,-.08f,1.62f},{jitter(p.seed)*.68f,0,6.23f},.92f,false);
    for(int s=-1;s<=1;s+=2){
        for(int j=0;j<4;j++){
            float x=(.34f+j*.29f)*s,y=.09f+j*.29f;
            shard({x,y,1.33f},{x*(1.67f+.31f*(j%2)),y+.17f,5.12f-.56f*j+.91f*jitter(p.seed+j+s)},.514f,false);
        }
        for(int j=0;j<3;j++){
            float x=s*(2.06f-.39f*j),y=.78f+j*.34f;
            rod({x,y,.61f},{x*1.12f,y,1.71f},.148f,iron,6);
            rod({x*1.12f,y,1.71f},{x*.89f,y,2.42f},.132f,rim,6);
            ball(x*.89f,y,2.42f,.17f,.17f,.19f,steel);
        }
    }
    shard({0,1.15f,1.31f},{-.36f,1.32f,3.79f},.48f,false);
}
static void guild(const Place& p,bool lights){
    if(!lights)plinth(2.17f,1.81f,.49f);
    switch(p.product){
        case PHYTOGEL:farm(p,lights);break;
        case THERMOCLOTH:mill(p,lights);break;
        case FOAMSTONE:quarry(p,lights);break;
        case TITANATE:smelter(p,lights);break;
        case LUMINRESIN:nursery(p,lights);break;
        case CRYOSALT:brine(p,lights);break;
        case PHOTOFIBER:photonics(p,lights);break;
        case HELIOCLUSTER:mine(p,lights);break;
    }
}

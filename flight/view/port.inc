// Port diorama. Use the same metal, shadow pass and hulls as the shipyard.
// The dispatch spire, hiring hall, bazaar, inn and landing cradle are
// composed at fractions of the frame so their signs survive a narrow view.
namespace quay {
using yard::dark;using yard::gilt;using yard::steel;using yard::rim;
using yard::lamp;using yard::blue;using yard::ivory;
constexpr Color slate=0x434a51,roof=0x317982,iron=0x2d3b4e,red=0xb24134,wall=0x9398a1;
static void beacon(float x,float y,float z,float h,bool lights){
    if(lights){glow(x,y,z+h,.32f,0xff401e,152);return;}
    cyl(x,y,z+h*.5f,.031f,h,gilt,5,.008f);
    ball(x,y,z+h,.045f,.045f,.069f,0xff742a);
}
static void arch(float x,float y,float z,float w,float h,Color c){
    // A recessed clerestory with a brass point and a central mullion.
    for(int s=-1;s<=1;s+=2){
        V a{x+s*w,y,z+h*.72f},b{x,y,z+h};
        quad({x,y,z},{a.x,y,z},a,b,c);
        rod(a,b,.024f,rim,4);
        rod({a.x,y,z},a,.025f,gilt,4);
    }
    rod({x,y+.01f,z},{x,y+.01f,z+h},.014f,dark,4);
}
static void dome(float x,float y,float z,float r,float h,Color coat){
    // A glazed copper dome with vertical ribs and an open lantern.
    for(int i=0;i<6;i++){
        float a=i*PI/12,b=a+PI/12;
        float z0=z+h*fsin(a),z1=z+h*fsin(b);
        cyl(x,y,(z0+z1)*.5f,r*fcos(a),z1-z0,coat,24,r*fcos(b));
        for(int j=0;j<12;j++){
            float u=r*fcos(j*PI/6),v=r*fsin(j*PI/6);
            rod({x+u*fcos(a),y+v*fcos(a),z0},{x+u*fcos(b),y+v*fcos(b),z1},.021f,rim,4);
        }
    }
    cyl(x,y,z,r*1.04f,.072f,gilt,24);
    cyl(x,y,z+h,.11f,.22f,gilt,12);
    ball(x,y,z+h+.22f,.13f,.13f,.22f,lamp);
}
static void arcade(float x,float y,float z,int bays,float w,float h,Color c){
    box(x,y,z+h*.56f,bays*w,.4f,h*1.32f,iron);
    for(int i=0;i<bays;i++)arch(x+(i-(bays-1)*.5f)*w,y+.21f,z,.32f*w,h,c);
    for(int i=0;i<2;++i)box(x,y,z+h*1.16f*i,bays*w+.16f,.56f,.079f,rim);
}
static void dais(float x,float y,float z,float r){
    cyl(x,y,z-2,r*.83f,3.8f,dark,12,r);
    cyl(x,y,z-.19f,r*1.02f,.27f,steel,24);
    cyl(x,y,z-.12f,r*1.03f,.056f,gilt,24);
    cyl(x,y,z-.04f,r,.08f,iron,24);
    for(int i=0;i<12;i++){
        float a=(i+.5f)*PI/12;
        box(x+r*.96f*fcos(a),y+r*.96f*fsin(a),z-.23f,.16f,.18f,.59f,dark,a);
        box(x+r*.96f*fcos(a),y+r*.96f*fsin(a),z+.083f,.091f,.147f,.041f,lamp,a);
    }
}
static void plinth(float w,float d,float z){
    // Retaining walls, chipped kerbs and ribs cast into an older foundation.
    box(0,0,z*.5f-.19f,w*2,d*2,z+.34f,dark);
    box(0,0,z-.071f,w*2+.18f,d*2+.16f,.14f,0x645e58);
    for(int s=-1;s<=1;s+=2)for(int j=0;j<3;j++)
        box(w*s,(j-1)*d*.91f,z*.5f-.08f,.23f,.27f,z+.22f,steel);
    for(int i=-5;i<=5;i++)
        box(i*w*.18f,d+.106f,z-.07f,.159f*w,.12f,.134f,i%3?iron:rim);
}
#include "port-works.inc"
static void landing(bool lights,int hull){
    if(!lights){
        dais(0,0,.12f,2.93f);
        ring(2.69f,.13f,rim,64,.061f);
        ring(2.33f,.135f,lamp,80,.11f,true);
        ring(2.11f,.13f,steel);
        ring(1.56f,.13f,rim);
        for(int s=-1;s<=1;s+=2){
            cyl(s*1.1f,0,.37f,.16f,.47f,dark);
            cyl(s*1.1f,0,.52f,.231f,.13f,rim);
        }
    }else glow(-1.79f,-.52f,.68f,1.51f,0x2884ff,143);
    oz+=.906f*modelScale;
    modelScale*=1.33f;
    yard::ship(hull,true,lights);
}
#include "port-facades.inc"
#include "port-district.inc"
#include "port-streets.inc"
static void scene(float w,float h,int port){
    const Place p=settlementInfo(port);
    if(unsigned(p.product)>=COMMODITY_COUNT)return;
    const int hull=int(readGame(HULL,-1,HULL_ID));
    const float span=12*w/h;
    const float scale=span<17?span/17:1;
    const District map(p,span,scale);
    cx=cy=originX=ry=0;rx=1;
    originY=-.139f;rise=.9075f;dip=.42f;
    sx=2/span;sy=1.f/6;depthScale=.003f;
    for(float& v:cameraData)v=0;
    cameraData[0]=span*.5f;cameraData[1]=6;cameraData[2]=1;
    cameraData[5]=originY;cameraData[6]=rise;cameraData[7]=dip;
    cameraData[8]=float(p.seed%16384);
    cameraData[9]=p.orbital?1:0;
    cameraData[10]=readGame(GAME,0,WORLD_HOUR);
    cameraData[11]=scale;
    cameraData[12]=float(p.climate);
    cameraData[13]=float(p.product);
    cameraData[14]=float(p.size);
    cameraData[15]=p.remote()?1:0;
    // Port-only worldView rows 2..6 record lot origins and opaque
    // vertex intervals, read before the atlas can reuse the draw buffer.
    cameraData[36]=p.plan();cameraData[37]=map.channel;
    cameraData[38]=p.works;cameraData[39]=p.patched();
    cameraData[40]=p.stock;cameraData[41]=p.need;
    cameraData[42]=p.state;cameraData[43]=p.damage;
    cameraData[47]=-1;
    yardLight=true;
    yard::detail=false;
    skyline(span,p);
    for(int pass=0;pass<2;pass++){
        const bool lights=pass>0;
        yard::detail=false;
        concourse(span,p,map,lights);
        for(int j=0;j<(p.orbital?2:p.size-1)-p.state;j++){
            origin(-span*(.21f+.073f*j),-8.3f,.93f+j*.52f,.16f+j*.019f);
            modelScale=.227f-.054f*j;
            yard::ship(j,false,lights);
        }
        yard::detail=true;
        for(int i=0;i<SERVICES;i++){
            const Lot &lot=map.lot[i];
            lot.enter();
            int first=countV;
            switch(i){
                case HALL:
                    guild(p,lights);
                    if(!lights)for(int s=-1;s<=1;s+=2)standard(s,p.seed+s,p.patched());
                    break;
                case HIRE:case INN:habitat(p,lights,i==INN);break;
                case MARKET_HALL:market(p,lights);break;
                case BERTH:landing(lights,hull);break;
            }
            if(i!=BERTH)entrance(p,i,lights);
            if(!lights){
                float *out=cameraData+16+i*4;
                out[0]=lot.x;out[1]=lot.y;
                out[2]=float(first);out[3]=float(countV);
            }
        }
        if(!lights){
            yardLight=false;
            constexpr int backdrop[]={0,1,2,2,3,0};
            if(countV<=MAX_VERTS-6)for(int j:backdrop)
                vertices[countV++]={j==0||j==3?-1.f:1.f,j<2?-1.f:1.f,.99f,248u<<24};
            opaque=countV;
        }
    }
    yard::detail=false;
}
} // namespace quay

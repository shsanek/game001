// Ships are built along +X. The chart and inspection camera share the same
// silhouettes and engine positions. Fine tracery is only visible at the yard.
namespace yard {
using demo::shell;
constexpr Color steel=0x657484, dark=0x263244, rim=0xc59453, gilt=0xedbf72,
    ivory=0xe0d5ba, glass=0x176186, lamp=0xffde90, blue=0x91faff,
    red=0xb4323e, teal=0x387c79;
static bool detail;

// A swept wing section with a raised chine, a contrasting leading edge
// and a narrow, bevelled underside. Coordinates describe the two ribs.
struct Rib { float x,y,z,chord,h; };
static void wing(Rib a,Rib b,int s,Color coat){
    constexpr float u[]={0,.12f,.42f,.77f,.94f,1,.85f,.25f};
    constexpr float k[]={0,.6f,1,.76f,.38f,0,-.7f,-.79f};
    const Color colors[]={rim,coat,coat,coat,gilt,dark,steel,dark};
    auto at=[&](Rib p,int i){return V{p.x+p.chord*u[i],s*p.y,p.z+p.h*k[i]};};
    for(int i=0;i<8;i++){
        int j=(i+1)&7;
        V p=at(a,i),q=at(a,j),r=at(b,i),v=at(b,j);
        tri(p,q,r,colors[i]);tri(q,r,v,colors[i]);
        tri(p,q,{a.x+.4f*a.chord,s*a.y,a.z},dark);
        tri(r,v,{b.x+.4f*b.chord,s*b.y,b.z},rim);
    }
    if(!detail)return;
    rod(at(a,2),at(b,2),.009f,rim);
    rod(at(a,4),at(b,4),.012f,gilt);
    rod(at(a,1),at(a,2),.009f,rim);
    rod(at(a,2),at(a,3),.009f,rim);
}

// Faceted lanterns, pointed arches and finials on the upper galleries.
static void chapel(float x,float y,float z,float r,float h,Color cap){
    auto tier=[&](float a,float b,float w,float v,Color c){
        cyl(x,y,z+(a+b)*h*.5f,w*r,(b-a)*h,c,8,v*r);
    };
    tier(0,.35f,1,.86f,steel);
    tier(.35f,.55f,.81f,.81f,detail?lamp:gilt);
    tier(.55f,.59f,.99f,1,gilt);
    tier(.59f,.9f,.98f,.15f,cap);
    tier(.9f,1.08f,.15f,.015f,gilt);
    if(!detail)return;
    tier(.24f,.28f,.99f,1,rim);
    tier(.338f,.36f,.88f,.89f,gilt);
    tier(.48f,.5f,.88f,.88f,rim);
    tier(.86f,.88f,.25f,.265f,rim);
    ball(x,y,z+h*.978f,.088f*r,.088f*r,.12f*r,gilt);
    for(int i=0;i<8;i++){
        float a=i*PI/4,u=fcos(a)*r,v=fsin(a)*r;
        rod({x+u,y+v,z},{x+u*.88f,y+v*.88f,z+.58f*h},r*.091f,dark);
        rod({x+u,y+v,z+.59f*h},{x,y,z+.95f*h},r*.04f,rim,4);
        float b=a+PI/8;
        rod({x+.86f*r*fcos(b),y+.86f*r*fsin(b),z+.34f*h},
            {x+.86f*r*fcos(b),y+.86f*r*fsin(b),z+.57f*h},r*.031f,dark,4);
    }
}
static void gallery(int s,float start,float y,float z,int bays,float spacing,float h){
    if(!detail)return;
    box(start+spacing*(bays-1)*.5f,y*s,z,spacing*bays,.038f,h,dark);
    for(int i=0;i<bays;i++){
        float x=start+spacing*i,w=spacing*.2f;
        V apex={x,s*(y+.027f),z+h*.44f};
        for(int j=-1;j<=1;j+=2){
            V p={x+w*j,apex.y,z+h*.11f},q={p.x,p.y,z-.34f*h};
            tri(apex,p,{x,p.y,p.z},lamp);
            quad(p,q,{x,q.y,q.z},{x,p.y,p.z},lamp);
            rod(p,apex,.004f,gilt,4);rod(q,p,.004f,rim,4);
        }
        box(x+spacing*.5f,s*(y+.023f),z,.016f,.038f,h,rim);
    }
    for(int j=-1;j<=1;j+=2)
        box(start+spacing*(bays-1)*.5f,s*(y+.018f),z+h*.5f*j,spacing*bays,.028f,.018f,gilt);
}
static void motor(float x,float y,float z,float r,bool lights,float t,float power){
    if(lights){
        glow(x-r*.29f,y,z,r*3.5f,0x218eff,174);
        glow(x-r*.18f,y,z,r*1.7f,blue,211);
        for(int i=1;i<=5 && power>0;i++)
            glow(x-i*.49f*power,y,z,r*3.35f,0x348bff,149-i*23);
        return;
    }
    shell(x,x+1.66f*r,y,z,z,r,r*1.21f,r,r*1.21f,steel);
    shell(x-.08f*r,x+.08f*r,y,z,z,r,r*1.05f,r,r*1.05f,rim);
    shell(x-.12f*r,x,y,z,z,r*.81f,r*.84f,r*.81f,r*.84f,blue);
    if(!detail){
        float jet=r*(1.15f+.22f*fsin(t*7.f+y))+power;
        shell(x-jet,x-.105f*r,y,z,z,r*.09f,r*.74f,r*.09f,r*.74f,0x45baff);
        return;
    }
    for(int i=1;i<=4;i++){
        float p=x+r*i*.32f,k=r*(1.14f+i*.042f);
        shell(p,p+.12f*r,y,z,z,k,k,k,k,i==4?rim:dark);
    }
    for(int i=0;i<12;i++){
        float a=i*PI/6,u=fcos(a)*r,v=fsin(a)*r;
        rod({x-.14f*r,y+u,z+v},{x-.17f*r,y+u*.42f,z+v*.42f},r*.039f,steel,4);
    }
}
static void cabin(float x,float z,float len,float r){
    shell(x+.1f*len,x+len,0,z-.5f*r,z-.55f*r,1.09f*r,.49f*r,.61f*r,.41f*r,steel);
    shell(x,x+.24f*len,0,z,z+.43f*r,.8f*r,r,.66f*r,.83f*r,dark);
    shell(x+.24f*len,x+len,0,z+.43f*r,z-.06f*r,r,.37f*r,.83f*r,.16f*r,glass);
    shell(x+.24f*len,x+.83f*len,0,z+1.23f*r,z+.39f*r,.55f*r,.21f*r,.067f*r,.038f*r,detail?0x56c5dc:blue);
    for(int s=-1;s<=1;s+=2){
        rod({x+.24f*len,s*r,z+.55f*r},{x+len,s*r*.33f,z},.014f,gilt);
        if(detail)for(int i=0;i<4;i++){
            float q=.24f+.16f*i;
            rod({x+len*q,s*r*(.61f-.089f*i),z+r*(1.32f-.24f*i)},
                {x+len*q,s*r*(1.03f-.129f*i),z+r*(.55f-.12f*i)},.009f,rim);
            rod({x+len*q,0,z+r*(1.32f-.225f*i)},
                {x+len*q,s*r*(.61f-.089f*i),z+r*(1.32f-.225f*i)},.007f,dark);
        }
    }
}

#include "vesper.inc"

// Swift: a single annular drive and upswept, bifurcated vermilion fins.
static void swift(bool lights,float t,float power){
    motor(-1.39f,0,0,.273f,lights,t,power);
    if(lights){
        for(int s=-1;s<=1;s+=2)glow(-1.23f,s*.918f,.359f,.19f,0xff6239,169);
        glow(.842f,0,.144f,.211f,blue,164);
        return;
    }
    shell(-.992f,-.26f,0,0,0,.34f,.374f,.367f,.311f,dark);
    shell(-.26f,1.16f,0,0,-.041f,.377f,.182f,.304f,.141f,red);
    shell(1.16f,1.844f,0,-.041f,-.13f,.181f,.022f,.146f,.025f,rim);
    shell(-1.02f,-.904f,0,0,0,.358f,.369f,.377f,.38f,gilt);
    shell(-.524f,.113f,0,.304f,.261f,.172f,.129f,.124f,.045f,red);
    cabin(-.053f,.255f,1.049f,.192f);
    for(int s=-1;s<=1;s+=2){
        wing({-.656f,.21f,0,1.53f,.161f},{-1.286f,.913f,.357f,.608f,.109f},s,red);
        wing({-1.286f,.913f,.357f,.608f,.109f},{-1.741f,1.111f,.812f,.019f,.009f},s,red);
        wing({-.598f,.232f,0,1.612f,.125f},{-.908f,.958f,-.246f,.471f,.051f},s,dark);
        wing({-.908f,.958f,-.246f,.471f,.051f},{-1.145f,1.397f,-.23f,.032f,.015f},s,red);
        float y=.386f*s;
        shell(-1.115f,.014f,y,.01f,-.02f,.092f,.109f,.14f,.143f,steel);
        shell(.014f,.815f,y,-.02f,-.114f,.126f,.013f,.155f,.03f,gilt);
        rod({-.874f,.91f*s,-.214f},{-1.224f,.91f*s,.387f},.037f,rim);
        rod({-.67f,.349f*s,.172f},{1.276f,.151f*s,-.034f},.021f,ivory);
        if(!detail)continue;
        for(int i=0;i<4;i++){
            float u=.055f*i;
            rod({-.535f+u*1.1f,.284f*s,.141f},{-1.164f+u,.917f*s,.443f},.013f,dark);
            rod({-1.119f+u,.917f*s,.456f},{-1.622f,1.079f*s,.76f},.01f,gilt);
        }
        gallery(s,-.966f,.49f,.011f,7,.131f,.118f);
        for(int i=0;i<6;i++)box(-.898f+i*.054f,s*.132f,.367f,.03f,.126f,.05f,steel);
    }
    chapel(-.398f,0,.411f,.074f,.324f,rim);
    if(detail){
        fishplate(-.19f,.015f,.419f,.254f,.186f,steel,-.09f);
        fishplate(.246f,.266f,.231f,.277f,.129f,umber,-.113f);
        stay({-.39f,.017f,.68f},{-1.161f,.923f,.452f},.093f);
    }
}

// Argos: twin inhabited galleries flank a raised nave. Separate arcades,
// stepped roofs and buttresses make the added breadth readable from orbit.
static void argos(bool lights,float t,float power){
    for(int s=-1;s<=1;s+=2)motor(-1.512f,s*.754f,0,.249f,lights,t,power);
    motor(-1.386f,0,-.061f,.186f,lights,t,power);
    if(lights){
        glow(-.5f,0,.79f,.413f,0xff972d,129);
        for(int s=-1;s<=1;s+=2)glow(1.456f,.48f*s,.179f,.28f,blue,153);
        return;
    }
    shell(-1.146f,.985f,0,-.086f,-.066f,.52f,.529f,.346f,.333f,dark);
    shell(.983f,1.635f,0,-.066f,-.11f,.53f,.288f,.332f,.262f,teal);
    shell(1.635f,1.85f,0,-.11f,-.081f,.298f,.094f,.271f,.167f,rim);
    shell(-1.263f,.707f,0,.304f,.288f,.329f,.327f,.164f,.16f,teal);
    chapel(-.507f,0,.41f,.177f,.854f,dark);
    chapel(-.966f,0,.41f,.127f,.564f,rim);
    cabin(.533f,.317f,.969f,.238f);
    for(int s=-1;s<=1;s+=2){
        float y=.754f*s;
        box(-.073f,.51f*s,-.05f,2.185f,.824f,.404f,steel);
        shell(-1.198f,.948f,y,0,-.02f,.332f,.329f,.338f,.325f,dark);
        shell(.946f,1.48f,y,-.02f,-.041f,.331f,.117f,.324f,.17f,teal);
        shell(-1.219f,-1.066f,y,0,0,.355f,.37f,.364f,.364f,rim);
        for(int i=0;i<4;i++){
            float x=-1.047f+i*.496f;
            shell(x,x+.457f,y,.065f,.061f,.35f,.35f,.297f,.296f,teal);
            shell(x,x+.063f,y,.016f,.011f,.381f,.383f,.39f,.39f,rim);
            if(!detail)continue;
            if((s>0&&i==1)||(s<0&&i==3))
                fishplate(x+.265f,y,.384f,.308f,.271f,oxide,.065f);
            gallery(s,x+.12f,1.111f,.061f,4,.098f,.189f);
            rod({x,.321f*s,.309f},{x+.12f,y,.41f},.038f,steel);
            rod({x+.12f,y,.41f},{x+.12f,.97f*s,.379f},.018f,gilt);
            rod({x+.12f,.97f*s,.379f},{x+.12f,1.105f*s,.189f},.018f,gilt);
            rod({x+.12f,1.105f*s,.189f},{x+.12f,1.105f*s,.146f},.018f,rim);
            for(int j=0;j<5;j++)box(x+.19f+j*.054f,y,.371f,.032f,.282f,.023f,dark);
        }
        gallery(s,-1.094f,.339f,.348f,13,.131f,.163f);
        shell(.943f,1.239f,y,.292f,.155f,.183f,.134f,.145f,.071f,ivory);
        rod({1.011f,y,.423f},{1.455f,y,.166f},.037f,blue);
        chapel(-.954f,y,.317f,.103f,.564f,teal);
        chapel(.032f,y,.339f,.077f,.339f,dark);
        if(!detail)continue;
        for(int i=0;i<7;i++){
            float x=-1.151f+i*.268f;
            rod({x,0,.486f},{x,.282f*s,.411f},.019f,gilt);
            rod({x,.282f*s,.411f},{x,.352f*s,.183f},.023f,rim);
        }
        rod({-.507f,.149f*s,.701f},{-.905f,y,.56f},.024f,gilt);
        rod({-.507f,.149f*s,.701f},{.045f,y,.48f},.024f,rim);
        rod({1.013f,.42f*s,.219f},{1.793f,.101f*s,.075f},.033f,gilt);
    }
}
static void ship(int hull,bool close,bool lights,float t=0,float power=0){
    detail=close;
    if(hull==ARGOS)argos(lights,t,power);
    else if(hull==SWIFT)swift(lights,t,power);
    else vesper(lights,t,power);
}
static void flight(float t,bool lights,float power){
    int hull=int(readGame(HULL,-1,HULL_ID));
    lum=lights?1:1.28f;
    ship(hull,false,lights,t,power);
    if(lights&&!power)glow(-.4f,0,0,3.8f,0x438de3,69);
}
static void preview(float w,float h,int hull,float yaw,float elevation){
    rx=fcos(yaw);ry=fsin(yaw);
    rise=fcos(elevation);dip=fsin(elevation);
    cx=cy=originX=originY=0;
    sx=sy=1;depthScale=.003f;origin();modelScale=7;
    yardLight=true;
    ship(hull,true,false);
    yardLight=false;
    // Frame the opaque geometry, excluding the light halos. Never enlarge
    // the end-on views beyond the apparent span of the shortest ship.
    float x0=99,x1=-99,y0=99,y1=-99;
    for(int i=0;i<countV;i++){
        auto v=vertices[i];
        if(v.x<x0)x0=v.x;
        if(v.x>x1)x1=v.x;
        if(v.y<y0)y0=v.y;
        if(v.y>y1)y1=v.y;
    }
    float zoom=.84f*w/(x1-x0);
    if(zoom>w/18)zoom=w/18;
    if(zoom>.85f*h/(y1-y0))zoom=.85f*h/(y1-y0);
    sx=2*zoom/w;sy=2*zoom/h;
    originX=-sx*(x1+x0)*.5f;
    originY=-sy*(y1+y0)*.5f;
    for(int i=0;i<countV;i++){
        vertices[i].x=vertices[i].x*sx+originX;
        vertices[i].y=vertices[i].y*sy+originY;
    }
    const float norm=rx*rx+ry*ry;
    cameraData[0]=1/sx;cameraData[1]=1/sy;
    cameraData[2]=rx/norm;cameraData[3]=ry/norm;
    cameraData[4]=originX;cameraData[5]=originY;
    cameraData[6]=rise;cameraData[7]=dip;
    cameraData[43]=float(hull);
    cameraData[46]=cameraData[47]=0;
    constexpr int backdrop[]={0,1,2,2,3,0};
    for(int i:backdrop)
        vertices[countV++]={i==0||i==3?-1.f:1.f,i<2?-1.f:1.f,.99f,248u<<24};
    opaque=countV;
    ship(hull,true,true);
}
} // namespace yard

// Fixed industrial precinct. One parcel list supplies both the tactical
// footprints and the geometry. Only architectural detail depends on zoom.
#include "../core/district18.h"
namespace district18 {
using ship::slab;
using ship::glass;
using ship::girder;
using ship::halo;
using ship::finish;
using sites::min2;
using sites::max2;
using sites::mix;
using sites::onscreen;
using estate::Lot;
constexpr float pitch=1.7320508f,halfPi=PI*.5f;
constexpr Color black=0x141d24,seal=0x253039,steel=0x53616b,edge=0x889699,
    salt=0xe2d9bf,brass=0xcd913c,clay=0xbe5031,ice=0x75eeed,amber=0xffac41;
static estate::Plan plan;
static bool mine,town,detail,lights;
static float time;
static Color shell,paint,accent,deep;
static float east(float x){return (x-14)*pitch;}
static float south(float y){return (y-10)*1.5f*plan.side;}
static float midX(Lot q){return east((q.l+q.r)*.5f)+(q.t==q.b?((q.t&1)?.25f:-.25f)*pitch:0);}
static float midY(Lot q){return south((q.t+q.b)*.5f);}
static float width(Lot q){return (q.r-q.l+1)*pitch;}
static float depth(Lot q){return (q.b-q.t+1)*1.5f;}
static void pavement(float x,float y,float h,float w,float d,Color c){
    int start=countV;
    tile(x,y,h,w,d,c);
    for(int i=start;i<countV;i++)vertices[i].rgba=(vertices[i].rgba&0xffffff)|(242u<<24);
}
static void panel(float x,float y,float h,float w,float d,Color c){
    int start=countV;
    tile(x,y,h,w,d,c);
    finish(start);
}
static void hazard(float x,float y,float h,float span,float size,Color c=brass){
    int n=int(span/.38f);
    if(!n)return;
    const float step=span/n,skew=size*.59f;
    pavement(x,y,h,span,size,seal);
    int start=countV;
    for(int i=0;i<n;++i){
        float u=x-span*.5f+step*i;
        float v=u+step*.49f;
        quad({u,y-size*.5f,h+.004f},{v,y-size*.5f,h+.004f},
             {v+skew,y+size*.5f,h+.004f},{u+skew,y+size*.5f,h+.004f},c);
    }
    finish(start);
}
static void numeral(float x,float y,float h,float scale,int number,Color c){
    // Worn thermoplastic stencils. Separate strokes leave small bridges.
    constexpr int digit[]={63,6,91,79,102,109,125,7,127,111};
    int bits=digit[number%10];
    for(int j=0;j<7;j++)if(bits&(1<<j)){
        bool flat=j==0||j==3||j==6;
        float a=flat?0:j<3?.36f:-.36f;
        float b=j==0?-.64f:j==3?.64f:j==6?0:j==1||j==5?-.32f:.32f;
        pavement(x+scale*a,y+scale*b,h,scale*(flat?.64f:.15f),scale*(flat?.15f:.56f),c);
    }
}
static void arrow(float x,float y,float z,float s,Color c){
    int start=countV;
    for(int k=-1;k<=1;k+=2){
        float t=k*s;
        quad({x+.75f*s,y,z},{x+.12f*s,y+.44f*t,z},{x-.19f*s,y+.44f*t,z},{x+.44f*s,y,z},c);
    }
    tile(x-.18f*s,y,z,1.04f*s,.12f*fabsf(s),c);
    finish(start);
}
static void spill(float x,float y,float a,float b,Color tone,int strength,float h=.031f);
static void street(){
    if(lights || !onscreen(0,0,0,29))return;
    origin();
    const float w=50.4f;
    Color asphalt=town?0x524e4b:mine?0x414244:0x26303a;
    const Color line=mix(asphalt,salt,.68f);
    if(plan.split){
        const int s=plan.side;
        pavement(0,-6.8f*s,.0001f,4.38f,13.7f,asphalt);
        for(int k=-1;k<=1;k+=2){
            pavement(k*2.f,-8.01f*s,.002f,.108f,11.21f,brass);
            pavement(k*.62f,-8.01f*s,.003f,.295f,11.21f,mix(asphalt,black,.19f));
        }
        for(int j=0;j<5;j++)pavement(0,-s*(3.52f+2.f*j),.003f,.088f,.828f,line);
    }
    pavement(0,0,.001f,w,4.52f,asphalt);
    for(int k=-1;k<=1;k+=2){
        float y=k*2.03f;
        pavement(0,y,.003f,w,.081f,brass);
        pavement(0,k*2.20f,.004f,w,.104f,steel);
        pavement(0,k*.61f,.003f,w,.27f,mix(asphalt,black,.19f));
        for(int i=-10;i<=10;i++){
            if(!onscreen(i*2.4f,y,0,2))continue;
            pavement(i*2.4f,k*2.20f,.007f,.092f,.105f,black);
            if(i%3==0)panel(i*2.4f,y,.009f,.313f,.091f,edge);
        }
    }
    for(int i=-10;i<=10;i++){
        float x=i*2.4f;
        if(!onscreen(x,0,0,3))continue;
        if(i%5==1||i%5==-1)arrow(x,i<0?-1.05f:1.05f,.009f,i<0?.89f:-.89f,line);
        if(i==-4||i==4){
            for(int j=-4;j<=4;j++)pavement(x,j*.407f,.008f,.92f,.167f,line);
            pavement(x-.75f,0,.004f,.067f,3.54f,line);
        }else pavement(x,0,.004f,1.02f,.069f,line);
    }
    // Broad concrete court behind the entry checkpoint.
    if(town||mine){
        for(int s=-1;s<=1;s+=2){
            float x=17.82f*s;
            pavement(x,0,-.013f,12.41f,9.23f,town?0x88796b:0x5c5b5a);
            for(int e=-1;e<=1;e+=2){
                pavement(x,e*4.44f,-.006f,12.f,.075f,salt);
                for(int j=-2;j<=2;j++)pavement(x+2.32f*j,e*3.57f,-.005f,.053f,1.74f,salt);
            }
        }
    }
}
// The visible floor and the supporting foundation share one riser.
static void plinth(Lot q,Color c){
    float w=width(q),d=depth(q);
    origin(midX(q),midY(q),.32f);
    slab(0,0,-.245f,w,d,.471f,seal);
    slab(0,0,-.079f,w+.018f,d+.018f,.094f,steel);
    pavement(0,0,0,w,d,c);
    for(int s=-1;s<=1;s+=2){
        pavement(0,s*(d*.5f-.142f),.004f,w,.11f,edge);
        pavement(s*(w*.5f-.133f),0,.004f,.094f,d,edge);
    }
}
// Only actual visible figures may lower a roofline. Use the runner's
// interpolated foot position during a step. An unseen patrol must never
// signal its presence through a moving wall or an absent roof.
static V feet[32];
static int actors;
template<class Play>static void locate(const Play& play){
    actors=0;
    const int units=int(readGame(GAME,0,UNITS));
    for(int id=0;id<units&&actors<32;id++){
        int cell=play.cell(id);
        if(cell>=0 && fieldView::onFloor(cell) && coord(cell,VISIBLE))feet[actors++]=play.position(id,cell);
    }
}
static bool occupiedBehind(float x,float y,float halfWidth,float halfDepth,float h){
    for(int i=0;i<actors;i++){
        const V& p=feet[i];
        const float u=p.x-x,v=p.y-y;
        // Project a short segment towards the camera from the feet to
        // the height of the roof. Test against the wall in ground space.
        const float length=(h-p.z)*rise/dip;
        for(int j=1;j<=6;j++){
            float r=length*j/6;
            if(fabsf(u+ry*r)<halfWidth+.33f && fabsf(v+rx*r)<halfDepth+.33f)return true;
        }
    }
    return false;
}
// Wall-local +Y faces the interior. Foreground sections lose their upper
// storey, so a standing figure can be seen on either side of the opening.
static void wallRun(float x,float w,float h,bool cut,bool small){
    if(w<.1f)return;
    const float side=rx*rc-ry*rs<0?-1:1;
    const int panels=int((w+.55f)/1.57f)+1;
    const float band=w/panels;
    Color body=small?mix(shell,accent,.28f):shell;
    // Continuous header, feeder cable and short return into each bay.
    slab(x,0,h*.5f,w,.56f,h,deep);
    slab(x,0,h*.5f,w,.588f,h-.27f,body);
    slab(x,0,.19f,w,.73f,.38f,seal);
    slab(x,0,.388f,w,.75f,.081f,accent);
    slab(x,0,h-.136f,w,.71f,.133f,paint);
    slab(x,0,h-.033f,w,.84f,.086f,edge);
    panel(x,0,h+.016f,w,.56f,deep);
    panel(x,side*.245f,h+.023f,w,.056f,paint);
    if(!cut){
        slab(x,.519f,h-.193f,w,.51f,.192f,deep);
        slab(x,.765f,h-.21f,w,.119f,.241f,accent);
        if(detail){
            slab(x,.497f,.538f,w,.091f,.081f,brass);
            slab(x,.456f,.593f,w,.087f,.054f,steel);
        }
    }
    for(int i=0;i<=panels;i++){
        float u=x+band*i-w*.5f;
        slab(u,0,h*.5f,.14f,.788f,h+.09f,deep);
        slab(u,side*.402f,h*.48f,.093f,.072f,h*.89f,edge);
        if(!cut && i%2==0){
            girder(u-.169f,h-.865f,u+.16f,h-.22f,.642f,.117f,.31f,seal);
            slab(u,.444f,h-.171f,.214f,.86f,.33f,steel);
            slab(u,.862f,h-.191f,.26f,.118f,.288f,paint);
        }
        if(i==panels)break;
        float v=u+band*.5f;
        if(!cut){
            // Recessed clerestory and paired mullions over corrugated sheet.
            float z=h-.61f;
            slab(v,side*.305f,z,band-.114f,.049f,.6f,black);
            slab(v,side*.351f,z-.318f,band-.099f,.15f,.08f,edge);
            slab(v,side*.339f,z,band-.257f,.04f,.441f,small?0x456470:0x437a86);
            for(int k=-1;k<=1;k+=2){
                float a=v+k*band*.21f;
                slab(a,side*.379f,z,.052f,.05f,.492f,seal);
                if(detail)slab(a,side*.341f,z+.14f,band*.30f,.04f,.038f,0x87bac4);
            }
            if(detail)for(int j=-2;j<=2;j++)
                slab(v+.147f*band*j,side*.311f,.86f,.047f,.041f,.83f,paint);
            if(i%2==0)glass(v,.817f,z+.281f,band*.68f,.066f,.077f,town?0xffdc92:ice);
        }else if(detail){
            for(int j=-3;j<=3;j++)panel(v+.112f*band*j,0,h+.021f,.06f,.31f,steel);
            slab(v,side*.324f,.748f,band*.74f,.088f,.32f,mix(body,paint,.29f));
        }
    }
}
static void wall(float x,float y,float span,float gate,float door,float angle,bool small){
    origin(x,y,.32f,angle);
    const float face=rx*rc-ry*rs;
    const bool cut=face<.07f || occupiedBehind(x,y,angle==0||angle==PI?span*.5f:.48f,
                                                angle==0||angle==PI?.48f:span*.5f,2.77f);
    const float h=cut?1.12f:small?2.19f:2.41f;
    const float half=span*.5f;
    if(door<0){
        if(!lights)wallRun(0,span,h,cut,small);
        return;
    }
    float jamb=(door-.19f)*.5f;
    const Color gateLamp=small?amber:ice;
    if(!lights){
        // Tread ends sit outside the riser. No rail crosses a doorway.
        for(int j=0;j<3;j++)
            slab(gate,-.813f-.145f*j,-.225f-.04f*j,door-.19f,.15f,.30f-.081f*j,j%2?edge:steel);
        pavement(gate,0,.009f,door-.02f,1.03f,deep);
        for(int j=-2;j<=2;j++)pavement(gate,.18f*j,.013f,door-.18f,.061f,steel);
        hazard(gate,.65f,.016f,door-.14f,.208f,small?brass:0x92b5a7);
    }
    for(int s=-1;s<=1;s+=2){
        float edgeX=gate+jamb*s;
        if(lights){
            halo(edgeX,0,h+.19f,.65f,gateLamp,103);
            spill(edgeX,.56f,1.53f,2.1f,gateLamp,45);
            spill(edgeX,-1.47f,1.19f,1.4f,gateLamp,44,-.294f);
            continue;
        }
        float w=half-s*edgeX;
        wallRun(edgeX+s*w*.5f,w,h,cut,small);
        slab(edgeX,0,h*.49f,.31f,1.01f,h+.16f,steel);
        slab(edgeX,0,.26f,.39f,1.19f,.52f,accent);
        slab(edgeX,0,h+.107f,.37f,.94f,.132f,deep);
        glass(edgeX,0,h+.188f,.14f,.681f,.059f,gateLamp);
        for(int k=-1;k<=1;k+=2){
            slab(edgeX,k*.525f,h*.59f,.24f,.078f,h*.76f,deep);
            glass(edgeX,k*.569f,h*.653f,.065f,.037f,h*.39f,gateLamp);
        }
    }
}
static void hall(estate::Hall hall,bool small){
    Lot q=hall.lot;
    float x=midX(q),y=midY(q),w=width(q),d=depth(q);
    if(!onscreen(x,y,1,.59f*(w+d)))return;
    if(!lights){
        const Color floor=small?0x635951:mine?0x655e52:town?0x6a7774:0x506273;
        plinth(q,floor);
        const float span=w-3.1f;
        for(int s=-1;s<=1;s+=2){
            float v=2.14f*s;
            pavement(0,v,.006f,span,.064f,salt);
            pavement(0,v+.166f*s,.006f,span,.137f,mix(floor,accent,.76f));
            for(int i=-2;i<=2;i++)
                pavement(span*.182f*i,v+.671f*s,.007f,.068f,1.024f,salt);
        }
        pavement(0,0,.004f,2.77f,2.4f,mix(floor,deep,.39f));
        numeral(-.54f,0,.009f,1.23f,small?0:1,salt);
        numeral(.57f,0,.009f,1.23f,int(plan.district%9)+small,salt);
        arrow(-w*.5f+2.82f,0,.01f,.75f,salt);
        arrow(w*.5f-2.82f,0,.01f,.75f,salt);
    }
    for(int s=-1;s<=1;s+=2){
        int gate=(s*plan.side>0)==(q.t==2)?hall.street:hall.rear;
        wall(x,y+s*(d*.5f-.75f),w-1.11f,-s*(east(gate+.25f)-x),
             gate<0?-1:3.44f,s<0?0:PI,small);
        int door=s<0?hall.west:hall.east;
        wall(x+s*(w*.5f-.866f),y,d-1.45f,s*(south(door+.5f)-y),3.f,s*halfPi,small);
    }
}
#include "wide-machinery18.inc"
static void platform(){
    Lot q=plan.ramp;
    float w=width(q),x=midX(q),y=midY(q);
    if(!onscreen(x,y,1,w*.5f+6))return;
    if(!lights){
        plinth(q,mine?0x746756:town?0x70695e:0x46525c);
        float lane=w*.5f-1;
        for(int s=-1;s<=1;s+=2){
            pavement(0,s*1.911f,.006f,w-.4f,.078f,brass);
            pavement(0,s*2.091f,.008f,w-.4f,.142f,seal);
            pavement(0,s*2.079f,.012f,w-.4f,.061f,edge);
            arrow(lane*s*.63f,0,.009f,1,salt);
            hazard(lane*s,0,.01f,1.312f,.363f);
            for(int j=-2;j<=2;j++){
                float a=lane*j*.43f;
                pavement(a,s*1.769f,.009f,.741f,.094f,salt);
            }
        }
        numeral(-.519f,0,.01f,1.16f,2,brass);
        numeral( .519f,0,.01f,1.16f,int(plan.district%7)+1,brass);
    }
    // A recessed pair of rail tracks with rail clips and foot crossings.
    for(int k=-1;k<=1;k+=2){
        float v=3.411f*k;
        origin(x,y+v,.32f);
        for(int s=-1;s<=1;s+=2){
            if(lights){
                for(int j=-1;j<=1;j+=2)spill(j*(w*.5f-.59f),s*.487f,1.66f,.951f,amber,62);
                continue;
            }
            float r=s*.521f;
            pavement(0,r,.009f,w-.17f,.356f,black);
            pavement(0,r,.016f,w-.131f,.121f,edge);
            int n=int(w*.72f);
            for(int j=1;j<n;j++){
                float a=w*(float(j)/n-.5f);
                panel(a,r-.137f,.019f,.098f,.109f,steel);
                panel(a,r+.137f,.019f,.098f,.109f,steel);
            }
            glass((w*.5f-.406f)*s,r,.039f,.342f,.085f,.046f,amber);
            hazard((w*.5f-.864f)*s,r*2.291f,.012f,1.383f,.201f);
        }
    }
}
#include "ruin18.inc"
static void scene(int site,int location,float t,bool lightPass){
    mine=site==ASTEROID;
    town=site==SURFACE;
    detail=fieldView::local;
    time=t;
    lights=lightPass;
    plan.design((unsigned(location)<<2)|unsigned(site),unsigned(readGame(GAME,0,SEED)));
    shell=town?0xb1845b:mine?0x8e5e47:0x527080;
    paint=town?0xe4cc9d:mine?0xbca175:0xa9bbc0;
    accent=town?0x36797b:mine?0xe99d34:0xcb5a36;
    deep=town?0x423834:mine?0x3e3532:0x243546;
    if(!town&&!mine){
        switch((plan.district>>11)%3){
            case 0: accent=0xdb7836; paint=0xeed4a2; break;
            case 1: shell=0x457679; accent=0xe0ac40; deep=0x143538; break;
            default: break;
        }
    }
    street();
    hall(plan.depot,false);
    hall(plan.office,true);
    platform();
    for(int i=0;i<plan.count;i++)fixture(plan.items[i]);
    ruin::scene();
}
static void cell(int id,int terrain,bool aboard,bool lightPass){
    if(terrain==PLAIN)return;
    if(aboard)ship::cell(id,0,terrain,OPEN,lightPass);
    else sites::ground(id,0,terrain,OPEN,0,lightPass);
}
} // namespace district18

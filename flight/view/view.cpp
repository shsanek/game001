#include "view.h"
#include "../core/api.h"
#include "../core/goods.h"
#include "../core/chart.h"
#include "../core/ground.h"
namespace {
#include "geometry.inc"
static float cameraData[80];
#include "demo.inc"
#include "yard.inc"
#include "berths.inc"
#include "origins.inc"
#include "port.inc"
#include "planets.inc"
#include "sector.inc"
#include "ground.inc"
#include "tactical.inc"
#include "portrait.inc"
#include "stern31.inc"
} // namespace

int drawTitle(float width,float height,float seconds,int hull,int configuring){
    countV=opaque=0;
    if(width>0 && height>0 && hull>=0 && hull<HULL_COUNT)
        title::scene(width,height,seconds,hull,configuring);
    return countV;
}

int drawPort(float width,float height){
    countV=opaque=0;
    int port=int(readGame(GAME,0,DOCKED));
    if(width>0 && height>0 && port>=0 && readGame(GAME,0,PORT_OPEN)>0)
        quay::scene(width,height,port);
    return countV;
}

#if defined(__wasm__)
__attribute__((export_name("drawCabin")))
#endif
int drawCabin(float width,float height){
    countV=opaque=0;
    if(width>0 && height>0)berths::scene(width,height);
    return countV;
}

int drawYard(float width,float height,int hull,float yaw,float elevation){
    countV=opaque=0;
    if(width>0 && height>0 && hull>=0 && hull<HULL_COUNT)
        yard::preview(width,height,hull,yaw,elevation);
    return countV;
}

int drawPortrait(int person,int source){
    countV=opaque=0;
    portraits::draw(person,source);
    return countV;
}

int drawFitting(int person,int source,int index,int slot){
    countV=opaque=0;
    if((source!=MARKET&&source!=CARGO&&source!=PERSON)||index<0||
       fitInfo(source,index,person,slot,LOAD_AFTER)<0)return 0;
    auto kit=suits::Outfit::read(person,false);
    auto get=[&](int key){
        return source==PERSON?int(personItem(person,index,key)):int(readGame(source,index,key));
    };
    const suits::GearPart part{get(KIND),get(CONDITION),get(MAX_CONDITION)};
    if(slot==HELMET)kit.helmet=part;
    if(slot==SUIT)kit.suit=part;
    if(slot==MODULE)kit.module=part;
    if(slot==BATTERY)kit.charged=part.amount>0;
    portraits::draw(person,PERSON,&kit);
    return countV;
}

float actionDuration(int steps,int start,int via1,int via2,int via3){
    if(readGame(GAME,0,SCENARIO)!=TACTICAL)return 0;
    int path[]={start,via1,via2,via3,0};
    tactical::motion::Play play;
    play.read(0,steps,path);
    return play.length;
}

int *actionCells(){
    static int cells[32];
    return cells;
}

int draw(float width,float height,float cameraX,float cameraZ,
         float scale,float angle,float seconds,int hover,float craftX,float craftZ,
         float entrySeconds,float actionSeconds,int steps,int start,int via1,int via2,int via3,int record,int queued){
    countV=opaque=0;
    if(!(width>0 && height>0 && scale>0))return 0;
    cameraData[46]=cameraData[47]=0;
    cx=cameraX;cy=cameraZ;
    rise=.626f;dip=.78f;
    rx=fcos(angle);ry=fsin(angle);
    sx=scale*2/width;sy=scale*2/height;
    // Leave room under the scene for the camera controls.
    originY=.025f;originX=0;
    int scenario=int(readGame(GAME,0,SCENARIO));
    depthScale=scenario==ORBIT?.00015f:.003f;
    if(scenario==ORBIT || scenario==TACTICAL){
        const float basis=rx*rx+ry*ry;
        cameraData[0]=1/sx;cameraData[1]=1/sy;
        cameraData[2]=rx/basis;cameraData[3]=ry/basis;
        cameraData[4]=cx;cameraData[5]=cy;
        cameraData[6]=seconds;cameraData[7]=scale;
        if(scenario==ORBIT && readGame(GAME,0,GROUND_PLANET)>=0)surface::scene(width,height,scale,seconds,hover,craftX,craftZ,entrySeconds,actionSeconds);
        else if(scenario==ORBIT)sector::scene(scale,seconds,hover,craftX);
        else {
            int path[]={start,via1,via2,via3,0};
            tactical::scene(seconds,hover,scale,entrySeconds,actionSeconds,steps,path,record,queued? actionCells():nullptr);
        }
        return countV;
    }
    if(scenario!=DRILL)return 0;
    demo::belt(seconds);
    int n=int(readGame(GAME,0,TILES)),current=int(readGame(GAME,0,SELECTED));
    for(int id=1;id<n;id++){
        float x=readGame(TILE,id-1,X),y=readGame(TILE,id-1,Z);
        float dx=readGame(TILE,id,X)-x,dy=readGame(TILE,id,Z)-y;
        for(int i=6;i<15;i++){
            float fraction=i*.05f;
            origin(x+fraction*dx,y+fraction*dy);
            ball(0,0,0,.026f,.026f,.026f,0x93c7ea,4);
        }
    }
    for(int pass=0;pass<2;pass++){
        for(int id=0;id<n;id++){
            demo::beacons(id,readGame(TILE,id,X),readGame(TILE,id,Z),
                          seconds,id==current,id==hover,pass==1);
        }
        demo::courier(craftX,craftZ,seconds,pass==1);
        if(!pass)opaque=countV;
    }
    return countV;
}
const Vertex *mesh(){return vertices;}
int opaqueCount(){return opaque;}
const float *worldView(){return cameraData;}

float groundRay(float x,float y,float z,float mode){
    if(readGame(GAME,0,GROUND_PLANET)<0)return -1;
    surface::generate();
    if(mode==1)return surface::terrain::pick(x,y);
    return surface::lift(surface::height(globe::normalized({x,y,z})));
}

#if defined(__wasm__)
__attribute__((export_name("drawNaval")))
#endif
int drawNaval(float width,float height,float yaw,float pitch,float zoom,int group,float offset){
    countV=opaque=0;
    if(width>0 && height>0 && zoom>0 && readNaval(0,0,NAV_RESULT)!=NAV_IDLE)
        stern::scene(width,height,yaw,pitch,zoom,group,offset);
    return countV;
}

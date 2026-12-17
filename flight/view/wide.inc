// The simulation owns the staggered grid and visibility. Store only this
// frame's coordinates, its light mask and a compact list of visible cells.
namespace fieldView {
constexpr int maxColumns=39,maxRows=29,maxCells=maxColumns*maxRows;
static int columns,rows,visible[maxCells],count,towerFloor;
static bool onFloor(int id){return towerFloor<0 || int(coord(id,STOREY))==towerFloor;}
static bool wide,local,district,precinct,showGallery;
alignas(16) static unsigned char survey[maxCells];
static float marginX,marginZ;
static void prepare(int n,float entry){
    columns=int(readGame(GAME,0,COLUMNS));
    rows=int(readGame(GAME,0,ROWS));
    precinct=readGame(GAME,0,DISTRICT_LAYOUT)==19;
    towerFloor=readGame(GAME,0,URBAN_KIND)==7 ? int(readGame(GAME,0,CAMERA_FLOOR)) : -1;
    showGallery=towerFloor<0 && readGame(GAME,0,CAMERA_FLOOR)==1;
    wide=precinct||(columns==29 && rows==21);
    district=precinct||(wide && readGame(GAME,0,INFILTRATION)>0);
    // Each column fits losslessly in the mantissa of one highp float.
    // The orbit renderer uses these same uniforms only outside of combat.
    cameraData[46]=precinct?19:district?1:0;
    cameraData[47]=wide?1:0;
    marginX=.866025404f*(columns-13);
    marginZ=.75f*(rows-9);
    if(wide){
        if(precinct){
            if(towerFloor>=0){
                // Keep the shadow and mist textures centred in the common
                // 39 by 29 lattice. Never borrow light from another room.
                alignas(16) static unsigned char layer[maxCells];
                __builtin_memset(layer,0,sizeof(layer));
                __builtin_memset(survey,0,sizeof(survey));
                int offset=towerFloor*columns*rows;
                for(int i=0;i<columns*rows;++i){
                    int id=offset+i;
                    if(coord(id,DISTRICT_PART)==LOT_VOID)continue;
                    int x=i%columns+(maxColumns-columns)/2,y=i/columns+(maxRows-rows)/2;
                    layer[y*maxColumns+x]=survey[id]=coord(id,VISIBLE)?255:127;
                }
                cameraData[8]=float(reinterpret_cast<__UINTPTR_TYPE__>(layer));
            }else{
                for(int i=0;i<n;++i)survey[i]=coord(i,VISIBLE)?255:coord(i,EXPLORED)?127:0;
                cameraData[8]=float(reinterpret_cast<__UINTPTR_TYPE__>(survey));
            }
        }else for(int i=0;i<columns;i++){
            unsigned mask=0;
            for(int j=0;j<rows;j++)if(coord(j*columns+i,VISIBLE))mask|=1u<<j;
            cameraData[8+i]=float(mask);
        }
        cameraData[40]=marginX;
        cameraData[41]=marginZ;
        cameraData[42]=entry;
        // Stabilise the shadow projection on whole depth texels.
        float radius=5+fsqrt(1/(sx*sx)+1/(sy*sy*dip*dip));
        const float span=precinct?54:40;
        radius=radius<12?12:radius>span?span:radius;
        cameraData[43]=radius;
        auto snap=[&](float x){
            float extent=span-radius;
            float v=x>extent?extent:x<-extent?-extent:x;
            return __builtin_floorf(v*768/radius+.5f)*radius/768;
        };
        cameraData[44]=snap(cx);
        cameraData[45]=snap(cy);
    }
    count=0;
    for(int id=0;id<n;id++){
        if(precinct&&!survey[id])continue;
        float x=coord(id,X)-cx,z=coord(id,Z)-cy,h=coord(id,Y);
        if(fabsf(x*rx-z*ry)>1/sx+1.6f ||
           fabsf(rise*h-dip*(x*ry+z*rx)+originY/sy)>1/sy+1.8f)continue;
        visible[count++]=id;
    }
    local=!wide||count<182;
}
} // namespace fieldView

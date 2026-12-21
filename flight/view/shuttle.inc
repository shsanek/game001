// The pickup is carried beside the suit. A second stripe along the outside
// edge delineates the whole embarkation area, including reserve berths.
struct ShuttleBay {
    int crate=int(readGame(JOB,-1,SHUTTLE_CRATE));
    int kind=crate<0 ? -1 : int(readGame(STORY,-1,STORY_STAGE));
    bool medical=kind==STORY_STAGE_COLD || kind==STORY_STAGE_BEDS || kind==STORY_STAGE_RESERVE;
    int spare=medical ? int(readGame(STORY,-1,STORY_SUPPLY_EXTRA)) : -1;
    int pad=crate<0 ? -1 : int(readGame(JOB,-1,SHUTTLE_PAD));
    int owner=crate<0 ? -1 : int(readGame(JOB,-1,SHUTTLE_CARRIER));
    bool ready=crate>=0 && readGame(JOB,-1,SHUTTLE_READY)>0;
    bool inside(int cell) const {return cell>=0 && readGame(JOB,cell,SHUTTLE_ZONE)>0;}
    void berth(bool lights) const {
        if(!ready)return;
        // The ramp meets the western gate, behind the playable hexes.
        if(fieldView::towerFloor>0)return;
        landing::sill={fieldView::towerFloor==0 ? coord(pad,X)-6.5f : -34.45f,coord(pad,Z),.47f};
        landing::shuttle(1.83f,lights);
    }
    void draw(int id,float time,bool lights,int mover) const {
        constexpr Color amber=0xffbd4e,teal=0x5de6cf;
        if(inside(id)){
            if(!lights){
                depthBias=-.00115f;
                for(int d=0;d<6;d++){
                    const bool border=!inside(neighbor(id,d));
                    const float outer=border?.986f:.94f,inner=border?.89f:.925f;
                    quad(corner(d,outer,.037f),corner(d+1,outer,.037f),corner(d+1,inner,.037f),
                         corner(d,inner,.037f),border?teal:0x228881);
                }
                depthBias=0;
            }else if(ready)glow(0,0,.15f,.97f,teal,38);
        }
        if(id==spare)supplyCargo(kind,true,false,coord(id,OCCUPANT)>=0,lights,time);
        if(id!=crate || (owner>=0 && mover==owner))return;
        if(medical)return supplyCargo(kind,false,owner>=0,coord(id,OCCUPANT)>=0,lights,time);
        const float h=owner>=0?.82f:.36f,x=owner>=0?.5f:0;
        if(lights){
            glow(x,0,h,.97f,amber,78+25*fsin(time*4));
            return;
        }
        stripe(.89f,.816f,.055f,amber);
        if(echoCargo(kind,owner,x,h))return;
        if(distressCargo(kind,owner,x,h,time))return;
        // Steel corners, retaining bands, black gasket and numbered seal.
        const float scale=owner>=0?.53f:.86f;
        box(x,0,h,1.26f*scale,.82f*scale,.78f*scale,0xa65424);
        box(x,0,h+.3f*scale,1.34f*scale,.90f*scale,.21f*scale,0xf2a343);
        box(x,0,h+.19f*scale,1.31f*scale,.88f*scale,.07f*scale,0x231e21);
        for(int s=-1;s<=1;s+=2){
            box(x+s*.43f*scale,0,h,.14f*scale,.95f*scale,.86f*scale,0x394550);
            box(x+s*.43f*scale,0,h+.445f*scale,.105f*scale,.25f*scale,.05f*scale,0xdedbc3);
        }
        box(x,0,h+.428f*scale,.55f*scale,.5f*scale,.06f*scale,0x493326);
        for(int s=-1;s<=1;++s)box(x+s*.13f*scale,0,h+.48f*scale,.075f*scale,.37f*scale,.04f*scale,amber);
    }
};

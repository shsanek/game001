#include "suits.inc"
namespace tactical {
constexpr Color ice=0x8bc4ce,coral=0xe57d63,honey=0xe9b768;
static float coord(int id,int key){return float(readGame(TILE,id,key));}
static V corner(int i,float r,float h){
    constexpr float u[]={.8660254f,.8660254f,0,-.8660254f,-.8660254f,0};
    constexpr float v[]={-.5f,.5f,1,.5f,-.5f,-1};
    return {u[i%6]*r,v[i%6]*r,h};
}
static void stripe(float outer,float inner,float h,Color c){
    for(int i=0;i<6;i++)quad(corner(i,outer,h),corner(i+1,outer,h),corner(i+1,inner,h),corner(i,inner,h),c);
}
static void disk(float x,float y,float a,float b,float z,Color c){
    V p={x+a,y,z};
    for(int i=1;i<=16;i++){
        V q={x+a*fcos(i*PI/8),y+b*fsin(i*PI/8),z};
        tri({x,y,z},p,q,c);p=q;
    }
}
static void highlight(bool active,bool hover){
    if(active||hover){
        Color c=active?honey:ice;
        stripe(.973f,.898f,.009f,0x191b21);
        stripe(.960f,.924f,.015f,c);
        if(active)stripe(.887f,.868f,.015f,c);
    }
}
#include "wide.inc"
#include "route.inc"
#include "pirates.inc"
#include "maps.inc"
#include "ship.inc"
#include "wide-district18.inc"
#include "precinct19.inc"
#include "motion.inc"
#include "wildlife.inc"
#include "choir.inc"
#include "damage.inc"
#include "landing.inc"
#include "staging.inc"
#include "role-guides.inc"
#include "echo31.inc"
#include "download.inc"
#include "shift26.inc"
#include "convoy31.inc"
#include "salt31.inc"
#include "shuttle.inc"
#include "mine31.inc"
#include "salvage26.inc"
#include "pipes.inc"
#include "props.inc"
#include "gallery24.inc"
static void scene(float time,int hover,float zoom,float entry,float age,int steps,int *path,int record,const int *snapshot){
    int selected=int(readGame(GAME,0,SELECTED)),focus=int(readGame(GAME,0,ACTIVE));
    int n=int(readGame(GAME,0,TILES));
    const int site=int(readGame(GAME,0,SITE)),location=int(readGame(GAME,0,LOCATION));
    const bool aboard=site==REEF||site==DECK;
    const bool first=readGame(GAME,0,ROUND)==1;
    if(!first||!(entry>0)||entry>=(aboard?2.48f:2.84f))entry=0;
    const int base=int(readGame(GAME,0,COLUMNS)*readGame(GAME,0,ROWS));
    fieldView::prepare(readGame(GAME,0,URBAN_KIND)==7?n:base,aboard?entry:0);
    const bool precinct=fieldView::precinct;
    if(precinct)district18::precinct19::gather(site,location,time,entry);
    if(entry&&(!aboard||precinct))landing::locate();
    const bool showRanks=!fieldView::wide && site!=REEF && first && (!entry||(aboard&&entry>2.16f));
    motion::Play play;
    if(!entry)play.read(age,steps,path,record,snapshot);
    if(fieldView::district)district18::locate(play);
    const wildlife::Display signs(entry || play.mover>=0 ? -1 : selected);
    const roles::Reach reach(!entry);
    const bool sector=!entry && !play.count && !readGame(GAME,0,OUTCOME) &&
        actionInfo(REASON)==READY && itemskills::spread(int(actionInfo(ACTION_TYPE)));
    const DataPost terminal;
    const ShuttleBay bay;
    const Quarry mine;
    const Breakers scrap;
    const LiftCrew shift;
    int target=focus>=0 && selected==play.cell(focus)?hover:selected;
    const int drum=precinct && !entry && !play.count && !readGame(GAME,0,AUTOMATIC) &&
        target>=0 && coord(target,VISIBLE)==1 && coord(target,PROP_KIND)==PULSE_DRUM ? target : -1;
    int guideCell=-1;
    if(!entry&&play.mover<0&&focus>=0&&readGame(UNIT,focus,SIDE)==CREW&&
       !readGame(GAME,0,AUTOMATIC)&&!readGame(GAME,0,OUTCOME)){
        const int steps=routeInfo(0,PATH_STEPS),alarm=routeInfo(0,PATH_EXPOSURE);
        if(steps>0&&routeInfo(0,PATH_LEFT)>=0)guideCell=routeInfo(alarm?alarm:steps,PATH_CELL);
    }
    const int markerFocus=play.mover>=0?play.mover:focus;
    for(int pass=0;pass<2;pass++){
        if(pass)staging::shadows(aboard);
        if(precinct)district18::precinct19::scene(pass==1);
        else{
            if(aboard)ship::interior(site,location,time,pass==1);
            else sites::scene(site,location,time,pass==1);
            if(fieldView::district)district18::scene(site,location,time,pass==1);
        }
        if(pass&&entry&&aboard&&(!precinct||!district18::precinct19::defending))staging::release(entry);
        if(entry&&!aboard)landing::shuttle(entry,pass!=0);
        if(!entry && bay.ready)bay.berth(pass!=0);
        if(!entry && scrap.home>=0)scrap.berth(pass!=0);
        const int extra=fieldView::showGallery ? n-base : 0;
        for(int i=0;i<fieldView::count+extra;i++){
            const int id=i<fieldView::count?fieldView::visible[i]:base+i-fieldView::count;
            if(id>=base&&!coord(id,EXPLORED))continue;
            float x=coord(id,X),z=coord(id,Z),h=coord(id,Y);
            int actor=int(coord(id,OCCUPANT));
            int terrain=int(coord(id,TERRAIN)),obstacle=int(coord(id,COVER));
            bool active=id==selected && (!entry||(aboard&&entry>2.16f));
            origin(x,z,h);
            const int level=int(coord(id,LEVEL));
            if(id>=base&&fieldView::towerFloor<0){
                gallery24::platform(id,pass);
                origin(x,z,h);
            }
            if(!precinct){
                if(fieldView::district)district18::cell(id,terrain,aboard,pass==1);
                else if(aboard)ship::cell(id,level,terrain,obstacle,pass==1);
                else sites::ground(id,level,terrain,obstacle,location,pass==1);
            }
            if(precinct){
                fittings::draw(id,selected,time,zoom,pass!=0,play);
                origin(x,z,h);
            }
            const int hatch=precinct?int(coord(id,PIPE_END)):-1;
            if(hatch>=0){
                origin(x,z,h);
                pipeHatch(id,hatch,time,zoom,pass!=0,play);
            }
            if(!entry && scrap.home>=0){
                origin(x,z,h);
                scrap.draw(id,time,pass==1,play.mover);
            }
            if(!entry && shift.stage>=0){
                origin(x,z,h);
                shift.draw(id,time,pass==1,play);
                origin(x,z,h);
            }
            if(!entry && mine.drill>=0){
                origin(x,z,h);
                mine.draw(id,time,pass==1,play.mover);
            }
            if(!entry && bay.crate>=0){
                origin(x,z,h);
                bay.draw(id,time,pass==1,play.mover);
            }
            if(!entry && terminal.cell>=0){
                origin(x,z,h);
                terminal.draw(id,time,pass==1);
                origin(x,z,h);
            }
            const roles::Cover cover(!entry&&actor>=0&&actor!=play.mover&&actor!=play.partner&&
                coord(id,VISIBLE)==1&&play.cell(actor)==id?actor:-1);
            if(pass==1){
                if(sector){
                    const float power=coord(id,SECTOR_POWER);
                    if(power>0){
                        origin(x,z,h);
                        const bool friendly=actor>=0 && readGame(UNIT,actor,SIDE)==CREW;
                        const Color tone=friendly?0xff2828:0xff9827;
                        const Color fill=(rgba(tone,1)&0xffffff)|(unsigned(25+.74f*power)<<24);
                        for(int k=0;k<6;k++)if(countV+3<=MAX_VERTS){
                            vertex({0,0,.04f},fill);
                            vertex(corner(k,.95f,.04f),fill);
                            vertex(corner(k+1,.95f,.04f),fill);
                        }
                    }
                }
                if(cover.wall){
                    origin(x,z,h);
                    cover.light(time);
                }
                if(id==reach.via)glow(0,0,.108f,1.08f,suits::rigs::reach,112);
                if(active)glow(0,0,.085f,1.4f,honey,68);
                if(!entry&&actor>=0&&actor==markerFocus&&actor!=play.mover)glow(0,0,1.98f,.244f,honey,84);
                continue;
            }
            const int start=countV;
            if(n>base && id<base && fieldView::towerFloor<0)gallery24::landing(id);
            if(!aboard)sites::mark(id,active,id==hover,showRanks);
            else{
                if(showRanks){
                    const int team=int(coord(id,DEPLOYMENT));
                    if(team>=0)for(int i=0;i<6;i++){
                        const int next=neighbor(id,i);
                        if(next<0||int(coord(next,DEPLOYMENT))!=team)
                            ship::boundary(i,team);
                    }
                }
                highlight(active,id==hover);
            }
            if(!entry && coord(id,EXPOSURE)){
                origin(x,z,h);
                depthBias=-.00113f;
                // A continuous rim on the outside, paired cuts between
                // neighbours. Keep the centre clear for path costs.
                for(int k=0;k<6;k++){
                    const int next=neighbor(id,k);
                    const bool border=next<0||!coord(next,EXPOSURE);
                    const float outer=active||id==hover?.845f:.95f;
                    const float inner=outer-(border?.088f:.043f);
                    auto mark=[&](float start,float end,float a,float b,Color tone){
                        auto at=[&](float radius,float t){
                            return suits::blend(corner(k,radius,.026f),corner(k+1,radius,.026f),t);
                        };
                        quad(at(a,start),at(a,end),at(b,end),at(b,start),tone);
                    };
                    if(border)mark(0,1,outer+.018f,inner-.026f,0x451a20);
                    depthBias-=.00004f;
                    mark(border?0:.32f,border?1:.68f,outer,inner,border?0xff6349:0xef5848);
                }
                depthBias=0;
            }
            if(sector){
                // Filled, connected hexes are the exact Wasm footprint.
                // Keep a dark inner keyline over both light and dark decks.
                const float power=coord(id,SECTOR_POWER);
                if(power>0){
                    origin(x,z,h);
                    const bool friendly=actor>=0 && readGame(UNIT,actor,SIDE)==CREW;
                    const bool screened=coord(id,SECTOR_PASS)<100;
                    const Color tint=friendly?0xff594e:screened?0xffb05b:0xffdd84;
                    depthBias=-.0019f;
                    stripe(.97f,.941f,.032f,0x51331f);
                    for(int k=0;k<6;k++){
                        const int next=neighbor(id,k);
                        if(next>=0&&coord(next,SECTOR_POWER)>0)continue;
                        quad(corner(k,.982f,.044f),corner(k+1,.982f,.044f),
                             corner(k+1,.902f,.044f),corner(k,.902f,.044f),tint);
                    }
                    if(actor>=0){
                        stripe(.851f,.663f,.052f,0x362022);
                        stripe(.826f,.691f,.058f,tint);
                        // A red exclamation point stays over allies at risk.
                        if(friendly){
                            rc=rx;rs=-ry;
                            auto bar=[&](float lo,float hi,float w,Color c){
                                quad({-w,0,lo},{w,0,lo},{w,0,hi},{-w,0,hi},c);
                            };
                            bar(1.87f,2.52f,.14f,0x47161a);
                            depthBias-=.0003f;
                            bar(1.92f,2.04f,.072f,tint);
                            bar(2.12f,2.47f,.072f,tint);
                        }
                    }
                    depthBias=0;
                }
            }else if(!entry && drum<0 && coord(id,ACTION_ZONE)){
                // Broken arcs mark reach. Occupied legal targets also get
                // a full inner ring, distinct from the golden selection.
                origin(x,z,h);
                depthBias=-.00121f;
                const Color tone=actor>=0&&readGame(UNIT,actor,SIDE)==PIRATES?0xff906e:0x83dfd5;
                if(actor>=0)stripe(.814f,.737f,.025f,tone);
                else for(int k=0;k<6;k+=2){
                    const auto a=corner(k,.79f,.019f),b=corner(k+1,.79f,.019f);
                    const auto c=corner(k,.725f,.019f),d=corner(k+1,.725f,.019f);
                    quad(suits::blend(a,b,.25f),suits::blend(a,b,.75f),
                         suits::blend(c,d,.75f),suits::blend(c,d,.25f),tone);
                }
                depthBias=0;
            }
            if(drum>=0){
                origin(x,z,h);
                fittings::warn(id,drum,actor,time);
                depthBias=0;
            }
            if(actor>=0 && !entry && precinct && coord(id,VISIBLE) && readGame(UNIT,actor,STUN_TURNS)){
                if(!play.count || !play.beats[0].drum || play.beats[0].since()>.12f){
                    origin(x,z,h+1.79f,time*3);
                    ring(.32f,.03f,0xffbb46,15,.043f,true);
                    for(int j=0;j<3;j++){
                        const float a=j*2*PI/3;
                        ball(.35f*fcos(a),.35f*fsin(a),.024f,.086f,.086f,.108f,0xffda73,4);
                    }
                    origin(x,z,h);
                }
            }
            if(!entry&&obstacle>0&&coord(id,VISIBLE)&&(!precinct||coord(id,PROP_KIND)==PROP_NONE)&&
               (id==hover||id==selected||(guideCell>=0&&coord(guideCell,STOREY)==coord(id,STOREY)&&
                 hexDistance(id,guideCell)==1))){
                obstacleSign(obstacle,x,z,h,zoom);
                origin(x,z,h);
            }
            signs.mark(id,actor,time);
            if(id==reach.via){
                origin(x,z,h);
                reach.mark(zoom);
            }
            if(cover.value>0){
                origin(x,z,h);
                cover.badge(actor,zoom);
            }
            staging::guide(start);
        }
        if(!pass)staging::cast(time,zoom,markerFocus,aboard,entry,play);
        if(pass&&play.mover>=0&&!play.pipe&&play.cell(play.mover)>=0){
            const auto &p=play.runner.p;
            origin(p.x,p.y,p.z);
            glow(0,0,1.98f,.244f,honey,84);
        }
        const int overlays=countV;
        for(int i=0;i<play.count;i++)motion::effect(play.beats[i],zoom,pass!=0);
        if(!pass){
            route(zoom,focus);
            if(!play.count)link(time,zoom);
            staging::guide(overlays);
            opaque=countV;
        }
    }
}
} // namespace tactical

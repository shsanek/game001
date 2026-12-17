#include "spire28.h"
namespace tower28 {
using namespace spire28;
inline bool build(Plan& p){
    auto& b=p.b;
    static_cast<Grid&>(b)=towerGrid;
    for(int id=0;id<b.cells;++id)b.tiles[id].level=b.storey(id)*galleryLevel;
    p.x=3;
    p.y=6;
    const bool mirror=p.next(2);
    auto at=[&](int f,int x,int y){return f*b.base()+(mirror?12-y:y)*b.columns+x;};
    auto put=[&](int f,int x,int y,DistrictPart part,int zone){
        auto& t=b.tiles[at(f,x,y)];
        t.part=part;
        t.zone=zone;
        t.cover=part<LOT_BENCH?HIGH_COVER:part==LOT_BENCH?LOW_COVER:OPEN;
    };
    // Two boarding balconies face opposite approaches. The outermost
    // stripe of each platform is wide enough for a full evacuation.
    for(int f=0;f<=2;f+=2)for(int i=0;i<6;++i)for(int y=2;y<=10;++y){
        if(!i && absInt(y-6)==4)continue;
        put(f,f?28-i:i,y,LOT_DOCK,i?Pad:Beacon);
    }
    // A medevac tender on the upper berth. The lift ducts sit on their
    // own staggered cells. Keep both walking lanes and the far edge free.
    for(int x=24;x<=26;++x)put(2,x,6,LOT_MACHINE,Tender);
    for(int y=5;y<=7;y+=2)for(int x=24;x<=25;++x)put(2,x,y,LOT_MACHINE,Turbine);

    const int first[]={8+p.next(2),9+p.next(2)},last[]={14+p.next(2),14+p.next(2)};
    for(int f=0;f<3;++f){
        const int west=f==0?Lobby:f==1?Workshop:Relay;
        const int east=f==0?Freight:f==1?Ward:Control;
        for(int x=6;x<=22;++x)for(int y=1;y<=11;++y){
            bool rim=x==6||x==22||y==1||y==11;
            put(f,x,y,rim?LOT_WALL:LOT_HALL,rim?Window:x<14?west:east);
        }
        // The shut express lifts share the same service shaft. A pair
        // of transverse corridors flank the machinery on every floor.
        for(int x=13;x<=14;++x)for(int y=5;y<=7;++y)
            put(f,x,y,LOT_MACHINE,Lift);
        for(int x=11;x<=16;++x)for(int y=4;y<=8;y+=4)
            put(f,x,y,LOT_LANE,Stair);
        // Keep the outside of each flight a free lane. A solid riser
        // reserves the lower tread footprint and the opening above it.
        for(int side=0;side<2;++side){
            int y=side?9:3;
            if(f<2){
                int x=f?last[side]:first[side];
                const int pair=f*4+side*2;
                b.stairs[pair]=at(f,x,y);
                b.stairs[pair+1]=at(f+1,x+1,y);
                put(f,x,y,LOT_BRIDGE,Stair);
                put(f,x+1,y,LOT_MACHINE,Hatch);
            }
            if(f){
                int x=f==1?first[side]:last[side];
                put(f,x,y,LOT_MACHINE,Hatch);
                put(f,x+1,y,LOT_BRIDGE,Stair);
            }
        }
        // The repair balconies bypass a cross-wall on the infirmary
        // floor. No escape from the unprotected service catwalks.
        if(f==1){
            for(int s=-1;s<=1;s+=2){
                int left=8+p.next(2),right=17+p.next(3);
                for(int x=left;x<=right;++x)put(f,x,6+s*6,LOT_BRIDGE,Terrace);
                for(int x=left;x<=right;x+=right-left)put(f,x,6+s*5,LOT_GATE,Door);
            }
        }
        const int partition=f==2?17:16+p.next(2);
        // Cargo screening, ward and dispatch rooms have side entrances.
        // Shift the openings and the long side of the partition together.
        int gap=2+p.next(2),far=8+p.next(3);
        for(int y=2;y<=10;++y){
            if(f==1 && y>=8)continue;
            if(f==1 && y<=4)continue;
            put(f,partition,y,y==gap||y==far||y==6?LOT_GATE:LOT_WALL,east);
        }
        if(f==0){
            for(int y=3;y<=9;y+=3)put(f,6,y,LOT_GATE,Door);
            put(f,6,5,LOT_GATE,Door);
            for(int x=8;x<=10;++x)put(f,x,7,LOT_BENCH,Desk);
            put(f,8,5,LOT_BENCH,Stool);
            put(f,9,5,LOT_BENCH,Stool);
            for(int y=3;y<=9;y+=3){
                int x=18+p.next(2);
                put(f,x,y,LOT_CRATE,Case);
                put(f,x+1,y,LOT_BENCH,Case);
            }
        }else if(f==1){
            const int cut=first[1]+2;
            for(int y=2;y<=10;++y)
                if(y!=4&&y!=8&&y!=6)put(f,cut,y,LOT_WALL,Workshop);
            put(f,8,5,LOT_MACHINE,Coil);
            put(f,8,7,LOT_MACHINE,Coil);
            put(f,9,7,LOT_BENCH,Desk);
            for(int y=4;y<=8;y+=4)for(int x=18;x<=21;++x)
                put(f,x,y,x==19?LOT_GATE:LOT_WALL,Ward);
            for(int y=2;y<=10;y+=8)for(int x=18;x<=21;x+=2)put(f,x,y,LOT_BENCH,Cot);
            put(f,20,6,LOT_BENCH,Desk);
        }else{
            for(int y=4;y<=8;y+=2)put(f,22,y,LOT_GATE,Door);
            for(int x=8;x<=11;x+=3)for(int y=3;y<=9;++y)
                if(y!=5&&y!=8)put(f,x,y,LOT_MACHINE,Server);
            // Put the relay board behind its operator, facing the door.
            int col=18+p.next(4),row=p.next(2)?3:9;
            p.goal=at(f,col,row);
            put(f,col,row,LOT_HALL,Control);
            put(f,col,row==3?2:10,LOT_MACHINE,Display);
            for(int x=18;x<=21;++x)if(x!=col)
                put(f,x,row==3?4:8,LOT_BENCH,Desk);
            put(f,19,row==3?9:3,LOT_MACHINE,Coil);
            put(f,20,row==3?9:3,LOT_MACHINE,Coil);
        }
    }
    // A partition must never overwrite a reserved landing.
    for(int id:b.stairs)
        if(!b.vacant(id)||b.tiles[id].zone!=Stair||!b.inContact(id,b.stair(id)))return false;
    b.patrol[0][3]=p.goal;
    return true;
}
}

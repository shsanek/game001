#include "avenue28.h"
namespace centre28 {
using namespace avenue28;
// Streets follow the apron. Two buildings facing each other frame a pair
// of squares. A public entrance, side entrance and back-of-house alley
// give access from three directions, even if the fire door stays shut.
inline void block(Plan& p,int left,int right,int front,int sign,int depth,int address){
    auto put=[&](int x,int y,DistrictPart part,int zone=0){
        p.put(x,front+sign*y,part,zone ? zone : address);
    };
    const int mid=(left+right)/2;
    const bool office=address==Transit,shop=address==Market||address==Cafe;
    const int door=office ? mid : mid+p.next(3)-1;
    const int back=office||address==Hotel||door<=mid ? right-2 : left+2;
    for(int y=0;y<=depth;++y)for(int x=left;x<=right;++x)
        put(x,y,x==left||y==0||x==right||y==depth?LOT_WALL:LOT_HALL);
    put(door,0,LOT_GATE);
    if(office||shop)put(door+1,0,LOT_GATE);
    put(back,depth,LOT_GATE);
    const int side=office || (left&&p.next(2)) ? left : right;
    put(side,2+p.next(2),LOT_GATE);
    // The service court has sorted loads under the loading bay
    // and one open lane running behind the buildings.
    const int loading=back<=mid ? right-1 : left+1;
    if(sign>0 ? front+depth<=H-4 : front-depth>=3){
        put(loading,depth+1,LOT_CRATE,Stock);
        put(loading+(loading>mid?-1:1),depth+1,LOT_CRATE,
            address==Garage||address==Market ? CargoLift : Stock);
        if(shop||address==Garage){
            const int drum=cell(loading,front+sign*(depth+1));
            const int slot=address==Garage ? 2 : address==Cafe ? 3 : 4;
            p.b.fixtureCell[slot]=drum;
        }
    }
    if(office){
        // A vestibule opening onto flight control. Counter and terminal
        // face the glass wall and the boarding ramp. The maintenance
        // door bypasses the counter from the square.
        const int partition=right-3;
        for(int y=3;y<depth;y++)put(partition,y,y==4?LOT_GATE:LOT_WALL);
        for(int i=left+2;i<=mid;++i)put(i,2,LOT_BENCH,Desk);
        put(left+1,depth-1,LOT_MACHINE,Screen);
        put(left+2,depth-1,LOT_MACHINE,Screen);
        put(right-1,depth-1,LOT_MACHINE,Power);
        p.goal=cell(left+2+p.next(2),front+sign*(depth-2));
        p.b.fixtureCell[0]=cell(left+2,front);
        p.b.panel[0]=cell(left+1,front);
        p.b.axis[0]=3;
    }else if(shop){
        for(int i=0;i<2;++i){
            put(left+2+i,2,LOT_BENCH,address==Market ? Rack : Table);
            put(right-2-i,depth-2,LOT_BENCH,address==Market ? Rack : Table);
        }
        put(loading,depth-1,LOT_MACHINE,Rack);
        if(address==Market){
            // Merchants open onto a covered arcade. Recess the shopfront
            // under the colonnade, with a second entrance around the stalls.
            for(int i=left+1;i<right;++i){
                put(i,0,(i-left)%4==0?LOT_MACHINE:LOT_COURT,(i-left)%4==0?Lamp:Sidewalk);
                put(i,1,i==mid||i==mid-1?LOT_GATE:LOT_WALL);
            }
        }else{
            // The café opens onto the arrival square. The two tables
            // inside screen a side passage past the kitchen.
            put(left+1,0,LOT_GATE);
            put(left+1,1,LOT_HALL);
            put(right-1,1,LOT_BENCH,Seat);
        }
    }else{
        const int end=side==left ? right-1 : left+1;
        put(end,1,LOT_MACHINE,Lift);
        put(end,2,LOT_MACHINE,Lift);
        if(address==Garage){
            for(int i=mid-1;i<=mid+1;++i)put(i,3,LOT_MACHINE,Overhaul);
            put(left,3,LOT_GATE);
            put(left,4,LOT_GATE);
            // The garage's enclosed maintenance bay narrows the northern
            // bypass. The cargo pod fits through the double service door.
            for(int i=mid;i<right;++i)put(i,depth-1,i==mid+1?LOT_GATE:LOT_WALL);
        }else{
            for(int i=mid-1;i<=mid+1;++i)put(i,depth-2,LOT_BENCH,address==Clinic ? Medpod : Desk);
            if(address==Hotel){
                p.b.fixtureCell[1]=cell(mid-1,front+sign*depth);
                p.b.panel[1]=cell(mid,front+sign*depth);
                p.b.axis[1]=0;
                // Two projecting reception wings wrap a small court.
                for(int i=left;i<=right;++i)if(i<left+3 || i>right-3){
                    put(i,-1,LOT_WALL);
                    if(i==left+1||i==right-1)put(i,0,LOT_HALL);
                    if(i==left+2||i==right-2)put(i,0,LOT_GATE);
                }
            }else{
                // Separate the ward from the dispensary by a dogleg.
                const int cut=left+2;
                for(int j=depth-1;j>=depth-2;--j)put(cut,j,j==depth-2?LOT_GATE:LOT_WALL);
                put(cut+1,depth-1,LOT_BENCH,Desk);
            }
        }
    }
}
inline bool build(Plan& p){
    const int main=14,west=9+p.next(3),east=24+p.next(3);
    const int officeSide=p.next(2)?-1:1;
    const bool express=p.next(2);
    // Some streets were built around the older freight yard. On those
    // streets the new passenger terminal occupies the far end of the
    // boulevard. Move all four façades with their associated landing
    // pads, access roads, lift shafts and receiving docks.
    const bool terminalEnd=p.seed%3==0;
    // Two access corridors connect the cross streets. All four
    // entrances to the terminal plaza remain clear of the landing pads.
    int boarding=0,freight=0;
    for(int y=0;y<H;++y)for(int x=0;x<W;++x){
        const int dy=absInt(y-main);
        const bool crossing=x==west || x==east;
        const bool service=absInt(east-x)<=1 || (absInt(west-x)<=1 && ((y<main)==(officeSide<0) || express));
        if(dy<=2)p.put(x,y,LOT_LANE,crossing?Crossing:dy?Deck:Apron);
        else if(service)p.put(x,y,LOT_LANE,Junction);
        else p.put(x,y,LOT_COURT,dy==3 ? Sidewalk : dy>=12 ? Service : Courtyard);
    }
    for(int s=-1;s<=1;s+=2){
        const bool office=officeSide==s;
        const int first=office?Clinic:Cafe,last=office?Garage:Market;
        const int middleEnd=east-2-p.next(2);
        const int inner=terminalEnd ? east+2 : west+2;
        const int outer=terminalEnd ? W-2 : middleEnd;
        const int cargo=terminalEnd ? west+2 : east+2;
        const int cargoEnd=terminalEnd ? middleEnd : W-2;
        // The arrival plaza is deep enough for both ranks on the near
        // curb. Shopfronts continue along the two cross streets.
        block(p,0,west-2,main+s*5,s,5+p.next(2),first);
        block(p,inner,outer,main+s*(office?5:6),s,office?6:5,office?Transit:Hotel);
        block(p,cargo,cargoEnd,main+s*(4+p.next(2)),s,6,last);
        if(office)boarding=(inner+outer)/2+1;
        else freight=(cargo+cargoEnd)/2;
        const int forecourt=main+4*s;
        for(int x=inner;x<=outer;++x){
            if(x==inner||x==outer)p.put(x,forecourt,LOT_MACHINE,Tree);
            else if((!office&&x==inner+1)||x==outer-1)p.put(x,forecourt,LOT_BENCH,Seat);
        }
        // Opposite the dispatch desk, a fountain and its raised coping
        // form an island. Leave an uninterrupted approach to the hotel.
        if(!office){
            const int axis=(inner+outer)/2;
            for(int x=axis-1;x<=axis+1;++x)p.put(x,forecourt,LOT_BENCH,Basin);
            p.put(axis,forecourt,LOT_MACHINE,Island);
        }
        p.put(6,main+3*s,LOT_BENCH,Planter);
        p.put(7,main+3*s,LOT_MACHINE,Tree);
        p.put(cargo,main+3*s,LOT_MACHINE,Lamp);
        p.put(cargoEnd-3,main+3*s,LOT_BENCH,Planter);
        // Keep shop doors and kerb ramps clear. Café seating belongs
        // beside the opening. Emergency services get a separate lay-by.
        if(!office)p.put(west-3,main+4*s,LOT_BENCH,Seat);
        else p.put(1,main+4*s,LOT_BENCH,Planter);
        // Return walls and sheltered waste storage at the side of each
        // rear court leave a continuous escape route at the perimeter.
        for(int x=0;x<=W-1;++x){
            if(x!=west-2&&x!=cargo&&x!=0&&x!=cargoEnd)continue;
            for(int i=10;i<=12;++i){
                auto& base=p.b.tiles[cell(x,main+s*i)];
                if(base.part==LOT_COURT)p.put(x,main+s*i,LOT_WALL,x<west ? first:last);
            }
        }
        for(int x=3;x<=31;x+=14){
            const int court=main+s*13;
            p.put(x,court,LOT_MACHINE,Tree);
            p.put(x+1,court,LOT_BENCH,Planter);
        }
    }
    // A broad passenger craft at the dispatch hall and a smaller
    // rescue pod outside the clinic. Off-axis fans sit on their own
    // half-offset cells, leaving a lane around either end of the hull.
    auto pad=[&](int x,int span,int zone){
        for(int i=-span;i<=span;++i)p.put(x+i,main,LOT_MACHINE,zone);
        for(int s=-1;s<=1;s+=2){
            p.put(x-span,main+s,LOT_MACHINE,Nacelle);
            p.put(x+span-1,main+s,LOT_MACHINE,Nacelle);
        }
    };
    pad(6,1,AirAmbulance);
    pad(boarding,2,Shuttle);
    p.put(boarding-1,main+officeSide,LOT_BENCH,Ramp);
    p.put(west+2,main-officeSide*2,LOT_MACHINE,Kiosk);
    // The hoist transfers a pallet into the market aisle. Neither
    // the service lane to the arcade nor the garage door is blocked.
    for(int i=1;i<=3;++i)p.put(freight-i,main,LOT_MACHINE,Lighter);
    p.put(freight,main,LOT_MACHINE,Hoist);
    for(int x=0;x<=4;++x)for(int y=main-3;y<=main+2;++y)
        if(x==0 || x==1 || y==main-3)p.put(x,y,LOT_DOCK,Sidewalk);
    return true;
}
}

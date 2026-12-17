#pragma once
#include "world.h"

// A vessel has a stable footprint. Time of contact changes the combat
// rolls, never the positions of doors, service bays or escape hatches.
namespace choirDeck {
using namespace field;
constexpr int cell(int x,int y){return estate19::cell(x,y);}
struct Plan {
    Board& b;
    void put(int x,int y,DistrictPart part,int room,int level=0){
        auto& t=b.tiles[cell(x,y)];
        t.part=part;
        t.zone=room;
        t.cover=part==LOT_BENCH ? LOW_COVER : part<LOT_BENCH ? HIGH_COVER : OPEN;
        t.level=level;
        t.terrain=part==LOT_BRIDGE ? DIFFICULT : PLAIN;
    }
    void rect(int left,int top,int right,int bottom,DistrictPart part,int zone,int level=0){
        for(int y=top;y<=bottom;++y)
            for(int x=left;x<=right;++x)put(x,y,part,zone,level);
    }
    void ship(const hull::Vessel& h){
        const bool swift=h.kind==SWIFT,argos=h.kind==ARGOS;
        // A broad two-hold freighter, a courier with a single narrow
        // engine spine, or two parallel gun galleries on the corvette.
        const int room=argos ? BAY_FREIGHT : swift ? BAY_DRIVE : BAY_BATTERY;
        rect(3,10,14,17,LOT_HALL,room);
        rect(15,13,38,15,LOT_LANE,BAY_DRIVE);
        rect(13,11,13,16,LOT_GATE,BAY_LOCK);
        for(int side=-1;side<=1;side+=2){
            const int y=side<0 ? 10 : 17;
            const int outer=argos ? 8 : swift ? 4 : 6;
            for(int i=1;i<=outer;++i){
                rect(11,y+i*side,13,y+i*side,LOT_GATE,room);
                if(!swift || i<3)rect(24,y+i*side,26,y+i*side,LOT_LANE,room);
                if(i==1)continue;
                rect(10,y+i*side,swift?20:argos?33:29,y+i*side,LOT_HALL,room,1);
                if(i==2 && !swift)rect(23,y+side,26,y+side,LOT_GATE,room);
                if(argos && (i==4 || i==5))
                    for(int x=14;x<32;x+=5)rect(x,y+i*side,x+2,y+i*side,LOT_CRATE,room,1);
                if(!argos && i==3)
                    for(int x=14;x<(swift?20:29);x+=4)put(x,y+i*side,LOT_MACHINE,room,1);
            }
            rect(15,y,swift?26:33,y,LOT_LANE,BAY_DRIVE);
            rect(23,y,26,y,LOT_GATE,BAY_DRIVE);
            if(!swift)rect(32,y,33,y,LOT_LANE,BAY_DRIVE);
            // Upgrades open two real doorways to a new through room.
            // Retain a clear route between the berths and the casualty bed.
            const int module=side<0 ? QUARTERS : INFIRMARY;
            const int bay=side<0 ? BAY_BUNKS : BAY_MEDICAL;
            if(h.has(module)){
                for(int i=1;i<=6;++i){
                    if(i==1){
                        put(4,y+side,LOT_GATE,bay);
                        put(8,y+side,LOT_GATE,bay);
                    }else rect(2,y+side*i,8,y+side*i,LOT_HALL,bay);
                }
                for(int x=3;x<=7;x+=4){
                    put(x,y+side*3,LOT_BENCH,bay);
                    put(x,y+side*5,LOT_BENCH,bay);
                }
            }
            if(argos)rect(2,y-side,3,y-side,LOT_CRATE,room);
            put(8,y-side,swift ? LOT_BENCH : argos ? LOT_CRATE : LOT_MACHINE,room);
            put(14,y-side,LOT_BENCH,room);
        }
        rect(17,10,swift ? 26 : 33,17,LOT_HALL,BAY_DRIVE);
        if(!swift)rect(20,12,22,15,LOT_MACHINE,BAY_DRIVE);
        else rect(19,12,23,12,LOT_MACHINE,BAY_DRIVE);
        rect(0,13,3,15,LOT_LANE,BAY_LOCK);
        put(8,swift ? 12 : 13,LOT_BENCH,room);
        if(argos)rect(9,16,9,17,LOT_CRATE,room);
    }
    void pod(int x,int y,int radius,int zone,int level=0){
        for(int i=0;i<b.cells;++i){
            if(b.distance(i,cell(x,y))<=radius)
                put(i%b.columns,i/b.columns,LOT_HALL,zone,level);
        }
    }
    void choir(bool mantle){
        // Needle's long resonator leads to two separated tuning forks.
        // Mantle wraps two rows of eggs around a raised nursery.
        pod(6,14,5,BAY_RESONATOR);
        pod(12,14,mantle?5:4,BAY_RESONATOR);
        rect(7,12,11,16,LOT_LANE,BAY_RESONATOR);
        rect(0,13,5,15,LOT_DOCK,BAY_LOCK);
        rect(14,13,38,15,LOT_BRIDGE,BAY_RESONATOR);
        if(mantle){
            pod(24,14,7,BAY_NURSERY,1);
            for(int y=6;y<=22;y+=16){
                pod(14,y,4,BAY_NURSERY);
                pod(21,y,5,BAY_NURSERY);
                pod(29,y,4,BAY_NURSERY);
                for(int x=14;x<=29;x+=5)
                    for(int d=-1;d<=1;++d)put(x+d,y,LOT_MACHINE,BAY_NURSERY);
            }
            for(int y=12;y<=16;y+=4)for(int x=22;x<=26;++x)put(x,y,LOT_MACHINE,BAY_NURSERY,1);
        }else{
            for(int y=10;y<=18;y+=8){
                rect(17,y-1,31,y+1,LOT_LANE,BAY_FORK);
                pod(19,y,3,BAY_FORK);
                pod(29,y,4,BAY_FORK,1);
                constexpr int nodes[]={19,27,30}; for(int x:nodes)put(x,y,LOT_MACHINE,BAY_FORK,x>19);
            }
            rect(14,10,16,18,LOT_GATE,BAY_RESONATOR);
        }
        for(int y=11;y<=17;y+=6){
            put(8,y,LOT_MACHINE,BAY_RESONATOR);
            put(12,y,LOT_MACHINE,BAY_RESONATOR);
        }
        put(9,mantle?15:13,LOT_BENCH,BAY_RESONATOR);
    }
    bool build(const world::Clock& clock,unsigned key){
        b={};
        static_cast<Grid&>(b)=estateGrid;
        b.map=key;
        if(b.site()!=DECK)return false;
        for(auto& t:b.tiles){t.cover=HIGH_COVER;t.occupant=-1;}
        if(clock.hull.defending)ship(clock.hull);
        else choir(intercept::irt::hull(clock.pending())==IRT_MANTLE);
        // Trace a bulkhead along exposed edges, without filling in the
        // void between separate pods or above and below a gantry.
        for(int i=0;i<b.cells;++i)if(b.tiles[i].part==LOT_VOID)
            for(int d=0;d<6;++d){
                const int to=b.adjacent(i,d);
                if(b.validCell(to) && b.tiles[to].part>=LOT_BENCH && b.tiles[to].part!=LOT_BRIDGE){
                    b.tiles[i].part=LOT_WALL;
                    break;
                }
            }
        for(int i=0;i<crew;++i)
            b.entry[i]=cell(6-i%2,11+roster::Formation::centre(i/2));
        // Voice behind the line, Weaver to starboard, Sentinel forward.
        const int posts[]={cell(12,14),cell(11,12),cell(10,15),cell(12,16),cell(13,12),cell(13,15)};
        for(int i=crew;i<units;++i)b.entry[i]=posts[i-crew];
        b.patrol[0][3]=posts[2];
        for(int i=0;i<units;++i)b.positions[i]=b.entry[i];
        return b.rebuild();
    }
};
}

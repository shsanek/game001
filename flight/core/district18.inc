// The same plan drives every footprint, entrance, and architectural mesh.
#include "district18.h"
namespace district18 {
inline bool generate(Board& b,unsigned key,unsigned seed,int extent){
    b={};
    static_cast<Grid&>(b)=arena;
    b.map=key;
    b.extent=extent;
    b.infiltration=true;
    estate::Plan p{};
    p.design(key,seed);
    auto at=[&](int x,int y){return p.cell(x,y);};
    for(int y=0;y<arena.rows;++y)for(int x=0;x<arena.columns;++x){
        const int id=at(x,y);
        auto& t=b.tiles[id];
        const auto& hall=p.depot.lot.contains(x,y)?p.depot:p.office;
        const bool inside=hall.lot.contains(x,y);
        t.level=inside || p.ramp.contains(x,y);
        if(inside && hall.wall(x,y))t.cover=HIGH_COVER;
        // A patch of damaged piping / scree follows each utility spur.
        // Leave the street and both two-row bypasses unbroken and level.
        if(!t.level && x>=2 && x<=26 && y>=2 && y<=18){
            const int a=int(p.district%3);
            if((x==5+a && y<5) || (x>=20 && x<=21 && y==2+a) ||
               (x>=3 && x<=5 && y==14) || (x==18 && y>15))
                t.terrain=layout::mix(p.district+id)%4?ROUGH:DIFFICULT;
        }
    }
    for(int i=0;i<p.count;++i){
        const auto& f=p.items[i];
        for(int y=f.lot.t;y<=f.lot.b;++y)for(int x=f.lot.l;x<=f.lot.r;++x){
            auto& t=b.tiles[at(x,y)];
            t.cover=f.tall()?HIGH_COVER:LOW_COVER;
            t.terrain=PLAIN;
        }
    }
    constexpr int rows[]={10,9,11,8,12,7};
    for(int i=0;i<crew;++i)b.entry[i]=at(p.origin-i%2,rows[i/2]);
    // The first patrol comes into sight on the open street. The others
    // can follow through the hall and the unloading apron independently.
    const int west=p.depot.lot.l,east=p.split?p.office.lot.r:p.depot.lot.r;
    const int apron=p.ramp.r;
    const int patrols[][5]={
        {at(p.watch,10),at(p.origin+7,10),at(p.watch,9),at(20,9),at(19,11)},
        {at(east,5),at(west+1,5),at(west+2,6),at(east-1,6),at(east,5)},
        {at(apron,15),at(p.ramp.l,15),at(p.ramp.l+1,16),at(apron-1,16),at(apron,15)}
    };
    for(int i=0;i<3;++i){
        b.entry[crew+i]=patrols[i][0];
        for(int j=0;j<4;++j)b.patrol[i][j]=patrols[i][j+1];
    }
    // Reserve the two rows immediately inside the court. No sentry is a
    // waypoint or occupies a threshold, even with a full complement.
    const int posts[]={at(22,10),at(23,8),at(21,11),at(23,6),at(23,15),
                       at(21,5),at(25,11),at(24,7),at(24,14)};
    const int splitPosts[]={at(22,10),at(23,7),at(21,11),at(23,6),at(23,15),
                            at(24,5),at(25,11),at(25,7),at(24,14)};
    for(int i=3;i<crew;++i)b.entry[crew+i]=(p.split?splitPosts:posts)[i-3];
    for(int i=0;i<slots;++i)b.positions[i]=i<extent?b.entry[i]:-1;
    return b.rebuild();
}
} // namespace district18

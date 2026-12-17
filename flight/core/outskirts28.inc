#include "outskirts28.h"
namespace outskirts28 {
using namespace parcels28;

inline void pad(Plan& p){
    for(int y=11;y<=16;++y)
        for(int x=0;x<=3;++x)p.put(x,y,LOT_DOCK);
}
// Detached rooms have a footpath to each yard, a through passage and a
// separate service bay. Even front and back rows have aligned doorways.
inline void house(Plan& p,int x,int y,int s,int zone){
    const bool home=zone==House;
    const int w=home?6:8,depth=home?4+2*p.next(2):6;
    auto put=[&](int i,int j,DistrictPart part,int z=0){
        p.put(x+i,y+s*j,part,z?z:zone);
    };
    for(int i=0;i<=w;++i)for(int j=0;j<=depth;++j)
        put(i,j,i==0||i==w||j==0||j==depth?LOT_WALL:LOT_HALL);
    const int door=home?2+p.next(3):4+p.next(2);
    put(door,0,LOT_GATE);
    put(0,2,LOT_GATE);
    put(w,depth-2,LOT_GATE);
    put(w-2,depth,LOT_GATE);
    if(home){
        // A screened sleeping nook opposite a cooking station.
        put(1,depth-1,LOT_BENCH,Cot);
        put(2,depth-1,LOT_MACHINE,Cabinet);
        if(depth==6)put(2,depth-2,LOT_WALL);
        put(w-1,1,LOT_BENCH,Hearth);
        if(depth==6)put(w-2,3,LOT_BENCH,Hearth);
        for(int j=1;j<absInt(y-14)-2;++j)put(door,-j,LOT_LANE,Drive);
        put(door==2?5:1,-1,LOT_MACHINE,Orchard);
        return;
    }
    const bool pump=zone==PumpHouse;
    // A shut personnel door west of the main gate. Both sides of the
    // panel face open ground and offer a direct route around the partition.
    p.b.fixtureCell[0]=cell(x+2,y);
    p.b.panel[0]=cell(x+1,y);
    p.b.axis[0]=3;
    for(int j=1;j<=4;++j)put(3,j,j==3?LOT_GATE:LOT_WALL);
    put(1,4,LOT_MACHINE,pump?Tank:Pack);
    put(2,4,LOT_MACHINE,pump?Tank:Pack);
    put(7,1,LOT_MACHINE,pump?Tank:Cabinet);
    put(6,1,LOT_BENCH,pump?Tank:Bar);
    const int control=5+p.next(2);
    put(control,5,LOT_MACHINE,pump?Sluice:Winch);
    p.goal=cell(x+control,y+s*4);
}
inline void farm(Plan& p){
    const int bank=p.next(2)?1:-1;
    const int pump=22+p.next(4),field=13+p.next(4);
    for(int y=0;y<H;++y)for(int x=0;x<W;++x){
        const int d=absInt(y-14);
        const bool fork=(x==8 || x==9 || x==20 || x==21) && d<4;
        const bool road=fork || (x>=10&&x<=19 ? d==3 : d<=1);
        p.put(x,y,road?LOT_LANE:LOT_COURT,road?Drive:Meadow);
        if(x==35)p.put(x,y,road||d==9?LOT_LANE:LOT_BENCH,road||d==9?Grate:Waterway);
    }
    for(int s=-1;s<=1;s+=2){
        house(p,1,14+s*(4+2*p.next(2)),s,House);
        house(p,11+p.next(2),14+s*(4+2*p.next(2)),s,House);
        for(int x=3+p.next(3);x<=32;x+=6+p.next(3)){
            p.put(x,14+s*13,LOT_MACHINE,Orchard);
            p.put(x+1,14+s*13,LOT_BENCH,Crop);
        }
        p.put(6,14+s*2,LOT_BENCH,Crop);
        p.put(7,14+s*2,LOT_MACHINE,Orchard);
        p.put(37,14+s*5,LOT_MACHINE,Orchard);
        p.put(37,14+s*7,LOT_MACHINE,Orchard);
        p.put(26,14+s*2,LOT_MACHINE,Pack);
        p.put(27,14+s*2,LOT_CRATE,Pack);
        p.b.fixtureCell[s<0?2:3]=cell(27,14+s*2);
        // Drip lines and a head unit sit directly beside the service pad.
        p.put(field+3,14+s,LOT_MACHINE,Irrigator);
        for(int j=-1;j<=2;++j)p.put(field+j,14+s*2,LOT_BENCH,Crop);
    }
    // Service yard between the canal and the first crop row. Solar
    // canopies feed the two wash basins across a working space.
    for(int x=28;x<=33;++x){
        p.put(x,14-bank*2,LOT_COURT,FarmPad);
        p.put(x,14-bank*3,LOT_COURT,FarmPad);
    }
    for(int dx=0;dx<2;++dx){
        p.put(28+dx,14-bank*2,LOT_MACHINE,Solar);
        p.put(32+dx,14-bank*2,LOT_BENCH,Basin);
    }
    const int front=14+bank*(4+2*p.next(2));
    house(p,pump,front,bank,PumpHouse);
    // Keep a footpath between the orchard and every rear exit, including
    // the two rows where staggered plots meet the edge of the survey.
    for(int s=-1;s<=1;s+=2)for(int x=1;x<W-1;++x){
        const int row=14+s*12;
        if(p.b.tiles[cell(x,row)].part!=LOT_GATE)continue;
        for(int j=x-1;j<=x;++j)p.put(j,row+s,LOT_LANE,Drive);
    }
    for(int x=pump+9;x<35;++x)p.put(x,front+bank*3,LOT_BENCH,Waterway);
    p.put(pump+8,front+bank*3,LOT_MACHINE,Tank);
    for(int s=-1;s<=1;++s){
        for(int i=-2;i<=2;++i)p.put(field+i,14+s,LOT_COURT,FarmPad);
        if(s){
            p.put(field-1,14+s,LOT_MACHINE,Fan);
            p.put(field,14+s,LOT_MACHINE,Fan);
        }else for(int i=-1;i<=1;++i)p.put(field+i,14,LOT_MACHINE,Sprayer);
    }
    // Leave a headland and a gap in each row for crossing the beds.
    for(int d=4;d<=10;d+=2){
        const int row=14-bank*d,space=24+p.next(6);
        for(int i=22;i<=33;++i)if(i!=space&&i!=space+1)
            p.put(i,row,i==22?LOT_MACHINE:LOT_BENCH,i==22?Irrigator:Crop);
    }
}
// Piers are four columns and four rows apart. Beams and incomplete slabs
// are fitted only between actual bearings. Different bays get different
// ground-floor infill, stacks and landing areas.
inline void frame(Plan& p,int x,int y,int tier){
    for(int j=0;j<=8;++j)for(int i=0;i<=8;++i){
        if(i%4==0&&j%4==0)p.put(x+i,y+j,LOT_MACHINE,tier);
        else p.put(x+i,y+j,LOT_HALL,Pour);
    }
    for(int i=0;i<2;++i){
        const int dy=4*i,dx=4*p.next(2),door=1+p.next(3);
        for(int j=1;j<=3;++j)
            p.put(x+dx+j,y+dy,j==door?LOT_GATE:LOT_WALL,Screen);
        for(int j=1;j<=3;++j)p.put(x+4-dx+j,y+dy+2,LOT_BENCH,Bar);
        if(!i)p.put(x+dx+2,y+dy+2,LOT_MACHINE,Rack);
    }
    for(int i=1;i<=3;++i)p.put(x,y+4+i,LOT_WALL,Brace);
}
inline void site(Plan& p){
    const int side=p.next(2)?1:-1,x=17+p.next(4);
    for(int y=0;y<H;++y)for(int i=0;i<W;++i){
        const bool haul=absInt(y-14)<=2 || i==x-2 || i==x+10;
        p.put(i,y,haul?LOT_LANE:LOT_COURT,haul?Haul:Gravel);
    }
    for(int s=-1;s<=1;s+=2){
        frame(p,2+p.next(3),14+s*8-4,p.next(2)?TallPier:ShortPier);
        // Screens at the building line shelter a staging area. A through
        // alley behind the screens reaches both ends of each frame.
        for(int i=0;i<3;++i){
            int left=3+12*i+p.next(3),y=14+s*13;
            for(int j=0;j<7;++j)p.put(left+j,y,LOT_WALL,Hoarding);
        }
        for(int j=0;j<3;++j){
            p.put(x-1+j,14+s*9,LOT_CRATE,Pack);
            p.put(x-1+j,14+s*7,LOT_BENCH,Bar);
        }
        p.b.fixtureCell[s<0?2:3]=cell(x+1,14+s*9);
        for(int j=0;j<4;++j)p.put(29+j,14+s*2,LOT_BENCH,Bar);
        p.put(34,14+s*2,LOT_CRATE,Pack);
        p.put(35,14+s*2,LOT_CRATE,Pack);
    }
    frame(p,27+p.next(2),14-8*side-4,TallPier);
    // A gate at the outer edge of a frame has its own opening in the
    // fence. A closed fence segment must never turn it into a blind bay.
    for(int i=1;i<W-1;++i)if(p.b.tiles[cell(i,2)].part==LOT_GATE){
        p.put(i,1,LOT_LANE,Haul);
        p.put(i-1,1,LOT_LANE,Haul);
    }
    house(p,x+2,14+4*side,side,Office);
    // The crane delivers panels between the two uprights on the receiving
    // floor. No hook or suspended load passes over an open hex.
    for(int i=-3;i<=5;++i){
        const int z=i<0?Feed:i==0?Crane:i==1||i==5?ShortPier:Receiver;
        p.put(x+i,14,LOT_MACHINE,z);
    }
    for(int i=1;i<=5;++i)for(int j=1;j<=4;++j){
        const bool end=i==1||i==5;
        p.put(x+i,14-side*j,end&&j==4?LOT_MACHINE:LOT_HALL,end&&j==4?ShortPier:Pour);
    }
    // A usable assembly walk crosses the near stacks. A ground passage
    // remains open between them when the upper walk is hidden.
    const int stair=5+p.next(2);
    auto& b=p.b;
    b.stairs[0]=cell(stair,14);
    b.stairs[1]=b.stairs[0]+7;
    for(int i=0;i<6;++i){
        const int base=b.stairs[0]+1+i;
        b.footprint[i]=base;
        b.tiles[b.cells++]={galleryLevel,PLAIN,OPEN,-1,false,false,LOT_BRIDGE,Pour};
        if(i==1||i==4){
            p.put(base%W,14,LOT_MACHINE,Rack);
            p.put(base%W,13,LOT_BENCH,Bar);
            p.put(base%W,15,LOT_BENCH,Bar);
        }
    }
}
// The Irt build on hexagonal rings. Each opening lies on a side of the
// ring; the three internal fins turn independently of the outer mouths.
inline void roost(Plan& p,int x,int y,int radius,bool choir){
    const int centre=cell(x,y),turn=p.next(6),shift=1+p.next(2);
    const int pattern=choir?0:radius==3?1:1+p.next(3);
    auto step=[&](int a,int d,int n=1){
        while(n--)a=p.b.adjacent(a,d%6);
        return a;
    };
    const int floor=choir?Choir:Chamber;
    for(int i=0;i<N;++i){
        const int d=p.b.distance(i,centre);
        if(d>radius+1)continue;
        if(d==radius+1){
            if(p.b.tiles[i].zone==Tide)p.put(i%W,i/W,LOT_LANE,Strand);
        }else p.put(i%W,i/W,d==radius?LOT_WALL:LOT_HALL,d==radius?Shell:floor);
    }
    for(int j=0;j<6;++j){
        const int d=(j+turn)%6,corner=step(centre,d,radius);
        auto place=[&](int i,DistrictPart part,int zone){p.put(i%W,i/W,part,zone);};
        // The tall landing sockets sit on alternate vertices. A hollow
        // socket is recognisable even on maps with the entrance reversed.
        if(j%2==0)place(corner,LOT_MACHINE,Nest);
        const int mouth=step(corner,d+2,1+p.next(radius-1));
        if(j%2==0 || j==3 || choir)place(mouth,LOT_GATE,floor);
        // Harbours open on a single broad side. Nurseries grow a wall
        // inside the ring, side chambers have a sheltered outer porch.
        if(pattern==1&&j==0){
            for(int n=1;n<radius;++n)place(step(corner,d+2,n),LOT_GATE,floor);
        }
        if(pattern==2&&j%2)continue;
        if(pattern==3&&j%2==0&&j!=4)continue;
        if(radius==3)continue;
        if(j%2==0){
            int base=step(centre,d+shift,radius-2);
            place(base,LOT_MACHINE,Reed);
            if(radius>4||pattern==2)place(step(base,d+shift+2),LOT_WALL,Veil);
        }else place(step(centre,d+shift,radius-2),LOT_BENCH,Pearl);
    }
    if(choir){
        p.goal=centre;
        int head=step(centre,turn);
        p.put(head%W,head/W,LOT_MACHINE,Fork);
    }else p.put(x,y,LOT_MACHINE,Nest);
}
inline void harbour(Plan& p){
    const int side=p.next(2)?1:-1;
    const int centre=21+p.next(2),front=9+p.next(2),target=p.next(3);
    for(int i=0;i<N;++i)p.put(i%W,i/W,LOT_COURT,Tide);
    roost(p,front,14,4,false);
    roost(p,centre,14,5,target==0);
    roost(p,33,14,4,false);
    for(int s=-1;s<=1;s+=2){
        roost(p,4+p.next(2),14+10*s,3,false);
        roost(p,13+p.next(3),14+9*s,4,target==1&&s==side);
        roost(p,28+p.next(4),14+9*s,4,target==2&&s==side);
    }
    // Facing rings sometimes touch. Seal an aperture facing a solid rib
    // of the other roost. A real gate must open onto the outer strand.
    for(int i=0;i<N;++i){
        if(p.b.tiles[i].part!=LOT_GATE)continue;
        bool outside=false;
        for(int d=0;d<6;++d){
            int a=p.b.adjacent(i,d);
            if(a>=0&&p.b.tiles[a].part==LOT_LANE)outside=true;
        }
        if(!outside)p.put(i%W,i/W,LOT_WALL,Shell);
    }
}
inline bool build(Plan& p){
    if(p.kind==4)farm(p);
    else if(p.kind==5)site(p);
    else harbour(p);
    pad(p);
    return true;
}
}

#include "ruins28.h"
namespace ruins28 {
using namespace afterwar28;
// The outer two files of the insertion site double as an escape lane.
inline void ground(Plan& p,int court){
    for(int y=0;y<H;++y)for(int x=0;x<W;++x)
        p.put(x,y,x<=1 && y>=p.y-3 && y<=p.y+2 ? LOT_DOCK : LOT_COURT,court);
}
inline void room(Plan& p,int l,int t,int r,int b,int z){
    for(int y=t;y<=b;++y)for(int x=l;x<=r;++x)
        p.put(x,y,x==l||x==r||y==t||y==b ? LOT_WALL : LOT_HALL,z);
}
inline void door(Plan& p,int slot,int x,int y,int side){
    p.b.fixtureCell[slot]=cell(x,y);
    p.b.panel[slot]=cell(x+side,y);
    p.b.axis[slot]=side>0?0:3;
}
inline void supplies(Plan& p,int slot,int x,int y){
    p.put(x,y,LOT_CRATE,Freight);
    p.put(x+1,y,LOT_CRATE,Freight);
    p.b.fixtureCell[slot+2]=cell(x,y);
}
// A blast consumes the approach, including any rooms in its path. The
// dust belt is still navigable. A sunken impact floor can be
// shot across. The collapsed outer plates give partial or full cover.
inline void impact(Plan& p,int x,int y,int radius){
    const int id=cell(x,y);
    for(int i=0;i<N;++i){
        const int d=p.b.distance(id,i)-radius;
        auto& t=p.b.tiles[i];
        if(d>2 || t.zone==Freight || t.part==LOT_ROCK)continue;
        if(d<=0)p.put(i%W,i/W,LOT_ROCK,i!=id?Crater:radius==1?SmallImpact:LargeImpact,-4);
        else if(d==1){
            if(t.part==LOT_WALL)p.put(i%W,i/W,LOT_BENCH,Fracture);
            else p.put(i%W,i/W,LOT_COURT,Ejecta,0,DIFFICULT);
        }else if(t.part==LOT_WALL){
            if(p.next(2))p.put(i%W,i/W,LOT_COURT,Ejecta,0,ROUGH);
        }else if(t.cover==OPEN && t.zone!=Span)p.put(i%W,i/W,LOT_COURT,Ejecta,0,ROUGH);
    }
}
inline void front(Plan& p){
    ground(p,Ash);
    const int side=p.next(2)?1:-1;
    auto row=[&](int dy){return 14+side*dy;};
    const int gap=14+p.next(5),east=23+p.next(4);
    for(int x=0;x<W;++x)for(int d=-2;d<=2;++d)
        if(x>1)p.put(x,row(d),LOT_LANE,Avenue);
    // Elevated casualty route. Both surviving ends have stepped access.
    for(int x=gap-7;x<=gap+7;++x){
        // The twisted end of each run has sunk into the ash. A squad
        // can step down and circle either lip of the shell hole.
        int h=absInt(x-gap)==7||absInt(x-gap)==4?1:2;
        for(int d=-1;d<=1;++d)p.put(x,row(d),LOT_BRIDGE,Span,h);
    }
    for(int s=-1;s<=1;s+=2){
        // Billets, dispersal bays, and a field kitchen. A partner wall
        // survives across each gap, with a second breach in a return.
        for(int j=0;j<3;++j){
            if(s==side && j==2)continue;
            int l=j==0?1:j==1?12:east;
            int r=j==0?9+p.next(2):j==1?east-3:37;
            int f=14+s*(4+p.next(2)),b=14+s*(11+p.next(2));
            room(p,l,s>0?f:b,r,s>0?b:f,Shell);
            const int torn=l+2+p.next(r-l-4);
            p.put(torn,f,LOT_COURT,Ejecta,0,ROUGH);
            p.put(torn+1,f,LOT_COURT,Ejecta);
            p.put(torn-1,f,LOT_BENCH,Fracture);
            p.put(r,f+2*s,LOT_HALL,Shell);
            p.put(r,f+3*s,LOT_BENCH,Fracture);
            p.put(l,b-s*2,LOT_HALL,Shell);
            p.put(r-2,b,LOT_GATE,Shell);
            p.put(l+1,b-s,LOT_MACHINE,Scar);
            p.put(l+2,b-s,LOT_BENCH,Fracture);
            if(!j){
                supplies(p,s>0?0:1,l+3,b-2*s);
                for(int n=0;n<3;++n)p.put(r-2-n,f+3*s,n==2?LOT_BENCH:LOT_WALL,n==2?Fracture:Shell);
            }
            if(j==2){
                supplies(p,2,r-4,b-2*s);
                for(int n=0;n<4;++n)p.put(l+3,f+s*(1+n),n==1?LOT_GATE:LOT_WALL,Shell);
            }
        }
        p.put(6,14+s*2,LOT_BENCH,Fracture);
        p.put(7,14+s*2,LOT_MACHINE,Scar);
    }
    impact(p,gap,14,2);
    impact(p,11+p.next(3),row(8),1+p.next(2));
    impact(p,east-2,row(-6),1+p.next(2));
    impact(p,32+p.next(3),row(-2),1);
    // The Irt fragment lodged at the tip of a scorched truss.
    for(int s=-1;s<=1;s+=2){
        p.put(gap+2*s,row(-3*s),LOT_MACHINE,Scar);
        p.put(gap+s,row(-3*s),LOT_BENCH,Fracture);
    }
    // Triage is still under cover. The back door and a blast opening
    // flank the stretcher bay. The downed medevac pod fronts the apron.
    room(p,east,side>0?18:2,36,side>0?26:10,Ward);
    int h=east+4+p.next(2);
    p.put(h,row(4),LOT_GATE,Ward);
    p.put(h+1,row(4),LOT_GATE,Ward);
    p.put(east,row(6),LOT_HALL,Ward);
    p.put(east,row(7),LOT_BENCH,Fracture);
    p.put(34,row(12),LOT_GATE,Ward);
    p.put(36,row(9),LOT_GATE,Ward);
    door(p,0,east+2,row(12),-1);
    for(int i=0;i<3;++i){
        p.put(h-3+i,row(8),LOT_BENCH,Scanner);
        p.put(34,row(6+i),i==1?LOT_GATE:LOT_WALL,Ward);
    }
    p.goal=cell(h,row(10));
    p.put(h,row(11),LOT_MACHINE,Triage);
    for(int x=h-3;x<=h+1;++x)p.put(x,row(2),LOT_MACHINE,Wreck);
    p.put(h-1,row(1),LOT_MACHINE,Scar);
    p.put(h+2,row(2),LOT_BENCH,Fracture);
}
// A disused axial dock leads towards the substation. Two closed vehicle
// locks break the transverse access roads. Each empty residential block
// provides a path from the outer galleries to the dock.
inline void empty(Plan& p){
    p.y=p.next(2)?7:21;
    ground(p,Square);
    int a=11+p.next(3),b=25+p.next(3);
    int line=14+p.next(3)-1;
    for(int y=0;y<H;++y)for(int x=2;x<W;++x){
        if(absInt(y-line)<=2||absInt(x-a)<=1||absInt(x-b)<=1)p.put(x,y,LOT_LANE,Guide);
    }
    for(int s=-1;s<=1;s+=2){
        int f=line+4*s,z=s<0?1:27;
        for(int j=0;j<2;++j){
            const int l=j?a+2:5,r=j?b-2:a-2;
            room(p,l,s<0?z:f,r,s<0?f:z,Flats);
            const int entrance=l+2+p.next(r-l-3);
            p.put(entrance,f,LOT_GATE,Flats);
            p.put(r-2,z,LOT_GATE,Flats);
            p.put(l,z-s*2,LOT_GATE,Flats);
            p.put(r,f+s*2,LOT_GATE,Flats);
            p.put(l+1,f+s*2,LOT_MACHINE,Lift);
            if(j){
                int split=l+3+p.next(2);
                for(int y=f+s;y!=z;y+=s)
                    p.put(split,y,y==f+3*s||y==z-2*s?LOT_GATE:LOT_WALL,Flats);
                p.put(r-1,z-s,LOT_MACHINE,Lift);
                p.put(r-1,z-2*s,LOT_BENCH,Bin);
                p.put(r-1,z-3*s,LOT_BENCH,Bin);
            }
        }
        const int cross=s>0?a:b;
        const int stop=f+s*(2+p.next(3));
        for(int x=cross-1;x<=cross+1;++x)p.put(x,stop,LOT_WALL,Shutter);
        door(p,s>0?0:1,cross,stop,s);
        supplies(p,s>0?0:1,cross-1,stop+2*s);
    }
    // Clipped emergency moorings remain along the old evacuation apron.
    for(int y=2;y<=26;y+=6){
        if(absInt(p.y-y)<5 || absInt(y-line)<3)continue;
        p.put(2,y,LOT_MACHINE,Anchor);
        p.put(3,y,LOT_BENCH,Bin);
    }
    // The empty landing ring and three cold bolts on either side leave
    // an open channel, but the gangways are locked against boarding.
    int ring=(a+b)/2+p.next(3)-1;
    for(int y=-2;y<=2;++y)for(int x=-3;x<=3;++x)
        p.put(ring+x,line+y,LOT_COURT,Dock);
    p.put(ring,line,LOT_COURT,Cradle);
    for(int s=-1;s<=1;s+=2){
        for(int i=-1;i<=1;++i)p.put(ring+3*i,line+s*2,LOT_MACHINE,Clamp);
        p.put(7,line+s,LOT_BENCH,Bin);
        p.put(8,line+s,LOT_BENCH,Bin);
    }
    int l=b+2,v=line+p.next(7)-3;
    room(p,l,2,37,26,Relay);
    for(int s=-1;s<=1;s+=2){
        int row=s<0?9:19;
        for(int x=l+1;x<37;++x)p.put(x,row,x==l+2||x==35?LOT_GATE:LOT_WALL,Relay);
        p.put(37,row+s*3,LOT_GATE,Relay);
        p.put(l,row+s*4,LOT_GATE,Relay);
        for(int i=0;i<3;++i)p.put(l+3+i,row+3*s,LOT_MACHINE,Coil);
        p.put(35,row+s,LOT_MACHINE,Lift);
    }
    supplies(p,2,31,4);
    p.put(l,line,LOT_GATE,Relay);
    p.put(l,line+1,LOT_GATE,Relay);
    p.put(37,14,LOT_GATE,Relay);
    for(int i=0;i<3;++i)p.put(l+2,12+i,LOT_MACHINE,Coil);
    p.goal=cell(35,v);
    p.put(36,v,LOT_MACHINE,Switch);
}
// Narrow paths turn at each pair of improvised rooms. The path alternates
// sides of a stall row. Small gates connect courts on opposite sides.
inline void warrens(Plan& p){
    p.y=12+p.next(5);
    ground(p,Dust);
    const int well=2+p.next(2);
    const int upper=p.next(2);
    int left=5;
    for(int j=0;j<4;++j){
        const int right=j==3?37:left+5+p.next(2);
        int middle=14+((j+upper)%2?2:-2);
        const int lane=middle+p.next(3)-1;
        for(int x=left-1;x<=right+1;++x)p.put(x,lane,LOT_LANE,Market);
        for(int s=-1;s<=1;s+=2){
            int f=lane+2*s,z=s<0?1:27;
            bool pumps=well==j&&s==(upper?1:-1);
            const bool longSide=absInt(f-z)>=9;
            const bool supplySide=j<3 && s==(j%2?1:-1);
            int n=longSide?2:1,far=z;
            for(int k=0;k<n;++k){
                int near=k==0&&n==2?z-4*s:f;
                const int t=s<0?far:near,b=s>0?far:near;
                int l=left,r=right;
                int zone=k==n-1&&pumps?Pump:p.next(3)+Hut;
                room(p,l,t,r,b,zone);
                const bool supply=!k && supplySide;
                const int door=supply?l+2:l+2+p.next(r-l-3);
                p.put(door,near,LOT_GATE,zone);
                p.put(l,far-2*s,LOT_GATE,zone);
                p.put(r,near+2*s,LOT_GATE,zone);
                if(r-l>=8 && zone!=Pump){
                    int join=l+3;
                    for(int i=1;i<=absInt(near-far)-2;++i)
                        p.put(join,far-i*s,i==2?LOT_GATE:LOT_WALL,zone);
                }
                if(zone==Pump){
                    // An open front and an elbow of basins form the
                    // communal tap court outside the old boiler room.
                    for(int x=l+2;x<=r-1;++x)p.put(x,near,LOT_COURT,Basin);
                    int x=(l+r)/2;
                    p.put(x,far-s,LOT_MACHINE,Tank);
                    p.put(x+1,far-s,LOT_MACHINE,Tap);
                    p.put(x+2,far-s,LOT_BENCH,Cask);
                    p.goal=cell(x,far-2*s);
                    p.put(x,far-2*s,LOT_COURT,Basin);
                    p.put(l+1,near+s,LOT_BENCH,Basin);
                    if(absInt(near-far)>5){
                        p.put(l+1,near+2*s,LOT_BENCH,Basin);
                        p.put(r-1,near+3*s,LOT_MACHINE,Cask);
                    }
                }else{
                    p.put(l+1,far-s,LOT_BENCH,zone==Kitchen?Garden:Bed);
                    p.put(r-1,far-s,LOT_MACHINE,zone==Hut?Cask:Boiler);
                    if(!k&&n==2)p.put(l+2,far,LOT_GATE,zone);
                    // An open cookhouse with a recessed porch. Fold a
                    // sleeping bay out into the lane across from it.
                    if(zone==Kitchen&&!supply&&absInt(near-far)>4){
                        p.put(l,near,LOT_COURT,Dust);
                        p.put(l+1,near,LOT_COURT,Dust);
                        p.put(l,near+s,LOT_BENCH,Garden);
                        p.put(l+1,near+s,LOT_WALL,zone);
                    }
                    if(zone==Workshop&&k==n-1){
                        int end=s<0?r:l;
                        p.put(end,near-s,LOT_WALL,zone);
                        p.put(end+s,near-s,LOT_MACHINE,Boiler);
                        p.put(end+s,near,LOT_HALL,zone);
                    }
                    if(supply)supplies(p,j,r-2,near+s);
                    else if(absInt(near-far)>4)p.put(l+2,near+2*s,LOT_BENCH,zone==Hut?Bed:Garden);
                }
                far=near-2*s;
            }
            const int end=s<0?left:right;
            if(pumps && n==1 && supplySide)supplies(p,j,left,lane+s);
            if(!pumps){
                p.put(end,lane+s,LOT_MACHINE,Stall);
                p.put(end-s,lane+s,LOT_BENCH,Garden);
            }
        }
        if(j<3){
            for(int y=lane-6;y<=lane+6;++y)p.put(right+1,y,LOT_LANE,Market);
        }
        left=right+2;
    }
}
inline bool build(Plan& p){
    switch(p.kind){
        case 1:front(p);break;
        case 2:empty(p);break;
        case 3:warrens(p);break;
        default:return false;
    }
    return true;
}
}

// Shared by field and tactical. Build the district from the encounter seed
// alone. Parcels use inclusive odd-row coordinates prior to reflection.
// The drawing pass never needs a hidden enemy's coordinates or entry cells.
namespace estate {
struct Lot {
    int l,r,t,b;
    constexpr bool contains(int x,int y) const {return x>=l && x<=r && y>=t && y<=b;}
};
struct Hall {
    Lot lot;
    // Two-cell freight doors face west, east and the street. An optional
    // pair of rear shutters opens onto the alley.
    int west,east,street,rear;
    bool wall(int x,int y) const {
        if(x==lot.l)return y<west || y>west+1;
        if(x==lot.r)return y<east || y>east+1;
        const int gate=lot.t==2 ? (y==lot.t ? rear : street) : (y==lot.t ? street : rear);
        return (y==lot.t || y==lot.b) && (x<gate || x>gate+1);
    }
};
enum Part { Hopper, Warehouse, Tank, Workshop, Gantry, Hauler, Freight, Railcar, Bench, Barrier, Pallet };
struct Fixture {
    Lot lot;
    Part part;
    bool tall() const {return part<=Railcar;}
};
constexpr unsigned scramble(unsigned n){
    n=(n^(n>>16))*0x7feb352du;
    n=(n^(n>>15))*0x846ca68bu;
    return n^(n>>16);
}
struct Plan {
    int side,origin,watch;
    unsigned district;
    bool split;
    Hall depot,office;
    Lot ramp;
    Fixture items[20];
    int count;
    constexpr int row(int y) const {return 10+(y-10)*side;}
    constexpr int cell(int x,int y) const {return row(y)*29+x;}
    void place(int x,int y,int w,int h,Part what){
        items[count++]={{x,x+w-1,y,y+h-1},what};
    }
    void design(unsigned key,unsigned seed){
        count=0;
        const int kind=int(key&3);
        const bool mine=kind==ASTEROID, town=kind==SURFACE;
        district=scramble(seed^scramble(key+0xa1376u));
        auto pick=[&](unsigned i,int n){return int(scramble(district+157*i)%unsigned(n));};
        // Both wings reflect about the street centreline. Reflection keeps
        // row parity (and thus the east/west connections) intact.
        side=pick(0,2)?1:-1;
        origin=5+pick(1,2);
        watch=origin+9+pick(2,2);
        split=district%3==2;
        if(split){
            // Two opposing sorting halls open into a transverse street.
            // Their shared crossing continues between the stacker and
            // the waiting freight to the far edge of the rear platform.
            const int a=8+pick(3,2),b=21+pick(4,2);
            depot={{a,12,2,8},4+pick(6,2),4+pick(7,2),a+1,-2};
            office={{16,b,2,8},4+pick(10,2),4+pick(11,2),b-3,17};
            ramp={8,21+pick(12,2),12,18};
            place(2+pick(13,2),3,3,2,town?Warehouse:mine?Hopper:Workshop);
            place(24,3,3,2,town?Tank:mine?Hopper:Tank);
            place(a+1,3,2,1,Bench);
            place(17,7,2,1,Pallet);
            place(19,3,2,1,Bench);
            place(7,origin==6?7:8,1,1,Barrier);
            place(23,8,2,1,Pallet);
            const bool quay=pick(15,2);
            place(9,quay?12:17,3,2,Gantry);
            place(9,quay?17:12,3,1,mine?Railcar:Hauler);
            place(16,quay?13:17,3,1,mine?Railcar:Freight);
            place(19,quay?12:18,2,1,Barrier);
            place(18+pick(16,2),quay?18:12,3,1,mine?Railcar:Hauler);
            place(2+pick(18,2),16,3,2,town?Workshop:mine?Tank:Hopper);
            place(24,16,3,2,town?Warehouse:mine?Hopper:Workshop);
            place(7,12,1,1,Pallet);
            place(24,10,3,1,Hauler);
            place(2,6,2,1,Barrier);
            place(25,6,2,1,Barrier);
            return;
        }
        const int left=9+pick(3,2),right=17+pick(4,3);
        const int front=pick(5,2)?left+2:right-3;
        const int back=front==left+2 ? right-3 : left+2;
        depot={{left,right,2,8},4+pick(6,2),4+pick(7,2),front,pick(8,3)?back:-2};
        const int door=21+pick(9,3);
        office={{20,25,12,18},14+pick(10,2),14+pick(11,2),door,mine?22:-2};
        ramp={8+pick(12,2),17,12,18};

        // An inlet on either side of the main hall, worktables set back
        // from the doorways. The middle three rows stay clear of storage.
        place(2+pick(13,2),3,3,2,town?Warehouse:mine?Hopper:Tank);
        place(22+pick(14,2),3,3,2,town?Tank:mine?Hopper:Workshop);
        place(front==left+2?right-3:left+2,7,2,1,Bench);
        place(front,3,2,1,mine?Railcar:Pallet);
        place(21,door<=22?17:13,2,1,Bench);
        place(24,17,1,1,Pallet);
        // Paired lines of stopped freight leave a broad cross-platform
        // route and a dogleg between the crane and the service court.
        const bool quay=pick(15,2);
        place(ramp.l+pick(16,2),quay?12:17,3,2,Gantry);
        place(14,quay?13:17,3,1,mine?Railcar:Freight);
        place(ramp.l+1,quay?17:12,2,1,Pallet);
        place(14+pick(17,2),quay?18:12,3,1,mine?Railcar:Hauler);
        place(2+pick(18,2),16,3,2,town?Workshop:mine?Tank:Hopper);
        // Traffic islands stagger the approaches without closing a lane.
        place(left-2,left==9&&origin==6?7:8,2,1,Barrier);
        place(right+1,8,2,1,Pallet);
        place(7,12,1,1,Pallet);
        place(24,9,3,1,Hauler);
        place(2,6,2,1,Barrier);
        place(25,6,2,1,Barrier);
        if(!town)place(12+pick(19,2),quay?18:12,1,1,Barrier);
    }
};
} // namespace estate

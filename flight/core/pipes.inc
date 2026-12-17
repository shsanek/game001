// Included in namespace field. Use the same frozen floor and reserved
// berths on generation and restore, never the positions of living units.
namespace pipes {
inline void fit(Board& b) {
    if (b.wild || (b.site()!=DECK && b.site()!=SURFACE)) return;
    constexpr int n=estateGrid.cells;
    int queue[n],depth[n],best=-100000;
    const auto floor=[&](int id) {
        return id>=0 && b.tiles[id].cover==OPEN && !b.perimeter(id);
    };
    const auto jamb=[&](int id) {
        for (int d=0;d<6;++d) {
            const int v=b.adjacent(id,d);
            if (v>=0 && b.tiles[v].cover==HIGH_COVER) return true;
        }
        return false;
    };
    // Place a floor collar on the clear side of the landing bay, never
    // under a berth. Measure walking distance around actual partitions.
    for (int inlet=0;inlet<n;++inlet) {
        if (b.tiles[inlet].part!=LOT_DOCK || !b.vacant(inlet) ||
            b.distance(inlet,b.entry[0])>4 || inlet%b.columns<=b.entry[0]%b.columns) continue;
        for (int& v:depth) v=-1;
        int head=0,tail=0;
        queue[tail++]=inlet;
        depth[inlet]=0;
        while (head<tail) {
            const int p=queue[head++];
            for (int d=0;d<6;++d) {
                const int v=b.adjacent(p,d);
                if (v<0 || depth[v]>=0 || b.tiles[v].cover!=OPEN || !b.inContact(p,v)) continue;
                depth[v]=depth[p]+1;
                queue[tail++]=v;
            }
        }
        const int access=(jamb(inlet)?10:0)-5*b.distance(inlet,b.entry[0]);
        for (int out=0;out<n;++out) {
            const int part=b.tiles[out].part;
            if (depth[out]<7 || !floor(out) || !b.vacant(out) || part==LOT_DOCK || part==LOT_GATE ||
                out%b.columns<=inlet%b.columns || !jamb(out)) continue;
            // Keep the terminal and its possible alternate socket free.
            if (b.tiles[b.entry[crew]].part==LOT_GATE && b.distance(out,b.entry[crew])==1) continue;
            const int span=b.distance(inlet,out);
            if (span<3 || span>10 || b.line(inlet,out)!=BLOCKED_LINE) continue;
            const int detour=depth[out]-span;
            if (detour<1) continue;
            const int score=access+(part==LOT_HALL?14:0)+5*(detour<7?detour:7)-4*absInt(span-6);
            if (score>best) {
                b.pipe[0]=inlet;
                b.pipe[1]=out;
                best=score;
            }
        }
    }
}
} // namespace pipes

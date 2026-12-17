// Included inside namespace field by maps.inc. The layout stream is local to
// this encounter. Neither a reload nor a camera change consumes game rolls.
namespace battlelands {
struct Stream {
    unsigned state;
    int next(int n) { return int(layout::mix(state += 0x9e3779b9u) % unsigned(n)); }
    int sign() { return next(2) ? 1 : -1; }
    int centre(int margin) {
        const int col = margin + next(arena.columns - 2*margin);
        return (margin + next(arena.rows - 2*margin))*arena.columns + col;
    }
};

// Independently offset two ranks on either side of the centre. Both sides
// can turn back or go around the flanks without hitting the map boundary.
inline void ranks(Board& b, Stream& s) {
    constexpr int shift[] = {0,-1,1,-2,2,-3};
    const int west = arena.columns/2 - 4 - s.next(3);
    const int east = arena.columns/2 + 4 + s.next(4);
    const int a = (arena.rows/2 - 2 + s.next(5))*arena.columns + west;
    const int c = (arena.rows/2 - 2 + s.next(5))*arena.columns + east;
    const int first = s.sign(), second = s.sign();
    for (int i=0; i<crew; ++i)
        b.entry[i] = a + shift[i/2]*first*arena.columns - i%2;
    for (int i=0; i<units-crew; ++i)
        b.entry[i+crew] = c + shift[i]*second*arena.columns + (i == 5);
    // Keep the first six entry cells and their terrain unchanged.
    for (int i=0; i<6; ++i)
        b.entry[i+units] = c + shift[i]*second*arena.columns + (i != 5);
    for (int i=0; i<slots; ++i) b.positions[i] = i<b.extent ? b.entry[i] : -1;
}

inline bool deck(const Board& b) { return b.site()==DECK || b.site()==REEF; }
inline bool approach(const Board& b, int id) {
    const int x = id % arena.columns, y = id / arena.columns;
    if (deck(b) && x >= b.entry[crew]%arena.columns && absInt(y-arena.rows/2) <= 2) return true;
    for (int first=0; first<=crew; first+=crew) {
        const int centre = b.entry[first];
        const int file = (x - centre%arena.columns) * (first ? 1 : -1);
        if (file >= -1 && file <= 2 && absInt(y - centre/arena.columns) <= 3) return true;
    }
    return false;
}

// Broad flats interrupted by overlapping asymmetric terraces. On asteroids
// the same centres generate broken rims with a hollow middle. The long side
// of each raised deck section has a service strip.
inline void relief(Board& b, Stream& s) {
    const bool belt = b.site()==ASTEROID;
    const int count = 3 + s.next(3);
    for (int i=0; i<count; ++i) {
        const int focus = s.centre(2);
        int spur = focus;
        const int dir = s.next(6), length = 2+s.next(3);
        for (int j=0; j<length; ++j) {
            const int next = arena.adjacent(spur,dir);
            if (next < 0) break;
            spur = next;
        }
        const int radius = 3+s.next(3), side = s.sign();
        const bool horizontal = s.next(2);
        for (int id=0; id<arena.cells; ++id) {
            if (approach(b,id)) continue;
            auto& tile = b.tiles[id];
            if (deck(b)) {
                const int dx = id%arena.columns - focus%arena.columns;
                const int dy = id/arena.columns - focus/arena.columns;
                const int u = horizontal ? dx : dy, v = horizontal ? dy : dx;
                if (absInt(u) > radius) continue;
                if (absInt(v) < 2) tile.level = 1;
                if (v == 2*side) tile.terrain = ROUGH;
            } else if (belt) {
                const int d = arena.distance(id,focus);
                if (d == radius || (d == radius-1 && s.next(3))) tile.level = 1;
                if (d == radius+1 && s.next(2)) tile.terrain = ROUGH;
            } else {
                const int a = arena.distance(id,focus), c = arena.distance(id,spur)+1;
                const int d = a < c ? a : c;
                if (d < radius-2) tile.level = 2;
                else if (d < radius && !tile.level) tile.level = 1;
                if (d == radius && s.next(3)) tile.terrain = ROUGH;
            }
        }
    }
    // A flat start may cut a terrace short. Soften any exposed two-level
    // lip without changing the walking or contact rules.
    for (int id=0; id<arena.cells; ++id) {
        if (b.tiles[id].level != 2) continue;
        for (int d=0; d<6; ++d) {
            const int next = arena.adjacent(id,d);
            if (next >= 0 && !b.tiles[next].level) b.tiles[id].level = 1;
        }
    }
}

// Separate patches of scree, cracks and outcrops. Cargo follows the deck
// axes. A two-hex margin remains free of obstacles on every side.
inline void patches(Board& b, Stream& s) {
    constexpr int maxGroups = 13, maxLength = 4;
    int stones[maxGroups*maxLength], n = 0;
    const int groups = maxGroups - 4 + s.next(5);
    for (int i=0; i<groups+6; ++i) {
        const bool rough = i>=groups;
        int anchor = -1;
        for (int t=0; t<32; ++t) {
            const int p = s.centre(3);
            if (approach(b,p) || b.tiles[p].cover != OPEN) continue;
            // Keep the main approaches varied and avoid a continuous wall.
            bool close = false;
            for (int j=0; j<n; ++j)
                if (arena.distance(stones[j],p) < 3) close = true;
            if (!close) { anchor = p; break; }
        }
        if (anchor < 0) continue;
        int id = anchor;
        const int dir = s.next(6), length = 2+s.next(maxLength-1);
        // Keep random draws sequenced identically on every C++17 target.
        const int direction = s.sign();
        const int step = direction * (s.next(2) ? 1 : arena.columns);
        for (int j=0; j<length; ++j) {
            if (id < 0 || id%arena.columns < 2 || id%arena.columns >= arena.columns-2 ||
                id/arena.columns < 2 || id/arena.columns >= arena.rows-2 || approach(b,id)) break;
            auto& tile = b.tiles[id];
            if (tile.cover != OPEN) break;
            if (rough) tile.terrain = j < 2 ? DIFFICULT : ROUGH;
            else {
                tile.terrain = PLAIN;
                tile.cover = (i+j)%3 ? LOW_COVER : HIGH_COVER;
                stones[n++] = id;
            }
            if (deck(b)) id += step;
            else id = arena.adjacent(id,(dir+s.next(3)+5)%6);
        }
    }
    // Usually one flood fill suffices. In the rare case of an enclosed
    // hex, remove recent pieces until every free tile is reachable.
    while (n && !layout::connected(b)) b.tiles[stones[--n]].cover = OPEN;
}

inline bool generate(Board& b, unsigned key, unsigned seed, int extent) {
    b = {};
    static_cast<Grid&>(b) = arena;
    b.extent = extent;
    b.map = key;
    Stream s{layout::mix(seed ^ layout::mix(key))};
    ranks(b,s);
    relief(b,s);
    if (!b.rebuild()) return false;
    patches(b,s);
    b.refreshVisibility();
    return true;
}
} // namespace battlelands

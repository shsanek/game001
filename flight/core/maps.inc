// Included by field.h. K1 fixture layouts, no campaign encounter probabilities.
// The site and world id occupy a single v8 word. The world seed already lives
// in the snapshot. Generation never advances the roll stream of either scene.
#include "chart.h"
namespace field {
constexpr unsigned mapKey(int site, int location) {
    if (location < 0 || location > 0x3fffffff) return ~0u;
    if (site == REEF && location == 0) return 0;
    if (site == DECK ||
        (site == SURFACE && location < chart::portCount && !chart::station(location)) ||
        (site == ASTEROID && location < chart::regionCount && chart::oldRegions[location].medium == ASTEROIDS))
        return (unsigned(location) << 2) | unsigned(site);
    return ~0u;
}

namespace layout {
constexpr unsigned mix(unsigned n) {
    n = (n ^ (n >> 16)) * 0x7feb352du;
    n = (n ^ (n >> 15)) * 0x846ca68bu;
    return n ^ (n >> 16);
}
constexpr int cell(int col, int row) { return row * columns + col; }

// Front and rear ranks start in the two side strips. Keep one empty file
// either side of each rank so that even a back-row starter can leave at once.
inline void deploy(Board &b, unsigned key) {
    constexpr int row[] = {4,3,5,2,6,1};
    for (int i = 0; i < crew; ++i) {
        const int y = row[i/2];
        b.positions[i] = cell(2 - i%2, key & 1 ? rows-1-y : y);
    }
    for (int i = 0; i < units - crew; ++i) {
        const int y = row[i];
        b.positions[i+crew] = cell(columns-3 + (i == 5), key & 2 ? rows-1-y : y);
    }
}

// Prevent a new obstacle from isolating even a single empty hex. Use the same
// contact and occupancy predicates as pathfinding, with both ranks in place.
inline bool connected(const Board &b) {
    bool visited[capacity]{true};
    int queue[capacity]{}, head = 0, tail = 1;
    while (head < tail) {
        const int from = queue[head++];
        for (int d = 0; d < 6; ++d) {
            const int to = b.adjacent(from,d);
            if (!b.vacant(to) || visited[to] || !b.inContact(from,to)) continue;
            visited[to] = true;
            queue[tail++] = to;
        }
    }
    for (int id = 0; id < b.cells; ++id)
        if (b.vacant(id) && !visited[id]) return false;
    return true;
}

inline bool inView(const Board &b) {
    for (int i = crew; i < units; ++i) {
        bool seen = false;
        for (int u = 0; u < crew && !seen; ++u)
            seen = b.line(b.positions[u],b.positions[i]) != BLOCKED_LINE;
        if (!seen) return false;
    }
    return true;
}

inline void obstacle(Board &b, int id, Obstacle kind) {
    auto &tile = b.tiles[id];
    tile.cover = kind;
    if (connected(b) && inView(b)) tile.terrain = PLAIN;
    else tile.cover = OPEN;
}

// Two opposed mesas, an eroded central channel, and scattered scree. Distance
// rings ensure an elevation change of at most one per traversable step.
inline void surface(Board &b, unsigned key) {
    const int west = 4 + int(key % 2), east = 7 + int((key >> 1) % 2);
    const int north = cell(key & 4 ? west : east, 1 + int((key >> 3) % 2));
    const int south = cell(key & 4 ? east : west, 6 + int((key >> 4) % 2));
    for (int id = 0; id < cells; ++id) {
        auto &tile = b.tiles[id];
        const int a = distance(id,north), c = distance(id,south);
        const int range = a < c ? a : c;
        tile.level = range < 2 ? 2-range : 0;
        if (b.deployment(id) >= 0) continue;
        const unsigned scatter = mix(key+id);
        if (range == 2 && scatter % 3) tile.terrain = ROUGH;
        if (range == 3 && scatter % 5 == 0) tile.terrain = DIFFICULT;
    }
    // Outcrops mark opposite banks of the channel outside the start zones.
    b.tiles[cell(3,3)].terrain = b.tiles[cell(9,5)].terrain = DIFFICULT;
    // Reserve the crossing and edge routes. Stone ridges grow in pairs.
    for (int y = 1; y < rows-1; ++y) {
        if (y == 4) continue;
        const unsigned offsets = mix(key ^ unsigned(y*257));
        const int col = 4 + int(offsets % 5);
        obstacle(b,cell(col,y),y == 2 || y == 6 ? LOW_COVER : HIGH_COVER);
        const int other = (col <= 6 ? 7 : 4) + int((offsets >> 8) % 2);
        obstacle(b,cell(other,y),LOW_COVER);
    }
}

// A shallow impact basin. Two traversable lips rise above the regolith.
// Keep the start strips and the centre crossing clear. All pieces of the
// broken rim pass the same connectivity and line checks as surface rocks.
inline void asteroid(Board &b, unsigned key) {
    const int impact = cell(6,3+int(key%3));
    for (int id=0; id<cells; ++id) {
        const int col=id%columns;
        if (col<3 || col>9) continue;
        auto &tile=b.tiles[id];
        const int range=distance(impact,id);
        const unsigned k=mix(key+id);
        tile.level=range==2 || (range==3 && (k&3)==1);
        if (range==2 && (k&1)) tile.terrain=ROUGH;
        if (range==3 && (k&3)==0) tile.terrain=DIFFICULT;
    }
    for (int row=1; row<rows-1; ++row) {
        if (row==4) continue;
        const unsigned k=mix(key+row*257);
        const bool high=row==2 || row==6;
        const int x=4+int(k&1), y=7+int((k>>1)&1);
        obstacle(b,cell(x,row),high || row==3 ? HIGH_COVER : LOW_COVER);
        obstacle(b,cell(y,row),high || row==5 ? HIGH_COVER : LOW_COVER);
    }
    b.tiles[cell(6,4)].terrain=ROUGH;
    b.tiles[cell(6,3)].terrain=DIFFICULT;
}

// A service aisle between raised skirt platforms, with cable channels
// alongside the docking points. Two parallel banks flank the central lane.
inline void deck(Board &b, unsigned key) {
    const int west = 4 + int(key % 2), east = 7 + int((key >> 1) % 2);
    for (int y = 0; y < rows; ++y) {
        for (int x = 3; x <= 9; ++x) {
            auto &tile = b.tiles[cell(x,y)];
            tile.level = (y <= 1 || y >= 7) && x >= west-1 && x <= east+1;
            if (y == 4) continue;
            if ((x == west-1 || x == east+1) && (y == 2 || (mix(key+y) & 1))) tile.terrain = ROUGH;
            if (x == 6 && (y == 2 || y == 6 || (mix(key+y) & 2))) tile.terrain = DIFFICULT;
        }
    }
    const int banks[] = {west,east};
    for (int col : banks) {
        for (int sign = -1; sign <= 1; sign += 2) {
            const int offset = int(mix(key+cell(col,4+sign)) & 1);
            obstacle(b,cell(col,4+sign*(2+offset)),HIGH_COVER);
            obstacle(b,cell(col,4+sign*(1+offset)),LOW_COVER);
            if (east-west > 2 || col == west)
                obstacle(b,cell(col == west ? col+1 : col-1,4+sign*3),LOW_COVER);
        }
    }
}
} // namespace layout

#include "battlelands.inc"
#include "district18.inc"
#include "estate19.h"
#include "pipes.inc"
#include "props.inc"
#include "fixtures27.h"
#include "gallery24.h"
#include "urban28.inc"

inline bool generate(Board &board, unsigned key, unsigned seed, bool wide = false, int extent = units,
                     bool infiltration = false, bool district=false, bool wild=false, unsigned mask=0, bool planned=false) {
    if (key == ~0u || key != mapKey(int(key & 3),int(key >> 2))) return false;
    if (district) {
        if (!wide || !key || !estate19::generate(board,key,seed,extent,infiltration,wild,mask)) return false;
        if(planned && !wild){
            board.planned=true;
            fixtures27::install(board);
            return true;
        }
        pipes::fit(board);
        props::fit(board);
        return true;
    }
    if (infiltration) return wide && district18::generate(board,key,seed,extent);
    if (wide) return battlelands::generate(board,key,seed,extent);
    if (key == 0) { fixture(board); return true; }
    board = {};
    board.map = key;
    const unsigned pattern = layout::mix(seed ^ layout::mix(key));
    layout::deploy(board,pattern);
    for (int i=0; i<units; ++i) board.entry[i]=board.positions[i];
    board.rebuild();
    if (board.site() == SURFACE) layout::surface(board,pattern);
    else if (board.site() == ASTEROID) layout::asteroid(board,pattern);
    else layout::deck(board,pattern);
    board.refreshVisibility();
    return true;
}
} // namespace field

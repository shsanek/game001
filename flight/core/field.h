#pragma once
#include "api.h"
#include "perks.h"
#include "injuries.h"

// Pointy-top hexes on XZ. Storage is odd-row offset; all gameplay geometry
// uses axial (q,r) with the middle cell as the origin.
namespace field {
// Training and the original snapshot store 18 slots. A large encounter
// has a second enemy rank, with its own fixed snapshot length.
constexpr int crew = 12, units = crew + 6, slots = 2*crew;
constexpr double sqrt3 = 1.7320508075688772935;
constexpr double levelHeight = .32;
constexpr int spanLimit = 6, galleryLevel = 8, maxContacts = 7;
constexpr bool validUnit(int id) { return id >= 0 && id < slots; }
constexpr int absInt(int n) { return n < 0 ? -n : n; }

// Geometry belongs to each board, including a candidate being validated on
// import. A failed restore can therefore never resize the live battlefield.
struct Grid {
    int columns = 13, rows = 9;
    int cells = columns * rows;
    // A sparse second storey. The rectangular base keeps all historical
    // cell IDs. Extra cells point to their footprint, never to its occupant.
    int footprint[spanLimit]{};
    constexpr int base() const { return columns*rows; }
    constexpr bool upper(int id) const { return id>=base() && id<cells; }
    // Three complete storeys occupy exactly one estate survey. IDs are
    // concatenated in floor order. Mines retain their sparse suffix.
    constexpr bool tower() const { return cells==3*base(); }
    constexpr int storey(int id) const { return upper(id) ? (tower()?id/base():1) : 0; }
    constexpr int below(int id) const {
        return !upper(id) ? id : tower() ? id%base() : footprint[id-base()];
    }
    constexpr int above(int id) const {
        if(tower())return validCell(id+base()) ? id+base() : -1;
        for(int i=base();i<cells;++i)if(footprint[i-base()]==id)return i;
        return -1;
    }
    constexpr bool wide() const { return columns > 13; }
    constexpr bool validCell(int cell) const { return cell >= 0 && cell < cells; }
    constexpr int offset() const { return columns / 2 - rows / 4; }
    constexpr int q(int id) const { return below(id) % columns - below(id) / columns / 2 - offset(); }
    constexpr int r(int id) const { return below(id) / columns - rows / 2; }
    constexpr double x(int id) const { return sqrt3 * (q(id) + r(id) * .5 - .25); }
    constexpr double z(int id) const { return 1.5 * r(id); }
    constexpr int index(int a, int b) const {
        if (a < -columns || a > columns || b < -rows / 2 || b > rows / 2) return -1;
        const int row = b + rows / 2, col = a + row / 2 + offset();
        return col < 0 || col >= columns ? -1 : row * columns + col;
    }
    constexpr int adjacent(int cell, int dir) const {
        constexpr int dq[] = {1, 0, -1, -1, 0, 1};
        constexpr int dr[] = {0, 1, 1, 0, -1, -1};
        if (!validCell(cell) || dir < 0 || dir >= 6) return -1;
        const int next=index(q(cell) + dq[dir], r(cell) + dr[dir]);
        if(tower())return next<0 ? -1 : next+storey(cell)*base();
        return upper(cell) ? above(next) : next;
    }
    constexpr int distance(int a, int b) const {
        if (!validCell(a) || !validCell(b)) return -1;
        const int u = q(b) - q(a), v = r(b) - r(a);
        return (absInt(u) + absInt(v) + absInt(u + v)) / 2;
    }
    constexpr bool perimeter(int cell) const {
        // Evacuation is possible only at the two outside shuttle berths.
        if(tower())return validCell(cell) && ((!storey(cell) && cell%columns==0) ||
                          (storey(cell)==2 && cell%columns==columns-1));
        return validCell(cell) && !upper(cell) && (cell < columns || cell >= base() - columns ||
                                  cell % columns == 0 || cell % columns == columns - 1);
    }
};
constexpr Grid estateGrid{39,29}, arena{29,21}, legacy{};
constexpr Grid towerGrid{29,13,3*29*13};
static_assert(towerGrid.cells==estateGrid.cells);
constexpr int capacity = estateGrid.cells + spanLimit;
static_assert(estateGrid.rows % 4 == 1 && estateGrid.columns % 2 == 1);
static_assert(arena.rows % 4 == 1 && arena.columns % 2 == 1);

// The original 13×9 examples have a fixed layout and wire format.
constexpr int columns = legacy.columns, rows = legacy.rows, cells = legacy.cells;
constexpr int adjacent(int id,int dir) { return legacy.adjacent(id,dir); }
constexpr int distance(int a,int b) { return legacy.distance(a,b); }
constexpr bool validCell(int id) { return legacy.validCell(id); }
constexpr bool perimeter(int id) { return legacy.perimeter(id); }

struct Tile {
    int level;
    Ground terrain;
    Obstacle cover;
    int occupant;
    bool visible;
    bool explored = false;
    unsigned char part = LOT_VOID, zone = 0;
};

struct Interference {
    // At most four lattice candidates per step, across the longest diagonal.
    int count, obstacles[4 * (estateGrid.columns + estateGrid.rows / 2)];
};

constexpr int percent(int spirit) {
    return spirit == CONFIDENT ? 110 : spirit == STEADY ? 100 : 110 - 10 * spirit;
}

// Immutable per encounter. Defaults keep the Б3/Б5 checks for pirates
// and stand-alone board tests. The crew is populated by the roster.
struct Profile {
    int health = 60, will = 60;
    int closeSkill = 70, rangedSkill = 80, closeDefense = 0, rangedDefense = 0;
    perks::Tree perks{};
    int vision = 0; // signed helmet modifier, immutable for this encounter
    int role = 0;
    int moraleValue = 100; // level-one weight for standalone fixtures
    int sight(injury::Effects effects) const {
        const int range=effects.sight()+vision;
        return range>0 ? range : 1;
    }
};

struct Board : Grid {
    Tile tiles[capacity];
    int stairs[8]{-1,-1,-1,-1,-1,-1,-1,-1};
    bool gallery() const { return !tower() && cells>base(); }
    int edges() const { return cells>base() ? maxContacts : 6; }
    // Direction 6 is an extra edge. The passage underneath is still open.
    int stair(int id) const {
        if(!validCell(id))return -1;
        if(tower()){
            for(int i=0;i<8;++i)if(id==stairs[i])return stairs[i^1];
            return -1;
        }
        if(!gallery())return -1;
        if(id==base())return stairs[0];
        if(id==cells-1)return stairs[1];
        return id==stairs[0] ? base() : id==stairs[1] ? cells-1 : -1;
    }
    int adjacent(int id,int dir) const {
        return dir==6 ? stair(id) : Grid::adjacent(id,dir);
    }
    // An entire gallery is worth two tactical levels. The physical slab
    // sits higher to clear helmets and equipment in the tunnel below.
    int elevation(int from,int to) const {
        if(storey(from)!=storey(to))return storey(from)>storey(to)?2:-2;
        return tiles[from].level-tiles[to].level;
    }
    int extent = units;
    int entry[slots];
    int positions[slots];
    int focus;
    int spirit[slots]{};
    unsigned noContact = (1u<<(crew-1))|(1u<<(units-1));
    unsigned map = 0;
    bool infiltration = false;  // layout stays in place after contact
    bool parley=false,truce=false; // no reactions while racing, no attacks after an agreed split
    bool wild = false;
    bool planned = false; // v58 or later, regenerated on load
    bool lowScreens = false; // v63 internal splinter screens on human ships
    int deckModel = DECK_LEGACY;
    int deckKeel = -1;
    bool district() const { return columns == estateGrid.columns || tower(); }
    bool explored(int id) const { return validCell(id) && (!district() || tiles[id].explored); }
    bool selectable(int id) const { return explored(id) && (!district() || tiles[id].part!=LOT_VOID); }
    // Geometry is immutable. Only the bits in changedProps go on the wire.
    static constexpr int doors=2, props=doors+3;
    int fixtureCell[props]{-1,-1,-1,-1,-1}, panel[doors]{-1,-1}, axis[doors]{};
    unsigned changedProps=0;
    int fixtureIndex(int id) const {
        if(id>=0)for(int i=0;i<props;++i)
            if(id==fixtureCell[i] || (i<doors && id==panel[i]))return i;
        return -1;
    }
    PropKind prop(int id) const {
        const int i=fixtureIndex(id);
        if(i<0)return PROP_NONE;
        const bool changed=changedProps&(1u<<i);
        if(i>=doors)return changed ? BURNT_DRUM : PULSE_DRUM;
        return id==panel[i] ? CONTROL_PANEL : changed ? DOOR_OPEN : DOOR_SHUT;
    }
    int linked(int id) const {
        const int i=fixtureIndex(id);
        if(i<0 || i>=doors)return -1;
        return id==panel[i] ? fixtureCell[i] : panel[i];
    }
    bool scorched(int id) const {
        for(int i=doors;i<props;++i)
            if((changedProps&(1u<<i)) && tiles[id].cover==OPEN &&
               (fixtureCell[i]==id || inContact(fixtureCell[i],id)))return true;
        return false;
    }
    int pipe[2]{-1,-1};
    int pipeEnd(int cell) const { return cell<0 ? -1 : cell==pipe[0] ? 0 : cell==pipe[1] ? 1 : -1; }
    int pipeExit(int actor) const {
        if (!validUnit(actor)) return -1;
        const int at=pipeEnd(positions[actor]);
        return at<0 ? -1 : pipe[1-at];
    }
    int patrol[3][4]{};         // reproducible waypoints, not actor positions
    injury::Effects injuries[slots]{};
    Profile profiles[slots]{};
    bool isolated(int id) const {
        if (!profiles[id].perks.has(PERK_SOLITUDE)) return false;
        for (int i = 0; i < extent; ++i)
            if (i != id && (id < crew) == (i < crew) && positions[i] >= 0 &&
                distance(positions[id],positions[i]) <= 3) return false;
        return true;
    }
    int will(int id) const {
        const int base = profiles[id].will;
        return isolated(id) ? base * 115 / 100 : base;
    }
    int site() const { return int(map & 3); }
    int location() const { return int(map >> 2); }
    int deployment(int id) const {
        if (!validCell(id) || perimeter(id)) return -1;
        if (district()) {
            for (int i=0;i<crew;++i) if (entry[i]==id) return CREW;
            return -1;
        }
        const int col = id % columns;
        if (wide()) {
            for (int first = 0; first <= crew; first += crew) {
                const int centre = entry[first];
                const int ahead = (col - centre % columns) * (first ? 1 : -1);
                if (ahead >= 0 && ahead <= 1 && absInt(id / columns - centre / columns) <= 3)
                    return first ? PIRATES : CREW;
            }
            return -1;
        }
        if (col <= 2) return CREW;
        if (col >= columns - 3) return PIRATES;
        return -1;
    }

    bool inContact(int a, int b) const {
        if(distance(a,b)!=1)return false;
        return storey(a)!=storey(b) ? stair(a)==b : absInt(tiles[a].level - tiles[b].level)<2;
    }
    bool vacant(int id) const {
        return validCell(id) && tiles[id].cover == OPEN && tiles[id].occupant < 0;
    }
    // Positions are authoritative. Rebuild the occupancy index after loading.
    bool rebuild() {
        for (int cell = 0; cell < cells; ++cell) tiles[cell].occupant = -1;
        for (int id = 0; id < extent; ++id) {
            const int cell = positions[id];
            if (cell == -1) continue; // Removed from the field, still has a roster id.
            if (!vacant(cell)) return false;
            tiles[cell].occupant = id;
        }
        refreshVisibility();
        return true;
    }
    bool remove(int unit) {
        if (!validUnit(unit) || unit>=extent) return false;
        int &cell = positions[unit];
        if (!validCell(cell) || tiles[cell].occupant != unit) return false;
        tiles[cell].occupant = -1;
        cell = -1;
        if (unit < crew) refreshVisibility();
        return true;
    }
    // Only the two endpoints of an edge matter. A friendly occupant
    // allows transit from open ground, then requires a free exit. The
    // mover's own origin counts as open ground on the first edge.
    bool walkEdge(int unit, int from, int to) const {
        if (!inContact(from,to) || tiles[to].cover!=OPEN) return false;
        const int next=tiles[to].occupant, prev=tiles[from].occupant;
        return next<0 || (next!=unit && (next<crew)==(unit<crew) && (prev<0 || prev==unit));
    }
    // A pass costs two individual steps. Commit occupancy only on
    // reaching the exit, never replacing the stationary ally.
    bool step(int unit, int destination, int via=-1, bool scan=true) {
        if (!validUnit(unit) || unit>=extent || !vacant(destination)) return false;
        int &source = positions[unit];
        if (!validCell(source) || tiles[source].occupant!=unit) return false;
        if (via<0) {
            if (!inContact(source,destination)) return false;
        } else if (!walkEdge(unit,source,via) || tiles[via].occupant<0 ||
                   !walkEdge(unit,via,destination)) return false;
        tiles[source].occupant = -1;
        tiles[destination].occupant = unit;
        source = destination;
        if (scan && unit < crew) refreshVisibility();
        return true;
    }

    // Geometric fixture only. Eye and obstacle heights are in terrain levels.
    // These are not range limits or probability modifiers. Test both sides of
    // an exact edge equally, without floating-point nudges or direction bias.
    // Sight ignores figures. For actions, collect the actual cells offering
    // partial cover along the same line, including intervening participants.
    int line(int from, int to, Interference* cover = nullptr) const {
        if (cover) cover->count = 0;
        const int n = distance(from, to);
        if (n < 0) return -1;
        // Intersect the eye ray with the steel deck. Hex membership in
        // axial coordinates, scaled by the vertical drop to avoid floats.
        // Standing at an edge lets one look out, never through the floor.
        int layer=0;
        if(tower()){
            const int a=storey(from),b=storey(to);
            layer=(a<b?a:b)*base();
            if(a!=b){
                // Concrete floors with enclosed stairwells. A sentry on
                // the top step can see along the straight flight and its
                // run-out, never sideways through a landing or two slabs.
                const int hi=a>b?from:to,lo=hi==from?to:from,foot=stair(hi);
                if(absInt(a-b)!=1 || foot<0 || storey(foot)!=storey(lo) ||
                   !n || n>3 || r(hi)!=r(lo) ||
                   q(lo)-q(hi)!=n*(q(foot)-q(hi)))return BLOCKED_LINE;
            }
        }else if(upper(from)!=upper(to)){
            if(!n)return BLOCKED_LINE;
            const int hi=upper(from)?from:to, lo=hi==from?to:from;
            // A shot along the walkway cannot lean over a side rail.
            // Close targets below an adjoining panel stay in its shadow.
            if(r(hi)==r(lo) && adjacent(hi,q(lo)>q(hi)?0:3)>=0)return BLOCKED_LINE;
            const int drop=galleryLevel-tiles[lo].level;
            for(int i=base();i<cells;++i){
                if(i==hi)continue;
                const int u=(q(hi)-q(i))*drop+2*(q(lo)-q(hi));
                const int v=(r(hi)-r(i))*drop+2*(r(lo)-r(hi));
                if(absInt(2*u+v)<=drop && absInt(2*v+u)<=drop && absInt(u-v)<=drop)return BLOCKED_LINE;
            }
        }
        int result = CLEAR_LINE;
        for (int i = 1; i < n; ++i) {
            const int u = q(from) * (n - i) + q(to) * i;
            const int v = r(from) * (n - i) + r(to) * i;
            const int eye = (tiles[from].level + 2) * (n - i) + (tiles[to].level + 2) * i;
            // Each nearest lattice point is a floor/ceil combination in q,r.
            const int baseQ = u / n - (u % n < 0);
            const int baseR = v / n - (v % n < 0);
            int best = 4 * n * n, obstruction = BLOCKED_LINE;
            const int count = cover ? cover->count : 0;
            for (int a = baseQ; a <= baseQ + 1; ++a) {
                for (int b = baseR; b <= baseR + 1; ++b) {
                    const int du = u - n * a, dv = v - n * b;
                    const int metric = du * du + du * dv + dv * dv;
                    if (metric > best) continue;
                    if (metric < best) {
                        best = metric;
                        obstruction = BLOCKED_LINE;
                        if (cover) cover->count = count;
                    }
                    int id = index(a, b);
                    if (id < 0) continue;
                    id+=layer;
                    if (gallery() && eye>galleryLevel*n) {
                        const int deck=above(id);
                        if(deck>=0)id=deck;
                    }
                    const auto &tile = tiles[id];
                    const int above = eye - tile.level * n;
                    int grade = CLEAR_LINE;
                    if (above <= 0 || (tile.cover == HIGH_COVER && above <= 4 * n))
                        grade = BLOCKED_LINE;
                    // A standing shooter can fire over a deck screen.
                    // It shields someone tucked against its far side, only
                    // on rays entering the target through that last hex.
                    // At distance two the same rail shelters both sides.
                    else if (tile.cover == LOW_COVER && above <= 2 * n &&
                             (tile.part != LOT_WALL || i == n - 1))
                        grade = PARTIAL_LINE;
                    else if (cover && tile.occupant >= 0 && above <= 2*n) {
                        const bool ally = (tile.occupant < crew) == (tiles[from].occupant < crew);
                        if (!ally || n != 2) grade = PARTIAL_LINE;
                    }
                    if (grade < obstruction) obstruction = grade;
                    if (cover && grade == PARTIAL_LINE) cover->obstacles[cover->count++] = id;
                }
            }
            if (obstruction == BLOCKED_LINE) {
                if (cover) cover->count = 0;
                return BLOCKED_LINE;
            }
            if (cover && obstruction == CLEAR_LINE) cover->count = count;
            if (obstruction > result) result = obstruction;
        }
        return result;
    }
    bool hidden(int unit) const {
        return wide() && unit >= crew && unit < extent && positions[unit] >= 0 && !tiles[positions[unit]].visible;
    }
    // Only on a temporary planning board. Do not trigger a new sight scan.
    void conceal() {
        for (int id=crew; id<extent; ++id) if (hidden(id)) {
            tiles[positions[id]].occupant = -1;
            positions[id] = -1;
        }
        // The entire search, including alternate routes and the AP estimate
        // for a distant destination, must stay inside the surveyed area.
        if (district()) for (int i=0;i<cells;++i)
            if (!tiles[i].explored) tiles[i].cover=HIGH_COVER;
    }
    bool visibleTo(int team, int id) const {
        if (!validCell(id)) return false;
        const int first = team == CREW ? 0 : crew;
        const int last = team == CREW ? crew : extent;
        for (int unit = first; unit < last; ++unit) {
            const int from = positions[unit];
            if (from < 0) continue;
            const int vision = profiles[unit].sight(injuries[unit]);
            if (wide() || vision < 7) {
                const int height = elevation(from,id);
                if (distance(from,id) > vision + (height > 0 ? height : 0)) continue;
            }
            if (line(from,id) != BLOCKED_LINE) return true;
        }
        return false;
    }
    void refreshVisibility(bool landing=false) {
        for (int id = 0; id < cells; ++id) {
            auto& t=tiles[id];
            t.visible=visibleTo(CREW,id);
            // The landing party already walked through the access lock.
            t.explored=t.visible || (district() && t.part==LOT_DOCK) || (!landing && t.explored);
        }
    }
};

// Hand-built stage 02 test data. No campaign origin, equipment or enemy
// generation is implied by these counts or positions.
inline void fixture(Board &board) {
    board = {};
    constexpr char heights[rows][columns+1] = {
        "1100000122100",
        "1000000122100",
        "0000000011000",
        "0000000000000",
        "0000000000000",
        "0000000000000",
        "0000110000000",
        "0001221000001",
        "0012211000011"
    };
    constexpr char surface[rows][columns+1] = {
        "..H..rrr....H",
        "....L.rr.....",
        "....rr..H....",
        "...r..H..d...",
        ".....L..dd...",
        "....d..L.r...",
        "....dH..r....",
        ".......rrH...",
        "H...L.r.....H"
    };
    constexpr int formation[units] = {
        54, 53, 41, 40, 67, 66, 28, 27, 80, 79, 15, 14,
        62, 49, 75, 36, 88, 63
    };
    for (int i = 0; i < cells; ++i) {
        const int row = i / columns, col = i % columns;
        const char mark = surface[row][col];
        board.tiles[i] = {heights[row][col] - '0',
            mark == 'r' ? ROUGH : mark == 'd' ? DIFFICULT : PLAIN,
            mark == 'L' ? LOW_COVER : mark == 'H' ? HIGH_COVER : OPEN,
            -1, false};
    }
    board.focus = 0;
    for (int i = 0; i < units; ++i) { board.positions[i] = board.entry[i] = formation[i]; board.spirit[i] = STEADY; }
    board.rebuild();
}
} // namespace field

#include "maps.inc"

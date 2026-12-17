#include "api.h"
#include "field.h"
#include <cassert>
#include <cmath>
#include <climits>
#include <limits>

static int game(int key) { return int(readGame(GAME, 0, key)); }
static double tile(int id, int key) { return readGame(TILE, id, key); }

static void checkGrid() {
    assert(game(SCENARIO) == TACTICAL && game(TILES) == 117);
    assert(game(UNITS) == 18 && game(CREW_COUNT) == 12);
    assert(game(SELECTED) == 54 && game(FOCUS) == 0);
    assert(hexAt(0, 0) == 58);
    assert(hexAt(INT_MAX, INT_MIN) == -1 && hexAt(INT_MIN, INT_MAX) == -1);
    assert(neighbor(-1, 0) == -1 && neighbor(0, 6) == -1 && neighbor(0, 3) == -1);
    assert(contact(117, 58) == -1 && hexDistance(0, -1) == -1 && sight(-1, 0) == -1);
    assert(readGame(TILE, 117, OCCUPANT) == -1 && readGame(UNIT, 18, CELL) == -1);
    // REFERENCE.md, B2. Geometric neighbours can fail the height test.
    assert(hexDistance(22, 36) == 1 && tile(22, LEVEL) - tile(36, LEVEL) == 2);
    assert(contact(22, 36) == 0 && contact(36, 22) == 0);
    assert(contact(7, 8) == 1 && contact(58, 58) == 0 && contact(58, 60) == 0);
    assert(sight(44, 46) == BLOCKED_LINE && tile(45, COVER) == HIGH_COVER);
    assert(sight(56, 58) == PARTIAL_LINE && tile(57, COVER) == LOW_COVER);
    assert(sight(54, 56) == CLEAR_LINE && tile(46, VISIBLE) == 0);
    int occupied = 0, hidden = 0;
    for (int id = 0; id < game(TILES); ++id) {
        assert(hexAt(int(tile(id, Q)), int(tile(id, R))) == id);
        assert(pick(tile(id, X), tile(id, Z)) == id);
        assert(tile(id, Y) == .32 * tile(id, LEVEL));
        assert(tile(id, RADIUS) == 1 && tile(id, TERRAIN) >= PLAIN && tile(id, TERRAIN) <= DIFFICULT);
        const int unit = int(tile(id, OCCUPANT));
        if (unit != -1) {
            assert(readGame(UNIT, unit, CELL) == id);
            assert(tile(id, COVER) == OPEN && tile(id, VISIBLE) == 1);
            ++occupied;
        }
        int neighbors = 0;
        for (int d = 0; d < 6; ++d) {
            const int to = neighbor(id, d);
            if (to < 0) continue;
            assert(neighbor(to, (d + 3) % 6) == id);
            assert(hexDistance(id, to) == 1);
            const double dx = tile(id, X) - tile(to, X), dz = tile(id, Z) - tile(to, Z);
            assert(std::abs(dx*dx + dz*dz - 3) < 1e-12);
            ++neighbors;
        }
        assert(neighbors >= 2 && neighbors <= 6);
        if (id == 58) assert(neighbors == 6);
        for (int to = 0; to < game(TILES); ++to) {
            assert(sight(id, to) == sight(to, id));
            assert(hexDistance(id, to) == hexDistance(to, id));
            assert((id == to) == (hexDistance(id, to) == 0));
        }
        bool visible = false;
        for (int u = 0; u < game(CREW_COUNT); ++u)
            if (sight(int(readGame(UNIT, u, CELL)), id) != BLOCKED_LINE) visible = true;
        assert(tile(id, VISIBLE) == visible);
        if (!visible) ++hidden;
    }
    assert(hidden > 0 && occupied == 18);
    // Shared edge belongs to one tile and the lookup does not wrap at a border.
    const double midpoint = (tile(58, X) + tile(59, X)) * .5;
    assert(pick(midpoint, 0) == 58 && pick(midpoint + .00001, 0) == 59);
    assert(pick(tile(0, X) - .87, tile(0, Z)) == -1);
}

static void checkProjection() {
    constexpr double nan = std::numeric_limits<double>::quiet_NaN();
    assert(pickScreen(-1, 10, 800, 600, 0, 0, 30, 0) == -1);
    assert(pickScreen(800, 10, 800, 600, 0, 0, 30, 0) == -1);
    assert(pickScreen(400, 300, 800, 600, 0, 0, 0, 0) == -1);
    assert(pickScreen(400, 300, 800, 600, 0, 0, 30, nan) == -1);
    assert(pickObject(nan, 300, 800, 600, 0, 0, 30, 0) == -1);
    assert(projectHex(58, Z, 800, 600, 0, 0, 30, 0) == -1);
    // Camera directly on a two-level terrace. The zero-height plane would
    // return cell 36 here, but the pixel hits the front wall of 22.
    constexpr double w = 1600, h = 1300;
    const double cx = (tile(22, X) + tile(36, X)) * .5;
    const double cz = (tile(22, Z) + tile(36, Z)) * .5;
    assert(pick(cx, cz + .25) == 36);
    assert(pickScreen(w*.5, h*.4875 - .25*.78*45, w, h, cx, cz, 45, 3.14159265) == 22);

    for (int i = 0; i < 120; ++i) {
        const double angle = (i - 60) * 3.141592653589793 / 60;
        const double zoom = 17 + i % 32, x = 1.3, z = -.4;
        for (int id = 0; id < game(TILES); ++id) {
            const double px = projectHex(id, X, w, h, x, z, zoom, angle);
            const double py = projectHex(id, Y, w, h, x, z, zoom, angle);
            assert(pickScreen(px, py, w, h, x, z, zoom, angle) == id);
            assert(pickObject(px, py, w, h, x, z, zoom, angle) == id);
            if (tile(id, OCCUPANT) >= 0)
                assert(pickObject(px, py - zoom*.626*1.1, w, h, x, z, zoom, angle) == id);
        }
    }
}

static void checkStep() {
    field::Board board{};
    field::fixture(board);
    assert(!board.vacant(53) && !board.vacant(57) && board.vacant(55));
    assert(!board.step(-1, 55) && !board.step(0, 53) && !board.step(0, 56));
    assert(board.positions[0] == 54 && board.tiles[54].occupant == 0);
    assert(board.step(0, 55) && board.tiles[54].occupant == -1);
    assert(board.tiles[55].occupant == 0 && board.positions[0] == 55);
    assert(board.step(0, 56) && !board.step(0, 57));
    assert(!board.step(15, 22)); // neighbour two levels above 36
    board.positions[1] = 56;
    assert(!board.rebuild());
    field::fixture(board);
    board.positions[1] = 57;
    assert(!board.rebuild());
    // An exact halfway sample has two equidistant hexes. One free side is
    // sufficient and reversing the line must yield the same result.
    field::fixture(board);
    const int a = hexAt(0, 0), b = hexAt(1, 1);
    auto &left = board.tiles[hexAt(0, 1)], &right = board.tiles[hexAt(1, 0)];
    left.cover = HIGH_COVER;
    right.cover = OPEN;
    assert(board.line(a, b) == CLEAR_LINE && board.line(b, a) == CLEAR_LINE);
    right.cover = HIGH_COVER;
    assert(board.line(a, b) == BLOCKED_LINE);
}

void checkField() {
    start(42, TACTICAL);
    checkGrid();
    checkProjection();
    checkStep();
}

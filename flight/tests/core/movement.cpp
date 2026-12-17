#include "legacy.h"
#include "movement.h"
#include <cassert>
#include <cstdio>
#include <initializer_list>

namespace {
using namespace movement;
Board flat() {
    Board board{};
    for (int id = 0; id < field::units; ++id)
        board.positions[id] = id < field::crew ? id : field::cells-1 - (id - field::crew);
    board.positions[0] = 54;
    assert(board.rebuild());
    return board;
}

void terrain() {
    Board board = flat();
    Path path{};
    assert(!preview(path,board,0,54,9,100));  // same cell
    assert(!preview(path,board,0,2,9,100));   // occupied
    assert(!preview(path,board,-1,55,9,100));
    assert(!preview(path,board,0,-1,9,100));
    assert(!preview(path,board,0,117,9,100));
    assert(path.info(0,PATH_STEPS) == 0);
    // Four ordinary steps from nine action points. A fifth needs ten.
    assert(preview(path,board,0,58,9,16));
    assert(path.steps == 4 && path.info(0,PATH_AP) == 8 && path.info(0,PATH_FATIGUE) == 16);
    assert(!preview(path,board,0,59,9,100));
    assert(path.steps == 5 && path.info(0,PATH_AP) == 10);
    assert(!execute(path,board,0,nullptr).ap && board.positions[0] == 54);
    board.tiles[55].terrain = ROUGH;
    assert(preview(path,board,0,55,3,6));
    assert(path.info(1,PATH_AP) == 3 && path.info(1,PATH_FATIGUE) == 6);
    board.tiles[55].terrain = DIFFICULT;
    assert(preview(path,board,0,55,4,14));
    board.tiles[55].level = 1;
    assert(!preview(path,board,0,55,4,18));
    assert(!preview(path,board,0,55,5,17));
    assert(preview(path,board,0,55,5,18));
    const auto up = execute(path,board,0,nullptr);
    assert(up.ap == 5 && up.fatigue == 18 && !up.interrupted);
    assert(preview(path,board,0,54,3,8));
    const auto down = execute(path,board,0,nullptr);
    assert(down.ap == 3 && down.fatigue == 8 && !down.interrupted);
    board.tiles[55].level = 2;
    assert(!preview(path,board,0,55,9,100) && !path.steps);
    board.tiles[55].level = 0;
    board.tiles[55].cover = LOW_COVER;
    assert(!preview(path,board,0,55,9,100) && !path.steps);
    for (int d=0; d<6; ++d) board.tiles[field::adjacent(54,d)].cover = HIGH_COVER;
    assert(!preview(path,board,0,56,9,100) && !path.steps);
}

void detours() {
    Board board = flat();
    Path path{};
    board.tiles[41].cover = LOW_COVER;
    board.tiles[55].terrain = DIFFICULT;
    board.tiles[67].terrain = ROUGH;
    // The AP-minimal route through crystals is affordable only with 18
    // fatigue available. A costlier path (7 AP) can still fit under 14.
    assert(preview(path,board,0,56,9,18));
    assert(path.steps == 2 && path.cells[1] == 55 && path.costs[0].fatigue == 18);
    assert(preview(path,board,0,56,9,14));
    assert(path.steps == 3 && path.cells[1] == 67 && path.cells[2] == 68);
    assert(path.costs[0].ap == 7 && path.costs[0].fatigue == 14);
    assert(!preview(path,board,0,56,6,14));
    assert(!preview(path,board,0,56,9,13));
    // A longer safe route is preferred when both routes are affordable.
    board.tiles[55].terrain = PLAIN;
    board.positions[12] = 42;
    assert(board.rebuild());
    assert(preview(path,board,0,56,9,18));
    assert(path.cells[1] == 67 && path.costs[0].threats == 0);
    assert(preview(path,board,0,56,4,18));
    assert(path.cells[1] == 55 && path.costs[0].threats == 1);
    // An ally, a non-controlling opponent and an opponent two levels
    // above cannot interrupt departure.
    assert(preview(path,board,0,56,4,18,[](int){return false;}));
    assert(path.costs[0].threats == 0);
    board.tiles[42].level = 2;
    assert(preview(path,board,0,56,4,18) && !path.costs[0].threats);
    board.tiles[42].level = 0;
    board.positions[12] = 116;
    board.positions[17] = 42;
    board.positions[1] = 68;
    assert(board.rebuild());
    assert(preview(path,board,0,56,4,18) && !path.costs[0].threats);
}

int calls;
int intercept(int id, int actor, int from, int to) {
    assert(actor == 0 && from == 55 && to == 56 && (id == 12 || id == 13));
    return ++calls == 2;
}

void reactions() {
    Board board = flat();
    Path path{};
    board.positions[12] = 42;
    board.positions[13] = 68;
    assert(board.rebuild());
    // Each contact controls both 55 and 56, neither controls 54.
    assert(preview(path,board,0,57,6,12));
    assert(path.steps == 3 && path.info(0,PATH_THREATS) == 4);
    assert(!path.info(0,PATH_CONTROL) && path.info(1,PATH_CONTROL) == 2);
    assert(!path.info(1,PATH_THREATS) && path.info(2,PATH_THREATS) == 2);
    assert(path.info(3,PATH_THREATS) == 2 && !calls);
    auto test = board;
    const auto pending = execute(path,test,0,nullptr);
    assert(pending.interrupted && pending.ap == 2 && pending.fatigue == 4);
    assert(test.positions[0] == 55 && test.tiles[54].occupant == -1);
    test = board;
    const auto hit = execute(path,test,0,intercept);
    // The second attempted step is paid, but the third is never made.
    assert(calls == 2 && hit.interrupted && hit.ap == 4 && hit.fatigue == 8);
    assert(test.positions[0] == 55 && test.tiles[55].occupant == 0 && test.vacant(56));
    calls = 0;
    const auto miss = execute(path,board,0,[](int,int,int,int){++calls;return 0;});
    assert(calls == 4 && !miss.interrupted && miss.ap == 6 && miss.fatigue == 12);
    assert(board.positions[0] == 57 && board.vacant(55) && board.vacant(56));
}

int active() { return int(readGame(GAME,0,ACTIVE)); }
void replay() {
    start(42,TACTICAL);
    assert(active() == 0 && previewPath(0,44));
    assert(routeInfo(0,PATH_AP) == 8 && routeInfo(0,PATH_FATIGUE) == 16);
    assert(act(MOVE,0,44,0) && readGame(UNIT,0,CELL) == 44);
    assert(readGame(LOG,0,EVENT) == MOVED && readGame(LOG,0,VALUE) == 8);
    checkpoint("approach",42);
    assert(previewPath(0,21) && routeInfo(0,PATH_AP) == 6 && routeInfo(0,PATH_THREATS) == 1);
    assert(reactionRisk() == 70);
    assert(act(MOVE,0,21,0));
    assert(readGame(LOG,0,EVENT) == INTERRUPTED && readGame(LOG,0,TARGET) == 35);
    assert(readGame(LOG,0,VALUE) == 6 && readGame(LOG,0,EXTRA) == 16);
    assert(readGame(UNIT,0,AP) == 3 && readGame(UNIT,0,FATIGUE) == 23);
    assert(readGame(ACTION,0,EVENT) == REACTED && readGame(ACTION,0,ACTOR) == 15);
    assert(readGame(ACTION,0,HIT_ROLL) == 26 && readGame(ACTION,0,DEFENDER_FATIGUE) == 5);
    assert(readGame(UNIT,0,HP) == 59 && readGame(UNIT,0,BODY_ARMOR) == 65);
    assert(act(MOVE,0,21,0) && readGame(LOG,0,VALUE) == 3);
    assert(readGame(UNIT,0,CELL) == 35 && readGame(UNIT,0,AP) == 0);
    savePtr();
    assert(restore(saveSize()));
    auto* out = std::fopen("build/movement.snapshot","wb");
    assert(out && std::fwrite(savePtr(),saveSize(),1,out) == 1 && !std::fclose(out));
}
} // namespace

int main() {
    terrain();
    detours();
    reactions();
    replay();
    std::puts("Movement C++: B2 costs, limits, detours, control, interrupted attempts and replay OK");
}

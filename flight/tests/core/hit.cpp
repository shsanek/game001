#include "legacy.h"
#include "combat.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

namespace {
void numbers() {
    using namespace hit;
    const auto normal = check({70,0},{},false,true,2,0,1,CLEAR_LINE);
    assert(normal.accepts(75) && !normal.accepts(76) && normal.surround == 5);
    assert(check({70,0},{},true,true,6,0,1,CLEAR_LINE).probability() == 70);
    assert(check({80,0,false,true},{},true,true,0,0,2,PARTIAL_LINE).probability() == 40);
    assert(check({80,0},{},true,true,0,0,2,BLOCKED_LINE).probability() == 0);
    const auto fractional = check({125,56},{},false,true,2,0,1,CLEAR_LINE);
    assert(fractional.defense == 50.5 && fractional.chance == 74.5);
    assert(fractional.accepts(74) && !fractional.accepts(75));
    const auto low = check({0,0},{},false,true,1,0,1,CLEAR_LINE);
    const auto high = check({120,0},{},false,true,1,0,1,CLEAR_LINE);
    assert(low.chance == 5 && high.chance == 95);
    const auto beginner = check({120,0,true},{},false,true,1,0,1,CLEAR_LINE);
    const auto enemy = check({0,0,true},{},false,false,1,0,1,CLEAR_LINE);
    assert(beginner.probability() == 100 && beginner.accepts(100) && beginner.chance == high.chance);
    assert(enemy.probability() == 0 && !enemy.accepts(1) && enemy.chance == low.chance);
    assert(check({70,0},action(true),true,true,0,2,4,CLEAR_LINE).chance == 68);
    assert(check({70,0},action(true),true,true,0,-2,4,CLEAR_LINE).chance == 38);
    assert(check({70,0},{0,0,0,0,3},true,true,0,0,4,CLEAR_LINE).chance == 79);
    const auto lucky = check({50,0,false,false,true},{},true,true,0,0,4,CLEAR_LINE);
    assert(lucky.probability() == 25);
    int first, second, i = 0;
    auto die = [&](int n){assert(n == 100); return i++ ? 51 : 50;};
    assert(!lucky.test(die,first,second) && i == 2 && first == 50 && second == 51);
    assert(!lucky.test(die,first,second) && i == 3 && first == 51 && second == 0);
}

void lines() {
    field::Board b{};
    for (auto& cell : b.positions) cell = -1;
    b.positions[0] = 54;
    b.positions[12] = 58;
    b.positions[1] = 55;
    b.positions[2] = 56;
    assert(b.rebuild());
    auto p = [&]{return hit::preview(b,0,b.positions[12],4,15);};
    assert(p().cover.count == 2 && p().read(b,PASS_CHANCE) == 25);
    assert(b.line(54,58) == CLEAR_LINE); // sight ignores intervening units
    b.positions[2] = -1;
    b.positions[12] = 56;
    assert(b.rebuild() && !p().cover.count); // 2 cells, intervening ally
    b.positions[1] = -1;
    b.tiles[55].cover = LOW_COVER;
    assert(b.rebuild() && p().cover.count == 1 && p().cover.obstacles[0] == 55);
    b.tiles[55].cover = HIGH_COVER;
    assert(p().reason == OBSCURED && !p().read(b,PROBABILITY));
    b.tiles[55].cover = OPEN;
    b.positions[13] = 55;
    assert(b.rebuild() && p().reason == ENGAGED);
    b.positions[13] = -1;
    b.positions[12] = 55;
    b.positions[1] = 56;
    assert(b.rebuild() && p().read(b,ACTION_TYPE) == CONTACT && p().read(b,ADJACENT) == 2);
    assert(p().read(b,PROBABILITY) == 85);
    assert(hit::preview(b,0,55,3,10).reason == NO_AP);
    assert(hit::preview(b,0,55,4,9).reason == TIRED);
    b.tiles[56].level = 2;
    assert(p().read(b,ADJACENT) == 1);
    b.tiles[56].level = 0;
    b.positions[1] = -1;
    b.positions[11] = 56;
    assert(b.rebuild() && p().read(b,ADJACENT) == 1);
    assert(hit::preview(b,11,55,9,60).reason == NO_CONTACT);
    b.positions[12] = 61;
    assert(b.rebuild() && p().reason == TOO_FAR);
    b.tiles[54].level = 1;
    assert(p().reason == READY && p().read(b,MAX_RANGE) == 7 && p().read(b,HEIGHT_BONUS) == 10);
}

using Bytes = std::vector<unsigned char>;
Bytes save() {
    auto ptr = savePtr();
    return {ptr,ptr+saveSize()};
}
bool load(Bytes bytes) {
    std::memcpy(savePtr(),bytes.data(),bytes.size());
    return restore(int(bytes.size()));
}
void sign(Bytes& bytes) {
    unsigned hash = 2166136261u;
    for (unsigned i = 0; i < bytes.size()-4; ++i) hash = (hash ^ bytes[i])*16777619u;
    for (int i = 0; i < 4; ++i) bytes[bytes.size()-4+i] = (hash >> (8*i)) & 255;
}
void replay() {
    start(42,TACTICAL);
    assert(!previewAttack(0,62) && actionInfo(REASON) == TOO_FAR);
    const auto initial = save();
    Bytes legacy = initial;
    legacy.resize(4 * (7 + 4*64 + 1 + field::units + 2 + 4*field::units + 1));
    legacy[4] = 5;
    sign(legacy);
    assert(load(legacy) && save() == initial);
    for (int cell : {-1,54,55,57,62,117}) assert(!act(ATTACK,0,cell,0));
    assert(!act(ATTACK,1,62,0) && !act(ATTACK,12,54,0) && save() == initial);
    checkpoint("approach",42);
    const auto aimed = save();
    assert(previewAttack(0,63) && actionInfo(PROBABILITY) == 18);
    assert(previewAttack(0,62) && actionInfo(PROBABILITY) == 76 && save() == aimed);
    assert(act(ATTACK,0,63,0));
    assert(readGame(ACTION,0,VICTIM) == 12 && readGame(ACTION,0,AIM_CELL) == 63);
    assert(readGame(ACTION,0,CHANCE) == 61 && readGame(ACTION,0,PROBABILITY) == 18);
    assert(readGame(ACTION,0,HIT_ROLL) == 67 && !readGame(ACTION,0,HIT));
    assert(readGame(DAMAGE,0,HP_LOST) == -1 && load(save()));
    assert(act(ATTACK,0,62,0));
    assert(readGame(ACTION,0,HIT) && readGame(ACTION,0,HIT_ROLL) == 41);
    const auto result = save();
    assert(!act(ATTACK,0,62,0) && save() == result);
    assert(load(aimed) && act(ATTACK,0,63,0) && act(ATTACK,0,62,0) && save() == result);
    auto invalid = result;
    invalid[legacy.size()+3*4*field::units+12*4] = 120; // impossible roll
    sign(invalid);
    assert(!load(invalid) && save() == result);
    auto file = std::fopen("build/hit.snapshot","wb");
    assert(file && std::fwrite(result.data(),result.size(),1,file) == 1 && !std::fclose(file));
}
}

int main() {
    numbers();
    lines();
    replay();
    std::puts("B3 C++: threshold, modifiers, cover, reactions, redirection and v5 migration OK");
}

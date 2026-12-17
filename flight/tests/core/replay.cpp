#include "api.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <limits>
#include <vector>

using Snapshot = std::vector<unsigned char>;

static Snapshot snapshot() {
    auto first = savePtr();
    return {first, first + saveSize()};
}

static bool load(const Snapshot &data) {
    assert(data.size() <= static_cast<unsigned>(saveCapacity()));
    std::memcpy(savePtr(), data.data(), data.size());
    return restore(int(data.size())) == 1;
}

// Construct a correctly checksummed but semantically invalid snapshot.
static Snapshot changeWord(Snapshot bytes, unsigned index, unsigned value) {
    for (unsigned i = 0; i < 4; ++i) bytes[index * 4 + i] = (value >> (8 * i)) & 255;
    unsigned checksum = 2166136261u;
    for (unsigned i = 0; i < bytes.size() - 4; ++i) checksum = (checksum ^ bytes[i]) * 16777619u;
    for (unsigned i = 0; i < 4; ++i) bytes[bytes.size() - 4 + i] = (checksum >> (8 * i)) & 255;
    return bytes;
}

static double game(int key) { return readGame(GAME, 0, key); }

static void checkSelection() {
    assert(!act(SELECT, 0, 0, 0));
    start(42, DRILL);
    assert(game(SEED) == 42 && game(SELECTED) == 1);
    assert(game(TILES) == 3 && game(RECORDS) == 1 && game(REVISION) == 0);
    assert(readGame(LOG, 0, EVENT) == STARTED);
    assert(readGame(LOG, 0, TARGET) == 1);
    assert(readGame(LOG, 0, VALUE) == 0);
    for (int i = 0; i < 3; ++i)
        assert(pick(readGame(TILE, i, X), readGame(TILE, i, Z)) == i);
    assert(pick(-3.001, 1) == 0);
    assert(pick(-3.0, 1) == -1);
    assert(pick(0, std::numeric_limits<double>::quiet_NaN()) == -1);
    assert(pick(99, 99) == -1);
    const auto initial = snapshot();
    start(77, -1);
    assert(!act(SELECT, 1, 0, 0));  // same point
    assert(!act(SELECT, -1, 0, 0));
    assert(!act(SELECT, 3, 0, 0));
    assert(!act(SELECT, 2, 1, 0));
    assert(!act(SELECT, 2, 0, -1));
    assert(!act(1234, 2, 0, 0));
    assert(readGame(LOG, 1, EVENT) == -1);
    assert(readGame(TILE, -1, Z) == -1);
    assert(readGame(122, 0, 0) == -1);
    assert(readGame(GAME, 0, -1) == -1);
    assert(initial == snapshot());

    constexpr int route[] = {0, 2, 1, 0, 1, 2};
    constexpr int values[] = {26, 71, 67, 41, 8, 18};
    Snapshot midway;
    for (int i = 0; i < 6; ++i) {
        assert(act(SELECT, route[i], 0, 0));
        assert(game(REVISION) == i + 1);
        assert(game(SELECTED) == route[i]);
        assert(readGame(LOG, 0, TARGET) == route[i]);
        assert(readGame(LOG, 0, EVENT) == SELECTED_CELL);
        assert(readGame(LOG, 0, VALUE) == values[i]);
        if (i == 2) midway = snapshot();
    }
    const auto final = snapshot();
    assert(load(midway));
    for (int i = 3; i < 6; ++i) assert(act(SELECT, route[i], 0, 0));
    assert(snapshot() == final);
    start(42, DRILL);
    for (int id : route) assert(act(SELECT, id, 0, 0));
    assert(snapshot() == final);
    assert(!restore(saveSize() - 1) && !restore(saveSize() + 1));
    auto damaged = midway;
    damaged[14] ^= 1;
    assert(!load(damaged));
    assert(!load(changeWord(midway, 0, 0)));     // signature
    assert(!load(changeWord(midway, 1, 99)));    // version
    assert(!load(changeWord(midway, 5, 3)));     // invalid selected point
    assert(!load(changeWord(midway, 6, 65)));    // invalid log count
    assert(!load(changeWord(midway, 7, 100)));   // stale record
    assert(snapshot() == final);
}

static Snapshot longRoute(unsigned seed) {
    start(seed, DRILL);
    for (int i = 0; i < 1000; ++i) assert(act(SELECT, i % 3, 0, 0));
    assert(game(REVISION) == 1000 && game(RECORDS) == 64);
    assert(readGame(LOG, 64, EVENT) == -1);
    for (int age = 0; age < 64; ++age) {
        assert(readGame(LOG, age, SEQUENCE) == 1000 - age);
        assert(readGame(LOG, age, TARGET) == (999 - age) % 3);
        double value = readGame(LOG, age, VALUE);
        assert(value >= 1 && value <= 100);
    }
    return snapshot();
}

void checkField();

static void writeSnapshot(const Snapshot &data, const char *path) {
    auto output = std::fopen(path, "wb");
    assert(output);
    assert(std::fwrite(data.data(), 1, data.size(), output) == data.size());
    assert(std::fclose(output) == 0);
}

static Snapshot fieldRoute() {
    start(42, TACTICAL);
    const auto initial = snapshot();
    assert(!act(SELECT_UNIT, -1, 0, 0) && !act(SELECT_UNIT, 12, 0, 0));
    assert(!act(SELECT, 54, 0, 0) && !act(SELECT, 117, 0, 0));
    assert(!act(SELECT, 55, 1, 0) && !act(COURSE, 1, 2, 0));
    assert(initial == snapshot());
    for (int i = 1; i <= 12; ++i) {
        const int unit = i % 12;
        assert(act(SELECT_UNIT, unit, 0, 0));
        assert(game(FOCUS) == unit && game(SELECTED) == readGame(UNIT, unit, CELL));
        assert(readGame(LOG, 0, ACTOR) == unit && readGame(LOG, 0, TARGET) == game(SELECTED));
        assert(!act(SELECT, int(game(SELECTED)), 0, 0));
    }
    assert(act(SELECT, 62, 0, 0) && game(FOCUS) == 0);
    assert(act(SELECT, 55, 0, 0) && game(FOCUS) == 0);
    assert(act(SELECT, 53, 0, 0) && game(FOCUS) == 1);
    const auto tactical = snapshot();
    start(17, ORBIT);
    assert(act(COURSE, 4000, -1000, 0));
    assert(act(ADVANCE, 5, 0, 0));
    const auto orbit = snapshot();
    assert(orbit != tactical && hexAt(0, 0) == -1 && sight(0, 1) == -1);
    assert(load(tactical) && snapshot() == tactical && game(SCENARIO) == TACTICAL);
    assert(load(orbit) && snapshot() == orbit && game(SCENARIO) == ORBIT);
    // v3 prefix has 7 header words, 64 four-word records, then focus and cells.
    constexpr int focus = 7 + 4 * 64;
    assert(!load(changeWord(tactical, focus, 12)));
    assert(!load(changeWord(tactical, focus + 1, 53))); // occupied
    assert(!load(changeWord(tactical, focus + 1, 57))); // cover
    assert(!load(changeWord(tactical, focus + 1, 117))); // outside
    assert(!load(changeWord(tactical, 3, 0))); // selection consumed RNG
    assert(!load(changeWord(tactical, 1, 2))); // unrelated version
    assert(snapshot() == orbit);
    auto legacy = tactical;
    legacy.resize((focus + 1 + 18 + 1) * 4);
    assert(load(changeWord(legacy, 1, 3)));
    assert(game(ROUND) == 1 && game(ACTIVE) == 0 && snapshot() == tactical);
    start(0, DRILL);
    assert(load(tactical) && snapshot() == tactical);
    for (int i = 0; i < 1000; ++i)
        assert(act(SELECT, (i * 13 + i / 9) % 117, 0, 0));
    const auto result = snapshot();
    assert(game(RECORDS) == 64 && game(REVISION) == 1015);
    assert(load(result) && result == snapshot());
    return result;
}

static double unit(int id, int key) { return readGame(UNIT, id, key); }
static int actor() { return int(game(ACTIVE)); }
static int queued(int index) { return int(readGame(QUEUE, index, ACTOR)); }
static void checkQueue() {
    bool seen[18]{};
    if (game(OUTCOME)) {
        assert(actor() == -1 && game(QUEUE_SIZE) == 0);
        const auto data = snapshot();
        assert(load(data) && snapshot() == data);
        return;
    }
    assert(actor() == queued(0) && actor() >= 0 && actor() < 18);
    assert(game(QUEUE_SIZE) > 0 && game(QUEUE_SIZE) <= 18);
    bool deferred = false;
    for (int i = 0; i < game(QUEUE_SIZE); ++i) {
        int id = queued(i);
        assert(id >= 0 && id < 18 && !seen[id] && !unit(id, FINISHED));
        if (unit(id, HAS_WAITED)) deferred = true;
        else if (unit(id,MORALE) != FLEEING) assert(!deferred);
        seen[id] = true;
    }
    for (int id = 0; id < 18; ++id) assert(unit(id, FINISHED) == !seen[id]);
    assert(queued(-1) == -1 && queued(int(game(QUEUE_SIZE))) == -1);
    const auto data = snapshot();
    assert(load(data) && snapshot() == data);
}

static void playAutomatic() {
    int commands = 0;
    while (game(AUTOMATIC)) {
        assert(++commands < 1000 && act(AUTO_STEP,actor(),0,0));
        checkQueue();
    }
}

static void endOthers() {
    for (int id = 1; id < 12; ++id) {
        assert(actor() == id);
        assert(act(END_TURN, id, 0, 0));
        playAutomatic();
        checkQueue();
    }
    assert(actor() == 0);
}

static Snapshot checkTurns() {
    start(17, DRILL);
    assert(game(ACTIVE) == -1 && game(ROUND) == -1 && queued(0) == -1);
    assert(!act(WAIT, 0, 0, 0) && !act(END_TURN, 0, 0, 0));
    start(42, TACTICAL);
    assert(game(ROUND) == 1 && game(QUEUE_SIZE) == 18 && game(CAN_WAIT));
    checkQueue();
    for (int i = 0; i < 18; ++i) {
        int id = queued(i);
        assert(unit(id, AP) == 9 && unit(id, MAX_AP) == 9 && unit(id, FATIGUE) == 0);
        assert(unit(id, INITIATIVE) == 80-i && unit(id, ORDER_INITIATIVE) == 80-i);
        assert(unit(id, BASE_INITIATIVE)-unit(id, LOAD) == 80-i);
    }
    // Inspection cannot grant a turn or authorize acting for another suit.
    assert(act(SELECT_UNIT, 2, 0, 0) && actor() == 0);
    const auto inspection = snapshot();
    assert(!act(WAIT, 2, 0, 0) && !act(END_TURN, 2, 0, 0));
    assert(!act(WAIT, 0, 1, 0) && !act(END_TURN, 0, 0, 1));
    assert(!act(MOVE, 2, 55, 0) && snapshot() == inspection);
    assert(act(WAIT, 0, 0, 0) && readGame(LOG, 0, EVENT) == WAITED);
    assert(readGame(LOG, 0, ACTOR) == 0 && game(FOCUS) == 1 && queued(17) == 0);
    endOthers();
    assert(!game(CAN_WAIT) && !act(WAIT, 0, 0, 0));
    assert(act(END_TURN, 0, 0, 0) && game(ROUND) == 2 && actor() == 1);
    assert(unit(0, INITIATIVE) == 80 && unit(0, ORDER_INITIATIVE) == 60);
    assert(!unit(0, HAS_WAITED) && queued(11) == 0);
    endOthers();
    assert(act(END_TURN, 0, 0, 0));
    playAutomatic();
    assert(game(ROUND) == 3);
    assert(unit(0, ORDER_INITIATIVE) == 80 - unit(0,FATIGUE));

    start(42, TACTICAL);
    assert(act(MOVE, 0, 82, 0) && !unit(0, AP) && !game(CAN_WAIT));
    assert(!act(WAIT, 0, 0, 0));
    checkQueue();
    start(42, TACTICAL);
    assert(act(MOVE, 0, 55, 0) && unit(0, INITIATIVE) == 76 && actor() == 0);
    for (int id = 0; id < 12; ++id) {
        assert(act(END_TURN, id, 0, 0));
        playAutomatic();
    }
    assert(game(ROUND) == 2 && unit(0, ORDER_INITIATIVE) == unit(3, ORDER_INITIATIVE));
    assert(queued(2) == 0 && queued(3) == 3);  // deterministic fixture tie

    start(42, TACTICAL);
    assert(act(MOVE, 0, 44, 0));
    assert(unit(0, AP) == 1 && unit(0, FATIGUE) == 16);
    assert(unit(0, INITIATIVE) == 64 && unit(0, ORDER_INITIATIVE) == 80);
    assert(act(WAIT, 0, 0, 0));
    const auto pending = snapshot();
    constexpr int turns = 7 + 4 * 64 + 1 + 18;
    assert(!load(changeWord(pending, turns, 0))); // missing round
    assert(!load(changeWord(pending, turns + 1, 100))); // bad cursor
    assert(!load(changeWord(pending, turns + 2, 10))); // AP
    assert(!load(changeWord(pending, turns + 3, 10000))); // fatigue
    assert(!load(changeWord(pending, turns + 4, 321))); // first score
    assert(!load(changeWord(pending, turns + 5, 0))); // AP on a finished actor
    assert(!load(changeWord(pending, turns + 9, 1))); // active actor deferred twice
    assert(snapshot() == pending);
    start(1, ORBIT);
    assert(load(pending) && snapshot() == pending);
    endOthers();
    const double fatigue = unit(0,FATIGUE);
    assert(unit(0,AP) == 1 && fatigue >= 16); // incoming hits can raise fatigue
    assert(!game(CAN_WAIT) && !act(WAIT,0,0,0));
    assert(act(END_TURN,0,0,0) && game(ROUND) == 2);
    assert(unit(0,ORDER_INITIATIVE) == (80-fatigue)*.75 && unit(0,FATIGUE) == fatigue);
    for (int step = 0; step < 500; ++step) {
        if (game(OUTCOME)) start(42,TACTICAL);
        assert(act(game(AUTOMATIC) ? AUTO_STEP : game(CAN_WAIT) ? WAIT : END_TURN, actor(), 0, 0));
        checkQueue();
    }
    return snapshot();
}

int main(int argc, char **argv) {
    assert(argc == 3);
    checkSelection();
    const auto first = longRoute(0);
    assert(first == longRoute(0));
    assert(first != longRoute(~0u));
    assert(load(first));
    assert(snapshot() == first);
    writeSnapshot(first, argv[1]);
    std::printf("C++17: commands, journal wrap, seed, replay and snapshot integrity OK (%d bytes)\n", saveSize());
    checkField();
    const auto field = fieldRoute();
    assert(field == fieldRoute());
    writeSnapshot(field, argv[2]);
    std::printf("C++17: grid, visibility, contacts, occupancy, 120 camera angles and mixed saves OK (%d bytes)\n", saveSize());
    writeSnapshot(checkTurns(), "build/turns.snapshot");
    std::puts("C++17: wait, initiative 80 -> 60, deferred costs, fatigue, queue, v3 migration and replay OK");
}

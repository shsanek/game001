#pragma once
#include "field.h"

namespace movement {
using field::Board;

// B2. Price the *destination*, including a change of level in either
// direction. The three stage 02 surfaces stand for plain, forest and
// deep water in the movement table. See progress-03B.md for sources.
struct Cost {
    int ap, fatigue, threats;
    Cost operator+(Cost next) const {
        return {ap+next.ap, fatigue+next.fatigue, threats+next.threats};
    }
};

inline Cost price(const Board& board, int from, int to, int threats, int actor = -1) {
    constexpr Cost surfaces[] = {{2,4,0}, {3,6,0}, {4,14,0}};
    const auto& tile = board.tiles[to];
    const int change = board.tiles[from].level != tile.level;
    const int extra = actor < 0 ? 0 : board.injuries[actor].extraMove();
    if (actor >= 0 && board.profiles[actor].perks.has(PERK_PATH)) {
        const Cost base = surfaces[tile.terrain];
        return {extra + (base.ap > 2 ? base.ap-1 : 2), base.fatigue/2 + 4*change, threats};
    }
    return surfaces[tile.terrain] + Cost{change+extra, 4*change, threats};
}

// Equipment and morale determine control on the current board.
// Callers can supply additional temporary restrictions.
using Controls = bool (*)(int unit);
inline bool dockControl(int) { return true; }

// Every departure from a controlled cell counts, even when the next
// cell is also controlled by the same opponent. Entering it is free of
// reactions. Scanning directions 0..5 makes the order deterministic.
inline int controllers(const Board& board, int actor, int from, Controls controls,
                       int* ids = nullptr) {
    if(board.parley)return 0;
    int count = 0;
    for (int d = 0; d < board.edges(); ++d) {
        const int cell = board.adjacent(from, d);
        if (!board.inContact(from, cell)) continue;
        const int unit = board.tiles[cell].occupant;
        if (unit < 0 || (unit < field::crew) == (actor < field::crew) || !controls(unit) ||
            (board.noContact & (1u<<unit)) || board.spirit[unit] == FLEEING)
            continue;
        if (ids) ids[count] = unit;
        ++count;
    }
    return count;
}

// Even if every adjacent cell is occupied, the turn can continue
// when both halves of a pass fit in the remaining budget.
inline bool canWalk(const Board& b,int actor,int ap,int fatigue) {
    const int from=b.positions[actor];
    const auto fits=[&](Cost c){return c.ap<=ap && c.fatigue<=fatigue;};
    for (int d=0;d<b.edges();++d) {
        const int via=b.adjacent(from,d);
        if (!b.walkEdge(actor,from,via)) continue;
        const Cost cost=price(b,from,via,0,actor);
        if (!fits(cost)) continue;
        if (b.vacant(via)) return true;
        for (int e=0;e<b.edges();++e) {
            const int to=b.adjacent(via,e);
            if (b.walkEdge(actor,via,to) && fits(cost+price(b,via,to,0,actor))) return true;
        }
    }
    return false;
}

struct Path {
    int steps;
    int cells[field::capacity]; // 0 is the origin
    Cost costs[field::capacity]; // 0 holds totals, others the incoming step
    int destinationControl;
    bool affordable;

    int info(int step, int key) const {
        if (step < 0 || step > steps) return -1;
        switch (key) {
            case PATH_STEPS: return steps;
            case PATH_CELL: return steps ? cells[step] : -1;
            case PATH_AP: return costs[step].ap;
            case PATH_FATIGUE: return costs[step].fatigue;
            case PATH_THREATS: return costs[step].threats;
            case PATH_CONTROL:
                // Leaving this cell would expose the next step. For the
                // route summary report exposure at the destination.
                return step > 0 && step < steps ? costs[step+1].threats : destinationControl;
        }
        return -1;
    }
};

namespace detail {
// Keep over-budget routes so the UI can explain their actual cost.
inline bool cheaper(Cost a, Cost b) {
    if (a.ap != b.ap) return a.ap < b.ap;
    if (a.threats != b.threats) return a.threats < b.threats;
    return a.fatigue < b.fatigue;
}

// A single Dijkstra tree serves all destinations considered by a unit.
// Each hex occupies at most one place in the heap. The final tie-break is
// the lowest id, the same as the old linear scan on the small board.
struct Routes {
    struct Node { Cost cost; int parent, slot; };
    Node nodes[field::capacity];
    int heap[field::capacity], size = 0;
    bool before(int a, int b) const {
        const auto first = nodes[a].cost, second = nodes[b].cost;
        return cheaper(first,second) || (a < b && !cheaper(second,first));
    }
    void place(int slot, int id) {
        heap[slot] = id;
        nodes[id].slot = slot;
    }
    void improve(int id, Cost cost, int parent) {
        auto& node = nodes[id];
        int i = node.parent < 0 ? size++ : node.slot;
        node.cost = cost;
        node.parent = parent;
        while (i && before(id,heap[(i-1)/2])) {
            place(i,heap[(i-1)/2]);
            i = (i-1)/2;
        }
        place(i,id);
    }
    int pop() {
        const int id = heap[0], last = heap[--size];
        nodes[id].slot = -1;
        if (size) {
            int i = 0;
            while (2*i+1 < size) {
                int child = 2*i+1;
                if (child+1 < size && before(heap[child+1],heap[child])) ++child;
                if (!before(heap[child],last)) break;
                place(i,heap[child]);
                i = child;
            }
            place(i,last);
        }
        return id;
    }
    Routes(const Board& board, int actor, Controls controls = dockControl, int dest = -1, bool passAllies = true) {
        for (int i=0; i<board.cells; ++i) nodes[i].parent = -1;
        const int start = board.positions[actor];
        improve(start,{},start);
        while (size) {
            const int from = pop();
            if (from == dest) return;
            const int threats = controllers(board,actor,from,controls);
            for (int d=0; d<board.edges(); ++d) {
                const int to = board.adjacent(from,d);
                if (!board.walkEdge(actor,from,to) || (!passAllies && !board.vacant(to))) continue;
                const auto& node = nodes[to];
                if (node.parent >= 0 && node.slot < 0) continue;
                const Cost cost = nodes[from].cost + price(board,from,to,threats,actor);
                if (node.parent < 0 || cheaper(cost,node.cost)) improve(to,cost,from);
            }
        }
    }
    bool trace(Path& path, int dest) const {
        if (nodes[dest].parent < 0) return false;
        int at = dest;
        while (nodes[at].parent != at) {
            ++path.steps;
            at = nodes[at].parent;
        }
        path.cells[0] = at;
        path.costs[0] = nodes[dest].cost;
        at = dest;
        for (int i=path.steps; i>0; --i) {
            path.cells[i] = at;
            const int from = nodes[at].parent;
            const auto curr = nodes[at].cost, prev = nodes[from].cost;
            path.costs[i] = {curr.ap-prev.ap,curr.fatigue-prev.fatigue,curr.threats-prev.threats};
            at = from;
        }
        return true;
    }
};

// The AP-optimal path may be exhausting or expose someone to a reaction.
// Search the feasible alternatives only then. Nine AP allow at most four
// steps. A single cheapest prefix per cell would lose low-fatigue detours.
struct Alternatives {
    const Board& board;
    int actor, dest, ap, fatigue;
    Controls controls;
    Path& best;
    bool seen[field::capacity];
    Path candidate;

    void search(int depth, Cost sum) {
        const int from = candidate.cells[depth];
        if (sum.ap + 2*board.distance(from, dest) > ap || sum.fatigue > fatigue) return;
        if (best.affordable && sum.threats > best.costs[0].threats) return;
        if (from == dest) {
            if (!best.affordable || sum.threats < best.costs[0].threats || cheaper(sum, best.costs[0])) {
                candidate.costs[0] = sum;
                candidate.steps = depth;
                candidate.affordable = true;
                best = candidate;
            }
            return;
        }
        seen[from] = true;
        const int threats = controllers(board, actor, from, controls);
        for (int d = 0; d < board.edges(); ++d) {
            const int to = board.adjacent(from, d);
            if (!board.walkEdge(actor,from,to) || seen[to]) continue;
            candidate.cells[depth+1] = to;
            candidate.costs[depth+1] = price(board, from, to, threats, actor);
            search(depth+1, sum + candidate.costs[depth+1]);
        }
        seen[from] = false;
    }
};
} // namespace detail

inline bool preview(Path& path, const Board& board, int actor, int destination,
                    int ap, int fatigueLeft, Controls controls = dockControl,
                    const detail::Routes* routes = nullptr) {
    path.steps = path.destinationControl = 0;
    path.costs[0] = {};
    path.affordable = false;
    if (actor>=board.extent || !field::validUnit(actor) || !board.vacant(destination) ||
        !board.validCell(board.positions[actor]) || !controls) return false;
    if (routes) {
        if (!routes->trace(path,destination)) return false;
    } else if (!detail::Routes(board,actor,controls,destination).trace(path,destination)) return false;
    const bool enoughAP = path.costs[0].ap <= ap;
    path.affordable = enoughAP && path.costs[0].fatigue <= fatigueLeft;
    if (enoughAP && (!path.affordable || path.costs[0].threats)) {
        detail::Alternatives options{board, actor, destination, ap, fatigueLeft, controls, path, {}, {}};
        options.candidate.cells[0] = board.positions[actor];
        options.search(0, {});
    }
    path.destinationControl = controllers(board, actor, destination, controls);
    return path.affordable;
}

struct Result { int ap, fatigue; bool interrupted; };
// The simulation supplies a resolver and pays per step. A reaction can use
// up fatigue needed for a later step. Tests can pass neither callback.
using Reaction = int (*)(int controller, int mover, int from, int to);
using Spend = bool (*)(int mover, int ap, int fatigue);

inline Result execute(const Path& path, Board& board, int actor, Reaction react,
                      Controls controls = dockControl, Spend spend = nullptr,
                      bool (*arrive)(int) = nullptr) {
    Result result{};
    if (!path.affordable || actor>=board.extent || !field::validUnit(actor) || !controls) return result;
    int stop=path.cells[0];
    for (int i = 1; i <= path.steps; ++i) {
        const int from=path.cells[i-1], to=path.cells[i];
        // Recheck the real map, including a possibly concealed blocker
        // on the exit. Keep the mover on the last free hex if anything
        // prevents completing the passage, including a miss causing fatigue.
        const bool passing=!board.vacant(to);
        if (board.positions[actor]!=stop ||
            !board.walkEdge(actor,from,to) ||
            (passing && (i==path.steps || !board.vacant(path.cells[i+1]) ||
                         !board.walkEdge(actor,to,path.cells[i+1])))) {
            result.interrupted = true;
            break;
        }
        int ids[field::maxContacts];
        const int count = controllers(board, actor, from, controls, ids);
        if ((count && !react) || (spend && !spend(actor,path.costs[i].ap,path.costs[i].fatigue)))
            return {result.ap, result.fatigue, true};
        for (int j = 0; j < count; ++j) {
            if (react(ids[j], actor, from, to)) result.interrupted = true;
        }
        // A confirmed interception still costs the attempted step, but
        // does not change occupancy and cannot charge a later step.
        result.ap += path.costs[i].ap;
        result.fatigue += path.costs[i].fatigue;
        if (result.interrupted) break;
        if (passing) continue;
        const int via=from==stop ? -1 : from;
        if (!board.step(actor,to,via) || (arrive && !arrive(actor))) {
            result.interrupted = true;
            break;
        }
        stop=to;
    }
    return result;
}
} // namespace movement

#pragma once
#include "movement.h"
#include "turns.h"

namespace retreat {
inline int destination(const field::Board& b, const turns::Schedule& s) {
    // All unoccupied exits are eligible. Minimize interception opportunities,
    // then action cost. The next command never relies on an earlier route.
    const int actor = s.active();
    if (actor < 0 || !s.people[actor].ap || !s.availableFatigue()) return -1;
    movement::Path path{};
    movement::Cost best{};
    int dest = -1;
    const movement::detail::Routes routes(b,actor);
    for (int cell = 0; cell < b.cells; ++cell) {
        if (!b.perimeter(cell) || !b.vacant(cell)) continue;
        movement::preview(path,b,actor,cell,s.people[actor].ap,s.availableFatigue(),movement::dockControl,&routes);
        if (!path.steps) continue;
        const auto cost = path.costs[0];
        if (dest >= 0 && (cost.threats > best.threats ||
            (cost.threats == best.threats && !movement::detail::cheaper(cost,best)))) continue;
        int target = -1;
        movement::Cost spent{};
        for (int i = 1; i <= path.steps; ++i) {
            spent = spent + path.costs[i];
            if (spent.ap > s.people[actor].ap || spent.fatigue > s.availableFatigue()) break;
            if (!b.vacant(path.cells[i])) continue;
            target = path.cells[i];
            if (b.perimeter(target)) break;
        }
        if (target < 0) continue;
        best = cost;
        dest = target;
    }
    return dest;
}
} // namespace retreat

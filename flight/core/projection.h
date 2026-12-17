#pragma once
#include "field.h"

namespace field {
// The same yaw approximation and projection constants as view/geometry.inc.
// Its approximate sine/cosine pair need not have unit length, so the inverse
// divides by the actual determinant. Inputs and outputs are in CSS pixels.
constexpr float pi = 3.14159265358979323846f;
inline float sine(float a) {
    a -= int(a / (pi * 2)) * (pi * 2);
    if (a > pi) a -= pi * 2;
    if (a < -pi) a += pi * 2;
    float t = a * (1.27323954f - .405284735f * __builtin_fabsf(a));
    return t * (.775f + .225f * __builtin_fabsf(t));
}

constexpr double edge = sqrt3 * .5;
constexpr double epsilon = 1e-8;
inline int mapPick(const Grid& grid, double wx, double wz) {
    for (int id = 0; id < grid.cells; ++id) {
        const double dx = __builtin_fabs(wx - grid.x(id)), dz = __builtin_fabs(wz - grid.z(id));
        if (dx <= edge + epsilon && dx / sqrt3 + dz <= 1 + epsilon) return id;
    }
    return -1;
}

struct Ray {
    // At elevation h, (x,z) = origin + h * direction.
    double ox, oz, dx, dz;

    static bool clip(double origin, double speed, double radius, double &lo, double &hi) {
        if (__builtin_fabs(speed) < 1e-12) return __builtin_fabs(origin) <= radius;
        const double a = (-radius - origin) / speed, b = (radius - origin) / speed;
        const double entry = a < b ? a : b, exit = a < b ? b : a;
        if (lo < entry) lo = entry;
        if (hi > exit) hi = exit;
        return hi >= lo;
    }

    // Clip against opposite pairs of hex faces. Returns the nearest hit
    // including the vertical riser of a terrace, or -1 on a miss.
    double prism(const Grid& grid, int id, double radius, double bottom, double top) const {
        const double u = ox - grid.x(id), v = oz - grid.z(id);
        const double a = radius * edge + epsilon;
        if (!clip(u, dx, a, bottom, top) ||
            !clip(.5*u + edge*v, .5*dx + edge*dz, a, bottom, top) ||
            !clip(.5*u - edge*v, .5*dx - edge*dz, a, bottom, top)) return -1;
        return top;
    }
};

struct Camera {
    double width, height, cx, cz, scale, angle;
    static constexpr double horizon = .4875, tilt = .78f, lift = .626f;
    bool valid() const {
        return width > 0 && height > 0 && scale > 0 &&
            __builtin_isfinite(width) && __builtin_isfinite(height) &&
            __builtin_isfinite(scale) && __builtin_isfinite(cx) && __builtin_isfinite(cz) &&
            __builtin_fabs(angle) < 1e9;
    }
    double project(const Board &board, int id, int axis) const {
        if (!valid() || !board.validCell(id)) return -1;
        const double c = sine(float(angle) + pi*.5f), s = sine(float(angle));
        const double u = board.x(id) - cx, v = board.z(id) - cz;
        if (axis == X) return width*.5 + scale * (u*c - v*s);
        if (axis == Y) return height*horizon + scale * (
            (u*s + v*c)*tilt - board.tiles[id].level*levelHeight*lift);
        return -1;
    }
    int pick(const Board &board, double px, double py, bool objects, int floor=1) const {
        if (!valid() || !(px >= 0 && py >= 0 && px < width && py < height)) return -1;
        const double c = sine(float(angle) + pi*.5f), s = sine(float(angle));
        const double det = c*c + s*s;
        if (!(det > 0)) return -1;
        const double u = (px - width*.5) / scale;
        const double v = (py - height*horizon) / (scale*tilt);
        Ray ray{cx + (u*c + v*s)/det, cz + (v*c - u*s)/det,
                s*lift/(tilt*det), c*lift/(tilt*det)};
        if (!__builtin_isfinite(ray.ox) || !__builtin_isfinite(ray.oz)) return -1;

        int hit = -1;
        double nearest = -1;
        for (int id = 0; id < board.cells; ++id) {
            if (!board.selectable(id)) continue;
            if (board.tower() ? board.storey(id)!=floor : !floor && board.upper(id))continue;
            const Tile &tile = board.tiles[id];
            const double top = tile.level*levelHeight;
            double h = ray.prism(board,id, 1, board.upper(id) ? top-.14 : 0, top);
            if (objects) {
                if (tile.cover != OPEN) {
                    const double roof = top + levelHeight*(tile.cover == LOW_COVER ? 2 : 4);
                    const double rock = ray.prism(board,id, .42, top, roof);
                    if (rock > h) h = rock;
                } else if (tile.visible && tile.occupant >= 0) {
                    const double actor = ray.prism(board,id, .38, top, top + 1.30);
                    if (actor > h) h = actor;
                    // The taller pressure helmet tapers above the shoulders.
                    // Even uphill, leave the next cell's centre selectable:
                    // .20 + (1.56 + levelHeight) * lift / tilt < sqrt3.
                    const double helmet = ray.prism(board,id, .20, top + 1.30, top + 1.56);
                    if (helmet > h) h = helmet;
                }
            }
            // Elevation increases monotonically towards this camera. Ties on
            // shared horizontal edges go to the smaller cell id.
            if (h > nearest + epsilon) {
                nearest = h;
                hit = id;
            }
        }
        return hit;
    }
};
} // namespace field

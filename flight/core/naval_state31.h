#pragma once
#include "breaches31.h"

// A frozen orbital contact and a separate, optional campaign simulation.
// A drill can be started over a suspended campaign without replacing it.
namespace naval31 {
struct Contact {
    unsigned seed,serial;
    int enemy,defence,integrity;
    ship_power31::Rig rig;
};
constexpr int maxBytes=4096;
// Early v66 used fixed power priorities. Later v66 stored three
// distribution weights for each ship under the same version number.
enum class Layout { Fixed66, Grid66, Current };
int bytes(Layout layout=Layout::Current);
double range(unsigned seed);
bool begin(const Contact& contact);
int result();
void resume();
void clear();
int remaining();
const Breaches& impacts(int ship);
ship_power31::Rig fittings();
void save(unsigned char* dest,const Contact& contact);
// Validate the full state against the pending voyage before restoreBase
// can commit the crew, cargo or chart. Rejected imports leave both live.
bool stage(const unsigned char* src,const Contact& contact,Layout layout,const Breaches* impacts);
void commit();
}

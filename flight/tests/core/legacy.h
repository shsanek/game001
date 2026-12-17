#pragma once
#include "api.h"
#include <cassert>
#include <cstdio>

// See legacy.mjs for the exact sequence and reason these snapshots exist.
inline void checkpoint(const char *series, int index) {
    char name[64];
    std::snprintf(name,sizeof(name),"build/%s-%d.v6",series,index);
    auto *src = std::fopen(name,"rb");
    assert(src);
    const int size = int(std::fread(savePtr(),1,saveCapacity(),src));
    assert(!std::fclose(src) && restore(size));
}

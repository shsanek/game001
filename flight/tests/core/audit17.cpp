#include "api.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <vector>

// Optional native replay of the unmodified campaign in audit17.mjs.
int main(){
    auto file=std::fopen("build/audit17.trace","r");
    assert(file);
    int commands=0,snapshots=0,cmd,a,c;
    unsigned b;
    while(std::fscanf(file,"%d%d%u%d",&cmd,&a,&b,&c)==4){
        if(cmd==-3){
            const auto* p=savePtr();
            assert(a==saveSize());
            unsigned hash;
            std::memcpy(&hash,p+a-4,4);
            assert(hash==b);
            const std::vector<unsigned char> data(p,p+a);
            start(73,ORBIT);
            std::memcpy(savePtr(),data.data(),a);
            assert(restoreCampaign(a,GALAXY)==data[4]);
            assert(!std::memcmp(data.data(),savePtr(),a));
            ++snapshots;
        }else{
            assert(cmd==-2?startCampaign(a,int(b)):cmd==-1?voyageAuto():act(cmd,a,int(b),c));
            ++commands;
        }
    }
    assert(std::feof(file));
    std::fclose(file);
    assert(readGame(GAME,0,WORLD_DAY)==355 && readGame(GAME,0,ROSTER_COUNT)==27);
    std::printf("Audit17 C++ vs Wasm: %d commands, %d snapshots\n",commands,snapshots);
}

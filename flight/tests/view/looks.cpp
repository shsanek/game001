// c++ -std=c++17 -O1 -fsanitize=address,undefined -ffp-contract=off core/game.cpp view/view.cpp tests/view/looks.cpp -o build/looks-native
#include "../../core/api.h"
#include "../../view/view.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

using Bytes=std::vector<unsigned char>;
static Bytes save(){
    const auto *p=reinterpret_cast<const unsigned char *>(savePtr());
    return {p,p+saveSize()};
}
static Bytes geometry(int count){
    assert(count>opaqueCount()&&opaqueCount()>0&&count%3==0&&count<320000);
    const auto *v=mesh();
    for(int i=0;i<count;i++){
        assert(std::isfinite(v[i].x)&&std::isfinite(v[i].y));
        assert(v[i].z>=0&&v[i].z<=1);
    }
    const auto *p=reinterpret_cast<const unsigned char *>(v);
    return {p,p+sizeof(Vertex)*count};
}
int main(){
    int seen[ITEM_KIND_COUNT]{},total=0,peak=0,equipped=0;
    for(int seed=42;seed<170;seed++){
        start(seed,GALAXY);
        if(!act(SELECT,0,0,0)||!act(ADVANCE,250,0,0)||!act(PORT,1,0,0))continue;
        auto before=save();
        auto actual=geometry(drawPortrait(0,PERSON));
        assert(!drawFitting(-1,MARKET,SUPPLY_COUNT,MODULE));
        assert(!drawFitting(0,MARKET,SUPPLY_COUNT-1,MODULE));
        assert(!drawFitting(0,CARGO,-1,HELMET));
        for(int k=0;k<ITEM_KIND_COUNT;k++){
            const int offer=SUPPLY_COUNT+k;
            if(readGame(MARKET,offer,STOCK)<=0)continue;
            int slot=int(readGame(CATALOG,k,GEAR_SLOT));
            assert(slot>=0);
            ++seen[k];++total;
            int count=drawFitting(0,MARKET,offer,slot);
            auto view=geometry(count);
            if(count>peak)peak=count;
            if(slot==MODULE||slot==BATTERY)assert(actual==geometry(drawFitting(0,MARKET,offer,slot+1)));
            assert(save()==before&&actual==geometry(drawPortrait(0,PERSON)));
            if(!readGame(MARKET,offer,CAN_BUY))continue;
            assert(act(BUY_CARGO,offer,0,0));
            int row=int(readGame(GAME,0,CARGO_COUNT))-1;
            assert(view==geometry(drawFitting(0,CARGO,row,slot)));
            int serial=int(readGame(CARGO,row,SERIAL));
            assert(act(FIT_CARGO,0,slot,serial));
            assert(view==geometry(drawPortrait(0,PERSON)));
            ++equipped;
            std::memcpy(savePtr(),before.data(),before.size());
            assert(restore(int(before.size()))&&act(PORT,1,0,0));
        }
    }
    for(int k=0;k<ITEM_KIND_COUNT;k++)assert((k==EMPTY_GEAR)==(seen[k]==0));
    std::printf("All %d designs, %d fitting previews, %d assignments, peak %d portrait vertices\n",
                ITEM_KIND_COUNT-1,total,equipped,peak);
}

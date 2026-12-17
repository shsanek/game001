// Exercise all slot products directly, including damaged and broken copies,
// without exporting development-only presets to players.
#include "../../view/view.cpp"
#include <cassert>
#include <cstdio>

int main(){
    using namespace suits;
    int peak[2]={},cases=0;
    rise=.78f;dip=.626f;rx=1;depthScale=.003f;sx=sy=1;
    auto match=[](int kind,int slot){return gear::info(kind,GEAR_SLOT)==slot;};
    for(int h=0;h<ITEM_KIND_COUNT;h++)if(match(h,HELMET))
    for(int s=0;s<ITEM_KIND_COUNT;s++)if(match(s,SUIT))
    for(int m=0;m<ITEM_KIND_COUNT;m++)if(match(m,MODULE))
    for(int z=0;z<2;z++){
        for(int wear=0;wear<=2;wear++){
            auto part=[&](int k){
                int max=gear::spec(k).maximum;
                return GearPart{k,wear==2?max:wear==1?max/3:0,max};
            };
            const Outfit kit={part(h),part(s),part(m),true};
            countV=0;origin();
            figure(0,false,1,z==0?0:188,0,0,{},kit);
            if(countV>peak[z])peak[z]=countV;
            ++cases;
            assert(countV<13500);
            for(int i=0;i<countV;i++)assert(vertices[i].z>=0&&vertices[i].z<=1);
        }
    }
    std::printf("Field %d, peaks %d %d\n",cases,peak[0],peak[1]);
}

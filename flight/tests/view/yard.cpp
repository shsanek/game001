#include "../../view/view.h"
#include "../../core/api.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <vector>

// Render exactly these inspection cameras in Wasm too. Check the packed
// stream, not just point counts or the file size of the final image.
int main(){
    start(42,GALAXY);
    const auto *bytes=savePtr();
    const std::vector<unsigned char> original(bytes,bytes+saveSize());
    assert(!drawYard(612,210,-1,0,0));
    assert(!drawYard(612,210,HULL_COUNT,0,0));
    assert(!drawYard(0,210,0,0,0));
    for(int id=0;id<HULL_COUNT;id++){
        for(int i=0;i<32;i++){
            int n=drawYard(552,210,id,i*.25f,(i%7+1)*.19f);
            assert(n>0 && n%3==0 && n<320000 && opaqueCount()<n);
            unsigned hash=2166136261u;
            for(int j=0;j<n;j++){
                auto v=mesh()[j];
                assert(std::isfinite(v.x) && std::isfinite(v.y));
                assert(v.z>=0 && v.z<=1);
                if(j<opaqueCount()-6){
                    assert(v.rgba>>24==247 && std::abs(v.x)<.85f && std::abs(v.y)<.86f);
                }
            }
            auto p=reinterpret_cast<const unsigned char*>(mesh());
            for(int j=0;j<n*int(sizeof(Vertex));j++)hash=(hash^p[j])*16777619u;
            std::printf("%d %d %u\n",id,i,hash);
        }
    }
    bytes=savePtr();
    assert(original==std::vector<unsigned char>(bytes,bytes+saveSize()));
}

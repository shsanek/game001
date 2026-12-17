// Probe the rig directly for stance and breathing. Compile in the same
// translation unit to avoid exposing any diagnostic functions to Wasm.
#include "../../view/view.cpp"
#include <cassert>
#include <cstdio>
int main(){
    using namespace tactical;
    using namespace suits;
    rise=.626f;dip=.78f;depthScale=.003f;
    sx=sy=.5f;rx=1;ry=0;
    // During the middle of stance the foot must not slide at all.
    for(int i=10;i<39;i++){
        float f=i/96.f;
        wildlife::Step step(2*PI*f,1);
        assert(step.z==0&&fabsf(step.x+.8660254f*(f-.25f))<.00001f);
    }
    int frames=0;
    for(int k=SPARKPAW;k<=NEEDLEBLOOM;k++)for(int high=0;high<=1;high++){
        int peak=0,n=k==SPARKPAW?4:6;
        int lifts[6]{};
        V last[6]{};
        for(int mode=0;mode<7;mode++)for(int j=0;j<=96;j++){
            float u=j/96.f;
            Gesture g;
            if(mode==1 || mode==2){
                g.type=mode==1?CONTACT:PULSE;
                g.wind=sites::ramp(0,.15f,u)*sites::ramp(.3f,.16f,u);
                g.send=sites::ramp(.16f,.3f,u)*sites::ramp(.73f,.37f,u);
            }
            if(mode==3)g.fall=u;
            if(mode==4)g.flinch=u;
            if(mode==5)g.dodge=u;
            if(mode==6)g.brace=u;
            wildlife::Track track;
            countV=0;
            origin();
            wildlife::model(track,k,12,4.73f,high,mode==0,2*PI*u,g);
            if(!mode){
                // Diagonal pairs in a trot and opposite tripods on the shell.
                if(k==SPARKPAW){
                    assert(track.feet[0].z==track.feet[3].z);
                    assert(track.feet[1].z==track.feet[2].z);
                }
                if(k==SHELLBACK){
                    assert(track.feet[0].z==track.feet[2].z&&track.feet[0].z==track.feet[4].z);
                    assert(track.feet[1].z==track.feet[3].z&&track.feet[1].z==track.feet[5].z);
                }
                for(int i=0;i<n;i++){
                    V p=track.feet[i];p.x+=u*1.7320508f;
                    lifts[i]+=p.z>.075f;
                    if(j&&p.z==0&&last[i].z==0)assert(fabsf(p.x-last[i].x)<.019f);
                    last[i]=p;
                }
            }
            assert(track.steps==n);
            track.illuminate(k);
            assert(countV<11000&&countV%3==0);
            for(int i=0;i<countV;i++)assert(vertices[i].z>0 && vertices[i].z<1);
            peak=countV>peak?countV:peak;
            frames++;
        }
        for(int i=0;i<n;i++)assert(lifts[i]>10);
        std::printf("species %d detail %d peak %d vertices with light\n",k,high,peak);
    }
    std::printf("motions %d\n",frames);
}

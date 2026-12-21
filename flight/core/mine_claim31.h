#pragma once

namespace mine31 {
// Mine lots travel in sealed cases. Coordinates and strata are generated
// from the world, never from the active order or the campaign RNG.
struct Claim {
    int uid=-1,raised=0,sold=0,refined=0,returns=0,lost=0;
    // Every shipment closes a specific mine. Recompute all delivered
    // cargo on import from its receipts rather than trusting a balance.
    int sealed[ground::planets]{};
    static constexpr int words=6+ground::planets;
    static constexpr int output(int wave){
        if(wave<=1)return 0;
        return wave<4 ? wave-1 : wave>500001 ? 1000000 : 2*(wave-2);
    }
    template<class Visit> void fields(Visit v){
        v(uid);v(raised);v(sold);v(refined);v(returns);v(lost);for(auto& w:sealed)v(w);
    }
    bool used() const {return uid>=0 || raised || lost;}
    int cargo() const {return raised-sold-refined;}
    bool spent(int serial) const {return sealed[serial]!=0;}
    void close(int serial,int wave){
        if(wave>1){
            sealed[serial]=wave;
            raised+=output(wave);
            uid=-1;
        }else if(lost<2147483647)++lost;
    }
};
}

#pragma once

// Shared by the simulation and the mesh builder. Unit directions have no
// distinguished tile, edge or pole. Offsets and distances are arc lengths
// in the same units as ship speed. Only longitudes and latitudes use degrees.
namespace globe {
struct Vec { double x=0,y=0,z=0; };
constexpr Vec operator+(Vec a,Vec b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
constexpr Vec operator-(Vec a,Vec b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
constexpr Vec operator*(Vec a,double k){return {a.x*k,a.y*k,a.z*k};}
constexpr bool operator==(Vec a,Vec b){return a.x==b.x && a.y==b.y && a.z==b.z;}
constexpr bool operator!=(Vec a,Vec b){return !(a==b);}
constexpr double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
constexpr Vec cross(Vec a,Vec b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline double norm(Vec a){return __builtin_sqrt(dot(a,a));}
inline Vec normalized(Vec a){const double n=norm(a);return n ? a*(1/n) : Vec{};}
inline bool canonical(Vec a){return __builtin_fabs(dot(a,a)-1)<1e-10;}
inline Vec east(Vec p){
    const Vec e{p.z,0,-p.x};
    return dot(e,e)>1e-26 ? normalized(e) : Vec{1,0,0};
}
inline Vec tangent(Vec p,Vec d){
    const auto t=cross(cross(p,d),p);
    return dot(t,t)>1e-26 ? normalized(t) : east(p);
}
constexpr double pi=3.14159265358979323846,degree=pi/180;
// Freestanding Wasm lacks libm. Reduce to [0,pi/4] for sin/cos and to
// [0,tan(pi/16)] for atan. No calls into JavaScript or host rounding modes.
struct Turn {double c,s;};
inline Turn turn(double angle){
    const double a=__builtin_fabs(angle);
    const double b=a>pi/2 ? pi-a : a;
    const double t=b>pi/4 ? pi/2-b : b;
    const double x=-t*t;
    const double s=t*(1+x/6*(1+x/20*(1+x/42*(1+x/72*(1+x/110*(1+x/156*(1+x/210*(1+x/272))))))));
    const double c=1+x/2*(1+x/12*(1+x/30*(1+x/56*(1+x/90*(1+x/132*(1+x/182*(1+x/240)))))));
    return {(a>pi/2 ? -1 : 1)*(b>pi/4 ? s : c),(angle<0 ? -1 : 1)*(b>pi/4 ? c : s)};
}
inline double angle(double y,double x){
    const double a=__builtin_fabs(y),b=__builtin_fabs(x);
    if(!(a+b))return 0;
    double t=a>b ? b/a : a/b;
    t/=1+__builtin_sqrt(1+t*t);
    t/=1+__builtin_sqrt(1+t*t);
    const double q=-t*t;
    double f=4*t*(1+q*(1./3+q*(1./5+q*(1./7+q*(1./9+q*(1./11+q*(1./13+q*(1./15+q*(1./17+q*(1./19+q/21))))))))));
    if(a>b)f=pi/2-f;
    if(x<0)f=pi-f;
    return y<0 ? -f : f;
}
inline Vec unit(double lon,double lat){
    auto h=turn(lon*degree),v=turn(lat*degree);
    return {h.s*v.c,v.s,h.c*v.c};
}
inline double longitude(Vec p){return angle(p.x,p.z)/degree;}
inline double latitude(Vec p){return angle(p.y,__builtin_sqrt(p.x*p.x+p.z*p.z))/degree;}
inline double arc(Vec a,Vec b){return angle(norm(cross(a,b)),dot(a,b));}
inline double distance(Vec a,Vec b,double radius){return radius*arc(a,b);}
inline Vec offset(Vec p,Vec forward,double radius,double along,double lateral=0){
    Vec d=forward*along+cross(p,forward)*lateral;
    const double length=norm(d);
    if(!length)return p;
    const auto rot=turn(length/radius);
    return normalized(p*rot.c+d*(rot.s/length));
}

// Smooth 3-D lattice noise. All octaves sample the direction itself,
// including both sides of any mesh seam. The warp breaks up grid axes.
inline unsigned hash(unsigned v){
    v=(v^(v>>16))*0x7feb352du;
    v=(v^(v>>15))*0x846ca68bu;
    return v^(v>>16);
}
inline double random(unsigned key){return (hash(key)>>8)/8388608.-1;}
inline double blend(double a,double b,double t){return a+(b-a)*t;}
inline double ease(double t){return t*t*(3-2*t);}
inline double smooth(double a,double b,double n){return n<=a ? 0 : n>=b ? 1 : ease((n-a)/(b-a));}
inline double noise(unsigned seed,Vec p){
    const int i=int(__builtin_floor(p.x)),j=int(__builtin_floor(p.y)),k=int(__builtin_floor(p.z));
    const double u=ease(p.x-i),v=ease(p.y-j),w=ease(p.z-k);
    constexpr unsigned dx=0x9e3779b9u,dy=0x543a2a3du,dz=0xad67bcd1u;
    const unsigned key=seed+dx*i+dy*j+dz*k;
    auto row=[&](unsigned q){return blend(random(q),random(q+dx),u);};
    return blend(blend(row(key),row(key+dy),v),blend(row(key+dz),row(key+dz+dy),v),w);
}
inline Vec oblique(Vec p){
    return {.8*p.x-.6*p.z,.48*p.x+.6*p.y+.64*p.z,.36*p.x-.8*p.y+.48*p.z};
}
inline double crater(unsigned key,Vec p){
    int i=int(__builtin_floor(p.x)),j=int(__builtin_floor(p.y)),k=int(__builtin_floor(p.z));
    key=hash(key+0x9e3779b9u*i+0x543a2a3du*j+0xad67bcd1u*k);
    const double r=.28+.105*random(key);
    Vec d{p.x-i-.5-.088*random(key+1),p.y-j-.5-.088*random(key+2),p.z-k-.5-.088*random(key+3)};
    const double t=norm(d)/r;
    return 1.18*(1-smooth(.015,.205,__builtin_fabs(t-.85)))-1.9*(1-smooth(.38,.84,t));
}
inline double moisture(unsigned seed,int kind,Vec p){
    const double belt=1-p.y*p.y;
    return smooth(-.69,.75,.66*noise(seed+43,p*4.7)+.4*noise(seed+79,p*17.9)+
                  .25*noise(seed+193,p*53.2)+.32*belt-(kind==5 ? .52 : .12));
}
inline double height(unsigned seed,int kind,Vec p){
    const Vec axis=oblique(p);
    const double bend=noise(seed+13,axis*3.1),twist=noise(seed+107,p*4.4);
    const Vec q=p+Vec{twist,bend,-twist*.55+bend*.7}*.103;
    const double mass=noise(seed,q*(2.45+.53*random(seed+29)));
    const double hills=noise(seed+17,oblique(q)*7.3);
    const double strata=noise(seed+23,q*16.3);
    const double fine=noise(seed+61,axis*37.7);
    const double grit=noise(seed+101,p*82.1);
    const double rock=.53*strata+.23*fine+.105*grit;
    const double ridge=1-__builtin_fabs(.89*hills+.19*strata+.085*fine);
    double h=3.62*mass+1.4*hills+rock;
    if(kind==0){
        // Narrow, meandering watercourses carve the low coastal shelves.
        const double channel=__builtin_fabs(noise(seed+179,q*5.1)+.138*strata+.037*fine);
        const double valley=1-smooth(.005,.062,channel);
        h+=.05+2.18*ridge*ridge*smooth(.28,1.88,h);
        h-=valley*(1-smooth(.42,1.74,h))*(.9+.22*twist);
    }else if(kind==1 || kind==4){
        h=(kind==1 ? 1.12 : .49)+mass*1.56+hills*.88+rock*.77+
          crater(seed+353,axis*3.7)+.57*crater(seed+151,p*8.15);
    }else if(kind==2){
        const double mesa=2.1*mass+1.86*hills+rock;
        h=.68+.63*mesa+.28*rock+1.1*smooth(.35,.76,mesa)+1.2*smooth(1.6,1.95,mesa)
          -1.08*(1-smooth(.012,.085,__builtin_fabs(twist+.28*hills+.14*strata)));
    }else if(kind==3){
        h=.69*h+1.22*p.y*p.y-.32+2.4*ridge*ridge*smooth(-.2,.72,strata+.33*bend);
    }else{
        const double wind=axis.y*9.24+axis.x*4.3+1.4*twist+.56*strata;
        const double wave=__builtin_fabs(wind-__builtin_floor(wind)-.5)*2;
        h=1.16+1.95*mass+.89*hills+.39*rock+.52*(ease(wave)-.5)+1.27*smooth(.5,.8,hills);
    }
    return h>5 ? 5 : h< -4 ? -4 : h;
}
} // namespace globe

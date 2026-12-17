// The portrait has its own baked key. A cross weave and fine brushed
// finish are local to the studio, independent of current terrain lighting.
vec4 studioFinish(vec3 paint){
    vec2 uv=gl_FragCoord.xy;
    float graininess=grain(uv)-.5;
    if(material==253.)return vec4(paint,1.);
    if(material==254.){
        // Reflections follow pane depth, including on an atlas of busts.
        float depth=gl_FragCoord.z;
        float sky=smoothstep(.402,.48,depth);
        float strip=1.-smoothstep(.0,.004,abs(depth-.412));
        float small=1.-smoothstep(.0,.0013,abs(depth-.422));
        vec3 reflection=vec3(.50,.75,.88)*(.23*sky+.095*strip+.034*small);
        return vec4(paint+reflection,1.);
    }
    bool metal=material<251.;
    float grainPower=metal?.12:material==251.?.18:.06;
    float nap=metal?field(vec2(uv.x*.026,uv.y*.73))-.5:field(uv*.12)-.5;
    paint*=1.+grainPower*(graininess+nap);
    float edge=clamp(1.-6.2*length(vec2(dFdx(gl_FragCoord.z),dFdy(gl_FragCoord.z))),0.,1.);
    if(metal)paint+=vec3(.39,.58,.67)*(1.-edge)*.6;
    return vec4(paint,1.);
}
// Suit albedo is supplied by the modeller, independent of the camera.
// Reconstruct the camera-facing side of each facet, including double-sided
// cloth. Use the same key and occlusion map as the stone and steel below.
vec4 suitFinish(vec3 paint,vec3 p){
    vec3 n=normalize(cross(dFdy(p),dFdx(p))+vec3(0.,0.,1.e-10));
    vec3 eye=normalize(vec3(projection.wz*.626,.78));
    vec3 key=normalize(vec3(-1.31,-.83,1.));
    float ndv=clamp(dot(n,eye),0.,1.);
    float edge=pow(1.-ndv,2.4);
    float lit=1.-terrainShadow(p+.019*n);
    bool indoors=environment==243.;
    bool vacuum=environment==209.;
    bool brass=material==234.;
    bool weave=material==235.;
    bool leather=material==236.;
    bool lens=material==238.;
    bool metal=material<=234.;
    vec2 uv=p.xy+vec2(.65,-.48)*p.z;
    float rough=field(uv*29.);
    float fine=grain(floor(uv*138.));
    float detail=smoothstep(26.,103.,viewpoint.w);
    float graininess=detail*(.66*rough+.34*fine-.5);
    // At 612px an entire shoulder is only a few pixels. A wider rim
    // keeps those pixels legible without outlining the whole character.
    float distant=1.-smoothstep(24.,97.,viewpoint.w);
    float wear=field(uv*8.6);
    vec3 reflection=reflect(-eye,n);
    vec3 steel=brass?vec3(1.,.693,.32):vec3(.76,.87,.96);
    vec3 keyColor=vacuum?vec3(1.13,1.19,1.34):vec3(1.18,1.046,.836);
    vec3 sky=vec3(.46,.51,.603);
    vec3 bounce=vec3(.25,.17,.117);
    vec3 fill=vec3(0.);
    float gate=0.;
    if(indoors){
        vec2 extra=lighting[9].w>0.?lighting[8].xy:vec2(0.);
        vec2 shift=vec2(4.7,1.48);
        float beam=shipPool((p.xy-shift)/vec2(4.79,4.64))+shipPool((p.xy+shift)/vec2(4.29,5.));
        beam+=shipPool((p.xy+vec2(.23,0.))/vec2(3.26,4.48));
        keyColor=vec3(.77,.916,1.07)*(.95+.43*beam);
        sky=vec3(.393,.466,.544)+beam*vec3(.069,.09,.11);
        bounce=vec3(.108,.105,.111);
        float seal=shipPool(vec2((12.77+extra.x-p.x)*.214,p.y*.293));
        float hatch=shipPool(vec2((12.05+extra.x+p.x)*.23,p.y*.34));
        float lamps=shipPool(vec2((fract((p.x+2.01)/4.05)-.5)*2.23,(abs(p.y)-7.37-extra.y)*.345));
        gate=seal;
        fill=vec3(1.,.365,.086)*(seal*(.56+.53*n.x)+lamps*.61)
            +vec3(.44,.67,.78)*hatch*(.63-.48*n.x);
    }else if(vacuum){
        sky=vec3(.284,.335,.415);
        bounce=vec3(.113,.094,.094);
    }else{
        float cloudCover=field(.18*p.xy+vec2(.016,-.009)*viewpoint.z+2.5);
        lit=min(lit,1.-.72*smoothstep(.35,.8,cloudCover));
        if(environment==202.)bounce=vec3(.135,.15,.076);
        if(environment==205.||environment==206.)bounce=vec3(.14,.213,.25);
        if(environment==204.||environment==208.)bounce=vec3(.296,.09,.04);
    }
    float direct=max(0.,dot(n,key));
    float up=.5+.5*n.z;
    vec3 color=paint*(mix(bounce,sky,up)*1.24+keyColor*direct*lit+fill);
    color*=.9+.2*wear+.38*graininess;

    // Worn satin plates have broad broken reflections and occasional
    // bright scratches. Reserve the tight strip reflection for glass.
    float gloss=lens?.92:metal?.65:leather?.22:.065;
    float polish=gloss*(.78+.38*wear+.32*graininess);
    float halfDot=clamp(dot(n,normalize(key+eye)),0.,1.);
    float glint=pow(halfDot,lens?84.:metal?28.:13.);
    float streak=reflection.z+.055*graininess;
    float strip=1.-smoothstep(.0,.11,abs(streak-.26));
    float cold=pow(max(0.,dot(n,normalize(vec3(.71,-.41,.56)))),5.);
    vec3 catchLight=keyColor*(.88*lit*glint+.165*strip*up);
    catchLight+=vec3(.67,.795,1.)*(.25*cold+.095*up);
    if(indoors){
        float amber=pow(max(0.,dot(n,normalize(vec3(1.,.08,.54)+eye))),22.);
        catchLight+=vec3(1.,.481,.135)*gate*(.83*amber+.74*edge+.065);
    }
    vec3 rim=mix(vec3(.55,.759,.92),keyColor,direct);
    color+=steel*polish*catchLight;
    color+=rim*edge*(weave?.14:leather?.185:.36)*(.52+.48*lit);
    float sideLight=max(0.,dot(n,normalize(vec3(.48,-.58,.42))));
    float sweep=mix(.49,1.,up)*(.52+.48*sideLight);
    color+=distant*paint*(.096+.39*sweep);
    if(weave){
        color+=paint*(.12+.31*distant)*(1.-.52*direct);
        color+=paint*.19*(1.-ndv);
        color*=.72+.2*wear+.18*rough;
    }
    color+=distant*rim*pow(1.-ndv,1.41)*(.14+.24*up);
    if(metal){
        float cuts=field(mat2(21.,154.,-8.,87.)*uv+.22*rough);
        color+=steel*detail*smoothstep(.88,.97,cuts)*.15;
    }
    if(lens)color+=paint*(.46+.47*strip)+.109*strip;
    if(material==237.)color=paint*(1.21+.13*ndv)+.052;
    if(isYard()&&material!=237.){
        // The window opposite the camera separates heads and shoulders
        // from the deck. Work lamps also catch the outer fold of the coat.
        vec3 side=lamps(foundry(p.xy));
        float back=max(0.,dot(n,normalize(vec3(.48,-.73,.63))));
        vec3 sill=indoors?vec3(.75,.895,1.):vec3(.94,.813,.61);
        float bevel=pow(1.-ndv,1.42)*(.37+.63*up);
        color+=sill*(.13*back+.29*bevel)*(.75+.43*distant);
        color+=side*(.14*up+.42*bevel+.33*paint);
        color+=paint*(indoors?.165:.062);
    }
    // Gentle highlight roll-off on specular reflections.
    vec3 high=max(color-.76,vec3(0.));
    return vec4(min(color,vec3(.76))+high/(1.+3.*high),1.);
}

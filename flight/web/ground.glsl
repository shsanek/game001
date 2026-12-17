// The same world coordinates feed all octaves, on every cube face, pole
// and LOD. Camera rotation never changes the underlying coast or climate.
float globeShadow(vec3 p,float cosine){
    vec2 uv=vec2(dot(p,lighting[6].xyz)-lighting[6].w,dot(p,lighting[7].xyz)-lighting[7].w);
    uv=.5+.5*uv/lighting[2].w;
    if(max(abs(uv.x-.5),abs(uv.y-.5))>.49)return 0.;
    float texel=lighting[2].w/768.;
    float bias=.015+texel*(.68+2.55*(1.-max(0.,cosine)));
    float d=.5-(dot(p,lighting[5].xyz)+bias)/256.;
    vec2 r=vec2(.78,-.32)/1536.;
    vec4 depths=vec4(texture(occlusion,uv+r).r,texture(occlusion,uv-r).r,
                     texture(occlusion,uv+vec2(r.y,-r.x)).r,texture(occlusion,uv+vec2(-r.y,r.x)).r);
    return dot(smoothstep(vec4(.0),vec4(.00028),vec4(d)-depths),vec4(.25));
}
float reliefNoise(vec3 p){
    vec3 k=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    vec4 v=fract(dot(k,vec3(.1031,.11369,.13787))+vec4(0.,.1031,.11369,.21679));
    vec4 w=fract(v+.13787);
    v*=v+33.33; w*=w+33.33;
    vec4 f=mix(fract(v*(v+13.)),fract(w*(w+13.)),u.z);
    vec2 q=mix(f.xy,f.zw,u.y);
    return mix(q.x,q.y,u.x);
}
vec3 shiftDomain(vec3 p){
    return 2.13*vec3(.8*p.y-.6*p.z,.6*p.y+.8*p.z,p.x)+2.73;
}
float airField(vec3 p){
    float a=0.,w=.51;
    for(int i=0;i<6;i++){
        a+=w*reliefNoise(p);
        p=shiftDomain(p);w*=.51;
    }
    return a;
}
vec4 landfall(vec4 sampleColor,vec3 p){
    int kind=int(lighting[0].x);
    float seed=lighting[0].y,radius=lighting[0].z,nearView=lighting[0].w;
    bool wet=kind==0, copper=kind==1, lava=kind==2, ice=kind==3, dusk=kind==4;
    vec3 air=wet?vec3(.16,.56,1.):ice?vec3(.36,.79,1.):copper?vec3(.81,.51,.31):
        dusk?vec3(.57,.4,1.):lava?vec3(1.,.32,.14):vec3(1.,.69,.37);
    vec3 sun=lighting[5].xyz;
    vec3 cameraPos=lighting[1].xyz;
    if(material==213.){
        vec2 uv=(p.xy-vec2(0.,projection.z))/projection.xy;
        vec3 ray=normalize(lighting[2].xyz*uv.x+lighting[3].xyz*uv.y-lighting[4].xyz);
        vec3 tangentPoint=cameraPos-ray*dot(cameraPos,ray);
        float h=max(0.,length(tangentPoint)/radius-1.);
        float sunward=smoothstep(-.46,.92,dot(normalize(tangentPoint),sun));
        float haze=.81*exp(-99.*h)+.28*exp(-32.*h)+.083*exp(-10.*h);
        float fade=smoothstep(0.,.4,-dot(normalize(cameraPos),ray));
        return vec4(air*haze*(.098+sunward*.89)*fade,0.);
    }
    vec3 n0=normalize(p),eye=normalize(cameraPos-p);
    float mu=dot(n0,sun),limb=1.-clamp(dot(n0,eye),0.,1.);
    float day=smoothstep(-.18,.27,mu);
    float t=viewpoint.z;
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.,0.,1.e-10));
    n=dot(n,eye)<0.?-n:n;
    vec3 paint=sampleColor.rgb,glow=vec3(0.);
    float metal=0.,water=0.;
    vec3 sky=vec3(.34,.45,.58);
    bool soil=material==201.;
    if(soil){
        n=normalize(mix(normalize(reliefNormal),n,.18));
        vec3 q=p*.39+seed;
        float large=reliefNoise(q);
        q=shiftDomain(q)+large*.72;
        float medium=reliefNoise(q);
        q=shiftDomain(q)+medium*.86;
        float flecks=reliefNoise(q);
        float fine=reliefNoise(q*2.7+flecks);
        float micro=reliefNoise(q*8.2);
        float grit=grain(floor(p.xy*48.)+p.z*2.);
        float vein=.28*large+.29*medium+.23*flecks+.13*fine+.07*micro;
        float dust=clamp(.5+(vein-.5)*1.57+(grit-.5)*.11,0.,1.);
        float h=paint.r*255./28.3-4.;
        float humidity=paint.g+.42*(dust-.5);
        float height=h+.91*(dust-.5);
        float coast=h+.35*(vein-.5)+.058*(fine-.5);
        water=1.-smoothstep(-.033,.021,coast);
        float slope=1.-dot(n,n0);
        float ridge=smoothstep(.04,.31,slope+.23*(dust-.5));
        vec3 rock;
        if(wet){
            vec3 moss=mix(vec3(.64,.62,.284),vec3(.13,.41,.226),smoothstep(.0,.68,humidity));
            moss=mix(moss,vec3(.043,.235,.19),smoothstep(.68,1.08,humidity));
            vec3 sand=mix(vec3(.49,.39,.256),vec3(1.,.89,.64),dust);
            paint=mix(sand,moss,smoothstep(.019,.22,coast));
            paint=mix(paint,vec3(.52,.492,.318),smoothstep(1.82,3.54,height));
            rock=mix(vec3(.16,.154,.15),vec3(.68,.65,.53),dust);
        }else if(ice){
            paint=mix(vec3(.33,.628,.829),vec3(.98,.99,1.),smoothstep(.15,.83,dust+.13*height));
            rock=mix(vec3(.084,.159,.24),vec3(.44,.67,.85),dust);
        }else if(lava){
            paint=mix(vec3(.127,.091,.114),vec3(.751,.365,.197),smoothstep(.18,.92,dust+.089*height));
            rock=mix(vec3(.107,.081,.095),vec3(.53,.19,.115),dust);
        }else if(dusk){
            paint=mix(vec3(.164,.114,.247),vec3(.786,.566,.764),dust);
            rock=mix(vec3(.099,.116,.21),vec3(.553,.455,.659),dust);
        }else if(copper){
            paint=mix(vec3(.257,.15,.123),vec3(.91,.594,.36),dust);
            rock=mix(vec3(.153,.098,.11),vec3(.691,.47,.288),dust);
        }else{
            float ripples=sin(dot(p,vec3(2.,3.,5.))+large*3.5+medium);
            paint=mix(vec3(.664,.313,.107),vec3(.99,.873,.554),dust)*(1.+ripples*.089);
            rock=mix(vec3(.241,.129,.087),vec3(.9,.509,.254),dust);
        }
        float strata=field(vec2(h*14.+medium*1.8,large*2.9));
        rock*=.68+.46*strata+.23*fine;
        paint=mix(paint,rock,ridge);
        if(wet||ice){
            float snow=smoothstep(3.69,4.87,height+.27*(1.-ridge)+1.2*pow(abs(n0.y),6.));
            paint=mix(paint,vec3(.931,.954,.983),snow);
        }
        paint*=.69+.51*dust+.13*micro;
        if(water>.0){
            float depth=-coast;
            float crest=reliefNoise(q*2.13+vec3(t*.34,t*.59,0.));
            float swell=reliefNoise(q*.53+vec3(-t*.27,0.,t*.11)+crest*.6);
            float wave=.62*swell+.38*crest-.5;
            float deep=smoothstep(.02,2.4,depth+.19*wave);
            float foam=(1.-smoothstep(-.04,.21,depth+.21*wave))*(.36+.55*crest);
            vec3 shelf=wet?vec3(.129,.793,.736):dusk?vec3(.64,.73,1.):vec3(.203,.651,.823);
            vec3 abyss=wet?vec3(.009,.122,.262):dusk?vec3(.082,.106,.315):vec3(.04,.155,.31);
            vec3 sea=mix(shelf,abyss,pow(deep,.377));
            sea=sea*(.94+.37*wave)+foam*vec3(.63,.824,.89);
            float shine=max(0.,dot(n0,normalize(eye+sun)));
            sea+=pow(shine,63.)*(.085+.75*smoothstep(-.13,.37,wave));
            sea+=pow(shine,5.)*vec3(.01,.055,.12);
            if(lava){
                float crust=smoothstep(.07,.34,abs(wave)+.153*deep);
                sea=vec3(.23,.059,.02);
                glow+=water*mix(vec3(1.,.449,.057),vec3(.074,.023,.029),crust);
            }else if(copper||kind==5){
                sea=mix(vec3(.267,.143,.112),vec3(.73,.522,.348),dust)*(1.-deep*.47);
            }
            paint=mix(paint,sea,water);
            n=normalize(mix(n,n0,.97*water));
        }
    }else{
        bool warm=paint.r>.94&&paint.g>.66&&paint.b<.64;
        bool cold=paint.b>.94&&paint.r<.76;
        if(material==208.||material==211.){
            metal=pow(max(0.,dot(n,normalize(sun+eye))),22.)*.61;
            if(warm||cold)glow=.67*paint;
            if(material==211.)glow+=paint*.16+vec3(.15,.23,.26)*pow(1.-clamp(dot(n,eye),0.,1.),2.);
        }
        if(material==209.)glow=paint*.49;
    }
    float light=dot(n,sun);
    float shadow=globeShadow(p,light);
    vec3 key=dusk?vec3(1.17,.837,.95):vec3(1.15,1.07,.914);
    vec3 ambient=sky*(.52+.49*max(.0,dot(n,n0)));
    vec3 direct=key*max(0.,light)*(1.-.86*shadow);
    vec3 rgb=paint*(ambient*(.28+.72*day)+direct*day)+glow+metal*direct;
    float haze=.85*pow(limb,3.7)+nearView*.29*smoothstep(.39,.92,limb);
    vec3 mist=air*(.068+1.04*smoothstep(-.36,.98,mu));
    // Project advected cloud banks above large-scale relief and a displaced
    // shadow below. They thin out when passing beneath the cloud ceiling.
    if(!copper&&material!=211.&&material!=209.){
        float strength=(wet?.83:ice?.59:.31)*(1.-.85*nearView);
        vec3 wind=n0*5.61+vec3(seed*.24,t*.017,2.);
        float warp=airField(wind*.67);
        vec3 bank=wind+vec3(1.,.27,-1.)*warp*1.93;
        float cover=smoothstep(.522,.745,airField(bank));
        float lit=smoothstep(.463,.68,airField(bank+sun*.16));
        rgb*=1.-strength*.37*lit;
        rgb=mix(rgb,(.68+.32*lit)*vec3(.931,.964,1.)*(.23+.82*day),cover*strength);
    }
    rgb=mix(rgb,mist,haze*.72);
    rgb+=mist*.53*pow(limb,11.);
    // Soft shoulder retains relief detail in bright glaciers and surf.
    vec3 excess=max(rgb-.68,vec3(0.));
    rgb=min(rgb,vec3(.68))+excess/(1.+excess*2.9);
    return vec4(rgb,1.);
}

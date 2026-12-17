// Orthographic ray intersections. The orbital plane is world XY, positive
// world Z points toward its pole. All outputs are premultiplied in this pass.
uniform vec4 lighting[10];
vec3 stellarBasis(vec3 v){
    vec2 h=mat2(projection.z,projection.w,-projection.w,projection.z)*v.xy;
    return vec3(h.x,.626*v.z-.78*h.y,.626*h.y+.78*v.z);
}
vec3 worldBasis(vec3 v){
    float y=.626*v.z-.78*v.y;
    return vec3(mat2(projection.z,-projection.w,projection.w,projection.z)*vec2(v.x,y),.626*v.y+.78*v.z);
}
// A lattice hash at two adjacent slices gives a seam-free, rotating surface.
float stNoise(vec3 v){
    vec3 k=floor(v),q=fract(v);
    q=q*q*(3.-2.*q);
    vec2 d=k.xy+vec2(37.,113.)*k.z;
    vec2 e=d+vec2(37.,113.);
    return mix(field(d+q.xy*.9999),field(e+q.xy*.9999),q.z);
}
float continents(vec3 v){
    float a=0.,b=.51;
    for(int i=0;i<6;i++){
        a+=b*stNoise(v);
        v=2.09*vec3(.8*v.y-.6*v.z,.6*v.y+.8*v.z,v.x)+7.21;
        b*=.51;
    }
    return a;
}
vec3 spectral(float k){
    if(k<.5)return vec3(1.,.307,.104);
    if(k<1.5)return vec3(1.,.523,.174);
    if(k<2.5)return vec3(1.,.733,.346);
    if(k<3.5)return vec3(.788,.889,1.);
    return vec3(.35,.69,1.);
}
vec4 photosphere(vec2 p,float type,bool atlas,float seed){
    float r=length(p);
    if(r>5.)return vec4(0.);
    vec3 tint=spectral(type);
    float t=.013*viewpoint.z+seed;
    if(atlas){
        vec2 st=abs(p);
        float glint=exp(-5.*min(st.x,st.y)-.64*r);
        float halo=exp(-1.04*r)+.17*exp(-.27*r);
        float glow=1.-smoothstep(3.,5.,r);
        vec3 hue=mix(tint,tint*tint,.55);
        vec3 rad=hue*(halo*.79+glint*.81)*glow;
        float core=1.-smoothstep(.76,1.,r);
        rad+=mix(hue,vec3(1.),.29)*core+vec3(.83)*exp(-3.2*r*r);
        return vec4(rad,core);
    }
    float d=max(0.,r-1.);
    vec3 hue=mix(tint,tint*tint,.8);
    float power=type<1.5?.96:type<3.5?.71:.82;
    vec3 bloom=hue*power*(.28*exp(-2.2*d)+.147*exp(-.68*d))*(1.-smoothstep(3.,5.,r));
    if(r>1.92)return vec4(bloom,0.);
    vec2 dir=p/max(.0001,r);
    vec2 uv=dir*(3.68+.21*d)+vec2(t,-t);
    float v=swirl(uv);
    float filament=field(dir*75.+v*10.+d*4.);
    float ray=swirl(dir*17.3+d*4.5+v);
    float jets=pow(max(0.,(ray*1.09+v*.49-.42)),3.);
    vec3 corona=hue*((.27+.35*v)*exp(-6.*d)+(.13+jets*1.35)*(.29+filament)*exp(-5.4*d));
    vec2 flare=dir*6.2+uv+.25*ray;
    float plume=swirl(flare+d*1.73+.24*vec2(ray,v));
    float arc=abs(plume-.577)+d*.24;
    corona+=tint*.45*exp(-19.*arc)*smoothstep(.42,.82,ray);
    corona+=tint*(.31+filament*.37)*exp(-31.*d);
    bloom+=corona*power*(1.-smoothstep(1.59,1.92,r));
    if(r>1.)return vec4(bloom,0.);
    vec3 n=worldBasis(vec3(p,sqrt(max(0.,1.-r*r))));
    vec3 domain=n*5.+vec3(t,.4*t,0.);
    float coals=continents(domain);
    float cells=continents(n*29.+coals*3.+t);
    float fire=stNoise(n*87.+cells*1.8);
    float faculae=smoothstep(.55,.78,cells+.31*(coals-.46));
    float glow=.41*coals+.69*cells+.21*fire+.27*faculae;
    float limb=pow(1.-sqrt(max(0.,1.-r*r)),1.6);
    float spots=1.-smoothstep(.18,.28,coals+.2*(cells-.52));
    vec3 surface=mix(hue,vec3(1.,.98,.94),clamp(glow*.76+.085-.36*limb,0.,1.));
    surface+=tint*(.067+.23*faculae+.42*pow(r,54.));
    surface*=(1.-.32*spots)*(.83+.29*coals+.17*(glow-.58)-.12*limb);
    if(type==3.)surface*=.91;
    else if(type==2.)surface*=.97;
    return vec4(surface,1.);
}
float ringBand(float radius,float seed){
    float x=radius;
    float envelope=smoothstep(1.205,1.36,x)*(1.-smoothstep(1.89,1.97,x));
    float ribs=field(vec2(84.*x,seed));
    float fine=field(vec2(x*211.,seed));
    float main=smoothstep(1.33,1.41,x)*(1.-smoothstep(1.63,1.666,x));
    float gap=smoothstep(.009,.027,abs(x-1.683));
    return envelope*gap*(.18+.48*main+.27*ribs+.09*fine)*(1.-.74*(1.-smoothstep(.004,.012,abs(x-1.833))));
}
vec4 spheroid(vec2 p,int kind,vec4 lamp){
    float r=length(p);
    bool giant=kind==1||kind==4;
    bool moon=kind==6;
    if(r>(giant?1.98:1.28))return vec4(0.);
    vec3 light=normalize(stellarBasis(lamp.xyz));
    float seed=lamp.w;
    vec3 pole=normalize(vec3(.34,-.53,.796));
    if(kind==4)pole.x=-pole.x;
    vec3 axis=stellarBasis(pole);
    float z=sqrt(max(0.,1.-r*r));
    vec3 n=vec3(p,z);
    float mu=dot(n,light);
    float day=sqrt(max(0.,(mu+.087)*.92))*smoothstep(-.097,.03,mu);
    vec3 sunlight=mix(vec3(1.),spectral(lighting[9].x),.24);
    vec3 air=kind==0?vec3(.24,.58,1.):kind==1?vec3(.98,.65,.42):
        kind==2?vec3(.94,.39,.2):kind==5?vec3(.87,.64,.34):vec3(.34,.79,1.);
    vec3 limb=air*(.07+.95*smoothstep(-.35,.93,mu));
    vec4 result=vec4(0.);
    if(r>1.){
        if(!moon){
            float d=r-1.;
            result.rgb=limb*(.46*exp(-104.*d)+.125*exp(-18.*d));
        }
    }else{
        vec3 w=worldBasis(n);
        float spin=seed*.127+viewpoint.z*.018;
        w.xy=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*w.xy;
        vec3 d=w*3.47+vec3(seed,-.31*seed,7.);
        float rough=continents(d);
        float height=continents(d*1.76+rough*.94);
        float frost=abs(w.z+.28*(rough-.5));
        vec3 paint;
        vec3 emission=vec3(0.);
        float shine=0.;
        if(giant){
            float lat=dot(n,axis)+.075*(rough-.52)+.014*(height-.48);
            float turbulence=field(vec2(lat*20.,seed));
            float bands=field(vec2(lat*63.,seed))*.24+field(vec2(lat*138.,seed))*.12;
            float stripes=.69*turbulence+bands;
            vec3 low=kind==1?vec3(.52,.25,.123):vec3(.104,.31,.48);
            vec3 high=kind==1?vec3(1.,.885,.7):vec3(.67,.92,.875);
            paint=mix(low,high,smoothstep(.11,.88,stripes));
            paint+=.19*height;
            float s=dot(axis,light);
            float u=-dot(axis,n)/(abs(s)<.001?.001:s);
            if(u>0.)day*=1.-.83*ringBand(length(n+u*light),seed);
        }else if(kind==0){
            float h=.71*rough+.35*height-.036+(.02*(stNoise(d*43.)-.5));
            float land=smoothstep(.489,.507,h);
            vec3 sea=mix(vec3(.012,.097,.308),vec3(.043,.39,.548),smoothstep(.36,.508,h));
            vec3 rock=mix(vec3(.10,.315,.243),vec3(.85,.697,.443),smoothstep(.39,.66,height+.08*rough));
            rock+=.24*(stNoise(d*19.)-.5);
            rock=mix(rock,vec3(.88,.9,.95),smoothstep(.65,.756,h));
            paint=mix(sea,rock,land);
            paint=mix(paint,vec3(.89,.94,.98),smoothstep(.78,.951,frost));
            // Advected bands of vapour and a separate high cirrus layer.
            vec3 wind=w*4.8+vec3(.26*seed,viewpoint.z*.009,3.8);
            float swirlTerm=continents(wind*.79);
            float angle=(swirlTerm-.5)*.8;
            wind.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*wind.xy;
            float vapour=continents(wind+swirlTerm*1.32);
            float cloud=smoothstep(.527,.76,vapour+.036*(height-.47));
            paint=mix(paint,vec3(.91,.964,1.),cloud*.98);
            paint+=vec3(.31,.43,.52)*smoothstep(.57,.84,swirlTerm)*height;
            shine=(1.-land)*(1.-cloud)*.69*pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),62.);
            float city=smoothstep(.76,.92,stNoise(d*47.))*smoothstep(.48,.62,height);
            emission=vec3(1.,.642,.28)*city*land*(1.-cloud)*(1.-smoothstep(-.28,.04,mu));
        }else{
            float grain=stNoise(d*32.);
            float tone=.55*rough+.45*height+.15*(grain-.5);
            vec3 low=kind==2?vec3(.319,.099,.063):kind==3?vec3(.16,.29,.45):
                kind==5?vec3(.497,.291,.146):vec3(.18,.146,.119);
            vec3 high=kind==2?vec3(1.,.604,.39):kind==3?vec3(.87,.99,1.):
                kind==5?vec3(.96,.866,.62):vec3(.76,.73,.697);
            paint=mix(low,high,smoothstep(.25,.68,tone));
            paint=mix(paint,vec3(.93),smoothstep(.84,1.,frost)*(moon?0.:.71));
        }
        vec3 night=vec3(.012,.022,.042)+paint*.059;
        vec3 daySide=paint*sunlight*(giant?1.03:1.15);
        vec3 rgb=night+daySide*day+emission+shine;
        if(!moon){
            rgb+=limb*(.77*pow(1.-z,3.)+.13*(1.-z));
            rgb+=.05*air*day;
            rgb+=vec3(1.,.39,.16)*.08*exp(-15.*abs(mu));
        }
        result=vec4(rgb,1.);
    }
    if(giant){
        float depth=-dot(axis.xy,p)/(abs(axis.z)<.001?.001:axis.z);
        vec3 q=vec3(p,depth);
        float radius=length(q);
        if((r>1.||depth>z)&&radius>1.2&&radius<1.98){
            float shade=dot(q,light);
            float shadow=shade<0.?smoothstep(.92,1.08,length(q-light*shade)):1.;
            vec3 mineral=mix(vec3(.72,.55,.42),vec3(1.,.955,.86),field(vec2(radius*34.,seed)));
            vec3 ring=mineral*sunlight*(.097+.87*shadow);
            float alpha=ringBand(radius,seed);
            result=mix(result,vec4(ring,1.),alpha);
        }
    }
    return result;
}
vec4 celestial(vec4 col){
    vec2 p=col.xy*2.-1.;
    if(material<170.)return photosphere(p*5.,material-161.,false,lighting[9].y);
    if(material>=181.)return photosphere(p*5.,material-181.,true,col.b*100.);
    int kind=int(material-170.);
    return spheroid(p*(kind==1||kind==4?2.:1.28),kind,lighting[int(col.b*255.+.5)]);
}

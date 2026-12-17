// A continuous emission field in a region's own coordinates. It moves with
// the chart, including when the sky behind the sector stays at infinity.
float grain(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float field(vec2 p) {
    vec2 k=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(grain(k),grain(k+vec2(1.,0.)),u.x),
               mix(grain(k+vec2(0.,1.)),grain(k+1.),u.x),u.y);
}
float swirl(vec2 p) {
    float a=0.,b=.53;
    for(int i=0;i<5;i++){
        a+=b*field(p);
        p=mat2(1.7,-1.2,1.2,1.7)*p+5.23;
        b*=.5;
    }
    return a;
}
vec4 nebula(vec3 uv) {
    vec2 p=uv.xy*2.-1.;
    float radius=dot(p,p);
    if(radius>1.) return vec4(0.);
    vec2 q=vec2(5.5,2.9)*p+uv.z*31.7;
    vec2 warp=vec2(swirl(q*.67),swirl(q*.8+2.7))-.5;
    float veil=swirl(q+warp*2.35);
    float ember=swirl(q*2.64+5.*warp+veil*2.);
    float edge=1.-smoothstep(.42,1.,radius+.48*(veil-.5));
    float crest=1.-smoothstep(.025,.49,abs(p.y+.32*sin(4.5*p.x)+.9*warp.y));
    float density=edge*(.42+.64*crest)*(.37+.85*veil*veil);
    float filament=pow(max(0.,1.-abs(ember-.63)*2.),5.);
    float peak=smoothstep(.52,.77,ember*.62+veil*.38);
    vec3 cold=uv.z<.24?vec3(.24,.091,.058):uv.z<.56?vec3(.053,.151,.208):
              uv.z<.9?vec3(.126,.09,.19):vec3(.216,.135,.071);
    vec3 hot=uv.z<.24?vec3(1.,.51,.19):uv.z<.56?vec3(.28,.71,.76):
             uv.z<.9?vec3(.67,.52,.78):vec3(1.,.64,.25);
    vec3 fog=mix(cold,hot,peak*.58)+.22*filament*hot;
    fog+=pow(peak,3.)*vec3(.37,.31,.23);
    return vec4(fog,density*(1.-smoothstep(.77,1.,radius))*.76);
}

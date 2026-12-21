// The sky is a static procedural backdrop, baked once at the viewport's resolution.
// All selectable objects, their projected triangles and depth are supplied by C++.
const skyShader=`
precision highp float;
uniform vec2 size;
uniform float fieldSeed;
out vec4 color;
float noiseAt(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
    vec2 k=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(noiseAt(k),noiseAt(k+vec2(1.,0.)),u.x),
               mix(noiseAt(k+vec2(0.,1.)),noiseAt(k+1.),u.x),u.y);
}
float dust(vec2 p) {
    float a=0., b=.5;
    for(int i=0;i<6;i++) {
        a+=b*noise(p);
        p=mat2(1.7,-1.2,1.2,1.7)*p+5.23;
        b*=.5;
    }
    return a;
}
vec3 stars(vec2 p, float frequency, float radius) {
    vec2 k=floor(p*frequency);
    float v=noiseAt(k+23.2);
    vec2 d=fract(p*frequency)-.22-.56*vec2(noiseAt(k),noiseAt(k+18.));
    float l=length(d)/frequency/radius;
    float f=1.-smoothstep(.15,1.,l);
    if(v>.965) {
        f+=.21*exp(-.51*l)+.58*(1.-smoothstep(0.,3.8,l))*
           (1.-smoothstep(.0,.038,min(abs(d.x),abs(d.y))));
    }
    return mix(vec3(.48,.81,1.),vec3(1.,.79,.58),noiseAt(k+10.1))*f*v*v;
}
void main() {
    vec2 p=(gl_FragCoord.xy-.5*size)/size.y;
    bool atlas=fieldSeed<0.;
    float ang=fieldSeed*.81;
    p=mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*p;
    vec2 origin=vec2(16.1,2.1)+fieldSeed*1.16;
    // Granular unresolved stars behind cool dust and a faint copper rift.
    float seed=dust(p*3.+origin);
    float layer=dust(p*8.6+seed*1.1+8.9);
    float rift=dust(21.*p+vec2(seed*3.,layer));
    float veil=dust(59.*p+rift*1.5);
    float y=p.y-p.x*.39-.046+.64*(seed-.5)+.07*(rift-.5);
    float band=exp(-5.3*abs(y));
    float body=smoothstep(.22,.96,layer+rift*.28-.07);
    float silhouette=smoothstep(.475,.72,rift+.22*(veil-.45));
    float core=exp(-16.*abs(y+.17*(layer-.4)))*body;
    vec3 silk=mix(vec3(.527,.327,.191),vec3(.143,.283,.416),smoothstep(.31,.67,seed));
    vec3 sky=vec3(.009,.014,.028)+vec3(.017,.027,.049)*layer;
    sky+=silk*(band*body*.58+.23*core);
    sky+=vec3(.327,.284,.212)*core*(.44*veil+.1);
    sky*=1.-.73*silhouette*band;
    sky+=stars(p,113.,.00061)*(.24+.78*core)+.52*stars(p,52.,.001)
        +.57*stars(p+3.1,22.,.00149)+.71*stars(p-5.,7.,.0026);
    if(atlas){
        sky+=vec3(.127,.165,.18)*band*body;
        sky+=stars(p,91.,.0009)*(.28+.36*core);
    }
    sky*=1.-.34*smoothstep(.32,.98,length(p));
    sky+=(.013+.038*core)*(noiseAt(gl_FragCoord.xy)-.5);
    color=vec4(sky,1.);
}`

function renderer(canvas,game) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true})
  if(!gl)throw Error('Для этой сцены нужен WebGL 2. Проверьте аппаратное ускорение браузера.')
  function program(vertex,fragment) {
    const handle=gl.createProgram()
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type)
      gl.shaderSource(shader,'#version 300 es\n'+source)
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(handle,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(handle)
    if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle))
    return handle
  }
  const screen=`
    out vec2 tex;
    void main(){
      tex=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(tex*2.-1.,0.,1.);
    }`
  const sky=program(screen,skyShader)
  const copy=program(screen,'precision highp float; in vec2 tex; out vec4 color; uniform sampler2D background; void main(){color=texture(background,tex);}')
  const main=program(
    `layout(location=0) in vec3 p; layout(location=1) in vec4 c;
    uniform vec4 projection;
    uniform vec4 viewpoint;
    uniform int solidCount;
    uniform vec4 lighting[10];
    uniform bool lightPass;
    out vec4 col;
    out vec3 worldPos;
    out vec3 reliefNormal;
    flat out float material;
    flat out float cloud;
    void main(){
        gl_Position=vec4(p.xy,p.z*2.-1.,1.);
        col=c;
        // Exact inverse of geometry.inc. Only opaque tactical surfaces use
        // material IDs. Additive lights keep all 256 levels of alpha.
        vec2 screen=(p.xy-vec2(0.,.025))*projection.xy;
        float depth=(.5-p.z)/.003;
        vec2 yz=mat2(-.78,.626,.626,.78)*vec2(screen.y,depth)/(.78*.78+.626*.626);
        worldPos=vec3(viewpoint.xy+mat2(projection.z,-projection.w,projection.w,projection.z)*vec2(screen.x,yz.x),yz.y);
        // See view/chart.inc. Cloud quads reserve depth 15/16 and alpha 0.
        cloud=p.z==.9375 && c.a==0.?1.:0.;
        // Transparent black vertices carry contact shadows, all other
        // translucent geometry emits light. 239 denotes tactical guides.
        material=gl_VertexID<solidCount?floor(255.*c.a+.5):
            (cloud==0. && c.rgb==vec3(0.)?257.:256.);
        if(lighting[9].w==2.){
            cloud=0.;
            if(p.z==1.){
                material=213.;
                worldPos=p;
                if(lightPass)gl_Position=vec4(2.,2.,2.,1.);
                return;
            }
            worldPos=vec3(p.xy,(.5-p.z)*256.);
            if(material==201.){
                vec3 n=normalize(worldPos);
                vec3 east=abs(n.y)>.9999999?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x));
                float slopes=floor(c.b*255.+.5);
                vec2 grad=(vec2(mod(slopes,16.),floor(slopes/16.))-7.)/7.;
                reliefNormal=east*grad.x+cross(n,east)*grad.y+n*sqrt(max(.0,1.-dot(grad,grad)));
            }
            if(lightPass){
                vec2 sun=vec2(dot(worldPos,lighting[6].xyz)-lighting[6].w,
                              dot(worldPos,lighting[7].xyz)-lighting[7].w);
                gl_Position=vec4(sun/lighting[2].w,-dot(worldPos,lighting[5].xyz)/128.,1.);
            }else{
                vec3 rel=worldPos-lighting[1].xyz;
                float z=-dot(rel,lighting[4].xyz);
                vec2 uv=vec2(dot(rel,lighting[2].xyz),dot(rel,lighting[3].xyz));
                gl_Position=vec4(uv*projection.xy+vec2(0.,z*projection.z),z*1.0001-.5,z);
            }
            return;
        }
        // The analytic sphere and ring pass reserves one exact depth.
        if((p.z==.5078125 || p.z==.5625) && c.a>.62 && c.a<.79)material=floor(255.*c.a+.5);
        if(material==247.){
            vec2 uv=(p.xy-viewpoint.xy)*projection.xy;
            vec2 arm=viewpoint.zw/dot(viewpoint.zw,viewpoint.zw);
            vec2 side=mat2(-arm.y,arm.x,arm.x,arm.y)*vec2(uv.y,depth);
            worldPos=vec3(mat2(projection.z,-projection.w,projection.w,projection.z)*vec2(uv.x,side.x),side.y);
        }
        if(material==248.)worldPos=p;
        if(lightPass){
            vec2 sun=worldPos.xy+worldPos.z*vec2(1.31,.83);
            sun=lighting[9].w>0.?(sun-lighting[9].xy)/lighting[8].w:sun/24.;
            gl_Position=(material==239.||material==248.)?vec4(2.,2.,2.,1.):vec4(sun,-worldPos.z/16.,1.);
        }
    }`,
    `precision highp float;
    uniform vec4 viewpoint;
    uniform vec4 projection;
    uniform float environment;
    uniform bool lightPass;
    uniform highp sampler2D occlusion;
    uniform highp sampler2D radiance;
    uniform highp sampler2D survey;
    in vec4 col;
    in vec3 worldPos;
    in vec3 reliefNormal;
    flat in float material;
    flat in float cloud;
    out vec4 color;
    /*nebula*/
    /*stellar*/
    /*world*/
    /*ship*/
    /*suit*/
    /*port*/
    /*ground*/
    void main(){
        if(lightPass){color=vec4(0.);return;}
        if(lighting[9].w==2. && material<256.){color=landfall(col,worldPos);return;}
        if(district() && material<256. && worldPos.z< -15.){color=vec4(.85*districtAir(worldPos),1.);return;}
        if(material>=160. && material<=199.)color=celestial(col);
        else if(material>=256.){
            vec4 source=cloud>0.?nebula(col.rgb):col;
            color=vec4(source.rgb*source.a,material==257.?source.a:0.);
        }
        else if(material>=201. && material<=232.)color=geology(col,worldPos);
        else if(material>=233. && material<=238.)color=suitFinish(col.rgb,worldPos);
        else if(material==239.)color=vec4(col.rgb,1.);
        else if(material==241.){
            vec3 deck=castIron(col.rgb,worldPos,terrainShadow(worldPos));
            color=vec4(mix(col.rgb,deck,.76),1.);
        }
        else if(material==240. && district())color=vec4(distantWorks(col.rgb,worldPos),1.);
        else if(material==242.)color=workFloor(col.rgb,worldPos);
        else if(material>=243. && material<=246.)color=shipMetal(col,worldPos);
        else if(material==247.&&lighting[9].w==-2.)color=cabinMetal(col.rgb,worldPos);
        else if(material==247.)color=lighting[9].w<0.?quayMetal(col.rgb,worldPos):yardMetal(col.rgb,worldPos);
        else if(material==248.)color=lighting[9].w<0.?quaySky(worldPos.xy):yardSky(worldPos.xy);
        else if(material>=249. && material<=254.)color=studioFinish(col.rgb);
        else color=col;
        if(isYard() && (material<233.||material>243.) && material>=201. && material<=246.)
            color.rgb=yardBounce(color.rgb,worldPos);
        if(district()){
            if(material<233. || material>241.)color=districtMist(color,worldPos);
        }else if(lighting[9].w>0. && material>=201. && material<=246. && (material<233.||material>239.))
            color.rgb=fieldMist(color.rgb,worldPos.xy);
    }`)
  const uniforms=['projection','viewpoint','solidCount','lightPass','occlusion','environment','lighting[0]'].map(k=>gl.getUniformLocation(main,k))
  // Orthographic depth in the sun's basis. A separate texture unit keeps
  // the sky atlas intact across scene switches and portrait captures.
  const light=gl.createFramebuffer(),depth=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,depth)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1536,1536,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.NEAREST)
  gl.bindFramebuffer(gl.FRAMEBUFFER,light)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,depth)
  // Reflected light, soot and shelter. In an explored district the light
  // map can also change when the crew surveys a room.
  gl.activeTexture(gl.TEXTURE2)
  const radiance=gl.createTexture(),lightMap=gl.getUniformLocation(main,'radiance')
  gl.bindTexture(gl.TEXTURE_2D,radiance)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,256,160)
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR)
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE)
  // One byte per hex. Interpolate at the three nearest axial centres in
  // the shader, without filtering between staggered texture rows.
  gl.activeTexture(gl.TEXTURE3)
  const surveyMap=gl.getUniformLocation(main,'survey')
  const lastSurvey=new Uint8Array(39*29)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,39,29)
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.NEAREST)
  let generation,owner
  gl.activeTexture(gl.TEXTURE0)
  const texture=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  const batch=gl.createVertexArray()
  gl.bindVertexArray(batch)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,16,0)
  gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,true,16,12)
  gl.bindVertexArray(null)
  gl.depthFunc(gl.LEQUAL)
  // Premultiplied black darkens the ground. Zero output alpha adds radiance.
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  let backgroundSeed=0
  function resize(w,h){
    const dpr=Math.min(devicePixelRatio||1,2)
    canvas.width=Math.round(w*dpr)
    canvas.height=Math.round(h*dpr)
    gl.viewport(0,0,canvas.width,canvas.height)
    bakeSky(backgroundSeed)
  }
  function bakeSky(value){
    backgroundSeed=value
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(sky)
    gl.uniform2f(gl.getUniformLocation(sky,'size'),canvas.width,canvas.height)
    gl.uniform1f(gl.getUniformLocation(sky,'fieldSeed'),value)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    // With alpha:false the default buffer supplies only RGB. Requesting
    // RGBA here gives INVALID_OPERATION on WebKit and loses the sky.
    gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,canvas.width,canvas.height,0)
  }
  function geometry(count,width=canvas.width,height=canvas.height,source=game){
    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(main)
    gl.bindVertexArray(batch)
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(source.memory.buffer,source.mesh(),count*16),gl.STREAM_DRAW)
    const solid=source.opaqueCount()
    const transform=new Float32Array(source.memory.buffer,source.worldView(),48)
    const district=transform[47]===1&&transform[46]===19
    if(district){
      const pixels=new Uint8Array(source.memory.buffer,transform[8],lastSurvey.length)
      // Avoid rewriting a texture the previous frame may still be using.
      // A load can change the mask without changing the turn number.
      for(let i=0;i<pixels.length;i++)if(pixels[i]!==lastSurvey[i]){
        gl.activeTexture(gl.TEXTURE3)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,39,29,gl.RED,gl.UNSIGNED_BYTE,pixels)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
        gl.activeTexture(gl.TEXTURE0)
        gl.uniform1i(surveyMap,3)
        lastSurvey.set(pixels)
        break
      }
    }
    if(transform[47]===1&&(transform[46]===1||district)&&transform[37]&&
       (generation!==transform[38]||owner!==source)){
      gl.activeTexture(gl.TEXTURE2)
      const pixels=new Uint8Array(source.memory.buffer,transform[37],256*160*4)
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,160,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1i(lightMap,2)
      generation=transform[38]
      owner=source
    }
    gl.uniform4fv(uniforms[0],transform.subarray(0,4))
    gl.uniform4fv(uniforms[1],transform.subarray(4,8))
    gl.uniform4fv(uniforms[6],transform.subarray(8))
    gl.uniform1i(uniforms[2],solid)
    const first=new Uint8Array(source.memory.buffer,source.mesh()+15,1)[0]
    gl.uniform1f(uniforms[5],first)
    if(district||(first>=201&&first<=232)||first===243||first===247){
      gl.bindFramebuffer(gl.FRAMEBUFFER,light)
      gl.viewport(0,0,1536,1536)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.uniform1i(uniforms[3],1)
      gl.uniform1i(uniforms[4],0)
      gl.drawArrays(gl.TRIANGLES,0,solid)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.viewport(0,0,width,height)
      gl.uniform1i(uniforms[3],0)
      gl.uniform1i(uniforms[4],1)
    }
    // The distant works draw first. Their depth remains valid while the
    // last surveyed floor fragments dissolve into them at the frontier.
    if(district)gl.enable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES,0,solid)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES,solid,count-solid)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.bindVertexArray(null)
  }
  let duel
  function paint(count){
    const view=new Float32Array(game.memory.buffer,game.worldView(),48)
    if(count&&view[47]===31){
      duel??=navalRenderer(gl,program,batch,light)
      return duel(game,view,count)
    }
    const value=view[46]
    if(count&&value!==backgroundSeed)bakeSky(value)
    gl.disable(gl.DEPTH_TEST)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.useProgram(copy)
    gl.drawArrays(gl.TRIANGLES,0,3)
    if(count)geometry(count)
  }
  // Portraits can update mid-turn. A private target preserves the main
  // drawing buffer, depth and viewport, even while the field is paused.
  let studio
  function portrait(slot,source,engine=game,fitting){
    const count=fitting?engine.drawFitting(slot,...fitting):engine.drawPortrait(slot,source)
    if(!count)return ''
    const side=384
    if(!studio){
      const target=gl.createFramebuffer(),sheet=document.createElement('canvas')
      sheet.width=sheet.height=side
      const ctx=sheet.getContext('2d')
      gl.bindFramebuffer(gl.FRAMEBUFFER,target)
      for(const [format,point] of [[gl.RGBA8,gl.COLOR_ATTACHMENT0],[gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
        const buffer=gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER,buffer)
        gl.renderbufferStorage(gl.RENDERBUFFER,format,side,side)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,point,gl.RENDERBUFFER,buffer)
      }
      gl.bindRenderbuffer(gl.RENDERBUFFER,null)
      studio={target,sheet,ctx,pixels:new Uint8Array(side*side*4),frame:ctx.createImageData(side,side)}
    }
    const {target,sheet,ctx,pixels,frame}=studio
    try{
      gl.bindFramebuffer(gl.FRAMEBUFFER,target)
      gl.viewport(0,0,side,side)
      gl.clearColor(.098,.11,.125,1)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      geometry(count,side,side,engine)
      gl.readPixels(0,0,side,side,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const row=side*4
      for(let y=0;y<side;y++)frame.data.set(pixels.subarray(y*row,(y+1)*row),(side-1-y)*row)
      ctx.putImageData(frame,0,0)
      return sheet.toDataURL()
    }finally{
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.clearColor(0,0,0,0)
    }
  }
  // Capture before the chart paints, so a spin reuses the live WebGL
  // context, its shadow map and shaders. No second animation loop or clock.
  function capture(target,draw){
    const w=target.width,h=target.height
    try{
      gl.viewport(0,0,w,h)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      geometry(draw(w,h),w,h)
      target.getContext('2d').drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h)
    }finally{
      gl.viewport(0,0,canvas.width,canvas.height)
    }
  }
  const yard=(target,id,yaw,elevation)=>capture(target,(w,h)=>game.drawYard(w,h,id,yaw,elevation))
  const cabin=target=>capture(target,game.drawCabin)
  const port=target=>capture(target,game.drawPort)
  return {resize,paint,portrait,yard,cabin,port}
}

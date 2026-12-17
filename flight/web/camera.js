// Orthographic camera in CSS pixels. Match the view's portable sin approximation,
// including the slight non-unit length of its two basis vectors.
function orbitCamera({fit=(w,h)=>Math.min(w/58,h/52),min=.25,max=7,limitX=990000,limitZ=990000}={}){
  const centerY=.4875, tilt=.78
  let w,h,unit,zoom,x=0,z=0,c=1,s=0,angle=0
  // Only tactical auto-framing calls glide(). Picking always uses the
  // current pose. A manual gesture immediately takes over at that pose.
  let travel=null
  function stop(){travel=null}
  function glide(aim){
    stop()
    const from={x,z,zoom}
    aim()
    if(x===from.x&&z===from.z&&zoom===from.zoom)return
    const distance=Math.hypot(x-from.x,z-from.z)*from.zoom
    travel={from,to:{x,z,zoom},elapsed:0,duration:.32+Math.min(.46,.48*distance/Math.min(w,h))}
    x=from.x;z=from.z;zoom=from.zoom
  }
  function tick(dt){
    if(!travel)return
    travel.elapsed+=dt
    const {from,to,elapsed,duration}=travel
    const t=Math.min(1,elapsed/duration),f=t*t*(3-2*t)
    x=from.x+(to.x-from.x)*f
    z=from.z+(to.z-from.z)*f
    zoom=from.zoom+(to.zoom-from.zoom)*f
    if(t===1)stop()
  }
  function rotate(a){
    stop()
    angle=a%(2*Math.PI)
    function wave(t){
      t-=2*Math.PI*Math.round(t/(2*Math.PI))
      const q=t*(1.27323954-.405284735*Math.abs(t))
      return q*(.775+.225*Math.abs(q))
    }
    c=wave(angle+Math.PI/2)
    s=wave(angle)
  }
  function resize(width,height){
    stop()
    w=width;h=height
    const ratio=zoom/unit||1
    unit=fit(w,h)
    zoom=unit*ratio
  }
  function home(px,pz){
    zoom=unit;x=px;z=pz;rotate(0)
  }
  function project(px,pz){
    return [w/2+((px-x)*c-(pz-z)*s)*zoom,h*centerY+((pz-z)*c+(px-x)*s)*tilt*zoom]
  }
  function world(u,v){
    const den=zoom*(c*c+s*s)
    const a=(u-w/2)/den,b=(v-h*centerY)/(tilt*den)
    return [x+a*c+b*s,z+b*c-a*s]
  }
  function bound(t,limit){return Math.max(-limit,Math.min(limit,t))}
  function pan(dx,dy){
    stop()
    const [a,b]=world(w/2-dx,h*centerY-dy)
    x=bound(a,limitX);z=bound(b,limitZ)
  }
  function scale(f,u=w/2,v=h*centerY){
    stop()
    const before=world(u,v)
    zoom=Math.min(unit*max,Math.max(unit*min,zoom*f))
    const after=world(u,v)
    x=bound(x+before[0]-after[0],limitX);z=bound(z+before[1]-after[1],limitZ)
  }
  function follow(px,pz){
    const [u,v]=project(px,pz)
    function margin(value,limit){return Math.min(limit,Math.max(-limit,value))-value}
    pan(margin(u-w/2,w*.32),margin(v-h*centerY,h*.28))
  }
  return {resize,home,project,world,scale,rotate,pan,follow,glide,stop,tick,
    get gliding(){return !!travel},
    get view(){return [w,h,x,z,zoom,angle]},
    get angle(){return angle},get zoom(){return zoom},get ratio(){return zoom/unit}}
}
// Once a pointer pans, rotates, or combines with a second pointer it can
// never issue a course command on release, even back at its starting point.
function gesture(e){
  const {clientX:a,clientY:b,pointerId:id}=e
  const rotate=e.button===2||e.shiftKey
  let moved=false,used=rotate||e.button!==0||!e.isPrimary,x=a,y=b
  const at=(u,v)=>Math.hypot(u-a,v-b)>4
  return {
    id,
    cancel(){used=moved=true},
    rightClick(u,v){return e.isPrimary&&e.button===2&&!moved&&!at(u,v)},
    move(u,v){
      moved=moved||at(u,v)
      used=used||moved
      if(!used)return
      const step={dx:u-x,dy:v-y,rotate}
      x=u;y=v
      return step
    },
    click(u,v){return !used&&!at(u,v)}
  }
}

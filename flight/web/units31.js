// Display scale for ship combat only. Keep the simulation and chart in
// their own units. One step of the throttle can be just 0.015 km/s.
function navalValue(value){
  const km=value/10
  if(km&&Math.abs(km)<.001)return km<0?'>−0,001':'<0,001'
  return String(+km.toFixed(3)).replace('.',',').replace('-','−')
}
const navalSpeed=value=>navalValue(value)+' км/с'
// Keep the target marker steady at long range, retain fine gaps near docking.
const navalDistance=value=>navalValue(Math.abs(value)>=10?Math.round(value):value)+' км'

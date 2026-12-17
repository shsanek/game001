// The display cache is keyed by permanent identity and by equipped items.
// The comparison is an independent image. Moving a spare or changing the
// queue position never invalidates the actual wearer.
const portraitCache=new Map()
function outfitPortrait(element,slot,battle=false,engine=game){
  if(!element||typeof gpu==='undefined'||!gpu.portrait)return
  const pirate=battle&&engine.readGame(F.UNIT,slot,F.SIDE)===F.PIRATES
  const species=pirate?engine.readGame(F.UNIT,slot,F.SPECIES):0
  if(species&&engine.readGame(F.UNIT,slot,F.CELL)<0){
    element.style.backgroundImage='none'
    return
  }
  const id=species?'species'+species+'-'+engine.readGame(F.UNIT,slot,F.WILD_FORM):pirate?'p'+slot+'-'+engine.readGame(F.UNIT,slot,F.FOE_ROLE):engine.readGame(F.PERSON,slot,F.PERSON_ID)
  const item=battle?engine.itemInfo:engine.personItem
  const state=species?[engine.readGame(F.UNIT,slot,F.WILD_FORM),engine.readGame(F.UNIT,slot,F.WILD_PHASE)]:[F.HELMET,F.SUIT,F.MODULE].flatMap(s=>{
    const kind=item(slot,s,F.KIND)
    return [kind,engine.readGame(F.CATALOG,kind,F.GEAR_TIER),item(slot,s,F.CONDITION),item(slot,s,F.MAX_CONDITION)]
  })
  if(!species)state.push(item(slot,F.BATTERY,F.CONDITION)>0)
  if(!pirate)state.push(engine.readGame(F.PERSON,slot,F.PROFILE_ID))
  const signature=state.join('/')
  let image=portraitCache.get(id)
  if(image?.signature!==signature){
    image={signature,url:gpu.portrait(slot,battle?F.UNIT:F.PERSON,engine)}
    if(!image.url){element.style.backgroundImage='none';return}
    portraitCache.set(id,image)
    if(portraitCache.size>48)portraitCache.delete(portraitCache.keys().next().value)
  }
  element.style.backgroundImage='url("'+image.url+'")'
  element.style.backgroundSize='100% 100%'
}
function fittingPortrait(element,member,source,index,slot){
  if(typeof gpu==='undefined'||!gpu.portrait)return
  const url=gpu.portrait(member,F.PERSON,game,[source,index,slot])
  if(!url)return outfitPortrait(element,member)
  element.style.backgroundImage='url("'+url+'")'
  element.style.backgroundSize='100% 100%'
}

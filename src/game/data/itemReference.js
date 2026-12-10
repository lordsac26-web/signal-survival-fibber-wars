import { createGenerator } from '@/game/data/generation';
import { PASSIVE_CATALOG } from '@/game/data/passiveCatalog';
import { DEPLOYABLES } from '@/game/data/structures';
import { scaleItem } from '@/game/items/itemScaling';
export function weaponReference(archetype){
  const item=createGenerator(42).weapon(0,[archetype],'common');
  return scaleItem({...item,name:archetype[1],baseStats:{...item.baseStats,mods:[]}},'common');
}
export const passiveReferences = () => PASSIVE_CATALOG.map((entry,index)=>({
  id: entry.id,
  title: entry.name,
  icon: entry.icon,
  item: createGenerator(index+19).catalogPassive(0,undefined,'common',entry.id),
  body: `${entry.desc} Tags: ${entry.tags.join(', ')}.${entry.buildDefining?' Build-defining tradeoff.':''} Two copies of this exact name at the same tier combine; drawbacks scale gently with tier.`
}));
export const deployableReferences = () => DEPLOYABLES.map(d=>({id:d.id,title:d.name,icon:d.icon,item:scaleItem({...d,deploy:true,deployId:d.id,rarity:'common',baseStats:{mods:[]}},'common'),body:d.desc}));
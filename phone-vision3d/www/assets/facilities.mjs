
// Only attach roadside facilities to a known, single-level road node.
export function surfaceNode(net,key){
  const refs=net.nodes.get(key);
  return refs?.length && refs.every(({way})=>way.level===0 && !way.deck && !way.vague) && net.arms(key)<=2;
}

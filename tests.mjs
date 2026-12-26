import test from 'node:test'
import assert from 'node:assert/strict'
import {availability,quote,sell,advance} from './src/domain.ts'
import {adminPath} from './src/lib/navigation.ts'
const s={id:'x',qty:2,threshold:2,made:true,days:2,quota:1}
const b={bag:[],orders:[],fee:500,limit:12000,products:[{name:'Hoodie',variants:[s],photos:['sample'],cost:6900,active:true}]}
const l={sku:'x',unit:6900,mode:'stock',days:0,n:2}
const paid=sell(b,[l],'first','key')
const pre={...l,n:1,mode:'atelier',days:2}
const made=sell(paid,[pre],'second','key')
test('seuil',()=>assert.equal(availability(s).label,'Solo quedan 2'))
test('pas de survente',()=>assert.throws(()=>quote(b,[{...l,n:3}])))
test('rupture bascule',()=>assert.equal(availability(paid.products[0].variants[0]).mode,'atelier'))
test('aucun changement silencieux du délai',()=>assert.throws(()=>quote(paid,[{...l,n:1}])))
test('refuser un prix client périmé',()=>assert.throws(()=>quote(b,[{...l,unit:1}])))
test('délai accepté et frais',()=>assert.equal(made.orders[0].total,7400))
test('port offert',()=>assert.equal(paid.orders[0].total,13800))
test('plafond atelier',()=>assert.throws(()=>quote(made,[pre])))
test('rejeu',()=>assert.equal(sell(paid,[l],'first','key'),paid))
test('étape périmée',()=>assert.throws(()=>advance(paid,paid.orders[0].id,2)))
test('pas d’emballage avant réception',()=>assert.throws(()=>advance(advance(made,made.orders[0].id,0),made.orders[0].id,1)))
test('masquage public',()=>assert.throws(()=>quote({...b,products:[]},[l])))
test('navigation admin conserve la route privee pour tous les onglets',()=>{
  const sections=['resumen','pedidos','productos','categorias','entregas','ajustes']
  assert.deepEqual(sections.map(adminPath),sections.map(section=>`sgl7f3c9a2d/${section}`))
})

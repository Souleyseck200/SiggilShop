const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--no-sandbox']});let errors=[];try{
const c=await b.newContext({viewport:{width:390,height:844},locale:'es-ES'}),p=await c.newPage()
p.setDefaultTimeout(4500)
p.on('response',r=>{if(r.status()>399)console.log('Failed url',r.url().slice(0,120))});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
const snap=async n=>{await p.waitForTimeout(500);await p.screenshot({path:n+'.png'});const w=await p.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);console.log(n,w);assert(w[0]<=w[1]+1)}
const tap=async(t)=>p.getByText(t,{exact:true}).first().click()
const url=process.env.NET?'http://127.0.0.1:4173/':require('url').pathToFileURL(require('path').resolve('dist/index.html')).href
await p.goto(url);await snap('home');await p.setViewportSize({width:1360,height:880});await snap('desktop');await p.setViewportSize({width:360,height:780});await tap('Ver todo');await snap('explore')
const nav=async x=>{await p.goto(url+'#/'+x);await p.waitForTimeout(350)}
await nav('producto/01');await snap('detail');await tap('M');await snap('product')
await p.getByTitle('Añadir a favoritos').first().click();await tap('Añadir a la bolsa');await p.getByTitle('Bolsa',{exact:true}).click();await snap('cart')
await p.getByLabel('Aumentar cantidad').click();await tap('Tramitar pedido')
for(const [i,v] of ['Prueba Demo','600000000','Calle Test 1','','28001'].entries())await p.locator('input').nth(i).fill(v)
await tap('Revisar pedido');await p.getByRole('checkbox').check();await tap('Simular pedido y pago');await p.waitForTimeout(1400);await snap('paid');await tap('Seguir pedido');await p.waitForTimeout(450);const track=p.url();console.log('tracking ok',track.includes('seguimiento'))
await nav('producto/01');await tap('M');await p.getByText(/Preparación en 2 días/).first().waitFor();await nav('admin');await snap('adminM');await p.setViewportSize({width:1400,height:850});await snap('adminD')
await p.getByText(/^SG-/).first().click();await tap('Validar y preparar');await tap('Confirmar embalaje');await tap('Iniciar reparto');await snap('dispatch')
if(process.env.NET){const alt=await b.newPage({geolocation:{latitude:40.4168,longitude:-3.7038,accuracy:12},permissions:['geolocation']});alt.setDefaultTimeout(8000);await alt.goto(track);await alt.getByRole('heading',{name:'En camino'}).waitFor();await alt.getByText('Compartir mi ubicación',{exact:true}).click();await p.getByText('Copiar coordenadas').waitFor({timeout:11000});console.log('GPS simulé visible admin');await tap('Avisar de llegada');await alt.getByRole('alert').waitFor();console.log('two contexts arrival passed');await alt.close()}
await nav('admin/productos');await p.getByTitle('Editar',{exact:true}).first().click();await snap('editor')
await nav('admin/categorias');await p.getByLabel('Nueva categoría').fill('Test');await tap('Guardar');await p.getByText('Test · 0').waitFor()
console.log('OK')
}finally{console.log(errors);await b.close()}})().catch(e=>{console.error(e.message.slice(0,750));process.exitCode=1})


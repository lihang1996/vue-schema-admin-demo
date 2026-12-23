// 在干净副本的 Demo 根目录执行。仅使用随机临时文件，绝不重置已有业务数据。
const {chromium} = require('playwright-core')
const {spawn,execFileSync} = require('node:child_process')
const {once} = require('node:events')
const {setTimeout: delay} = require('node:timers/promises')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const folder = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'k08-browser-'))
const file = folder+'/demo.json'
const env = {...process.env,VSA_DATA_FILE:file,VSA_PORT:'18742',VSA_AUTH_SECRET:require('node:crypto').randomUUID(),VSA_DEMO_FAULTS:''}
const data = () => JSON.parse(fs.readFileSync(file)).workspaces.east
const api = 'http://127.0.0.1:18742'
const web = 'http://localhost:18743/admin/'
let server, preview, browser
async function start(args,url,faults=''){
  const child=spawn(process.execPath,args,{env:{...env,VSA_DEMO_FAULTS:faults},stdio:'inherit'})
  for(let i=0;i<100;i++){
    await delay(100)
    if(child.exitCode!==null) throw Error('服务退出')
    if(await fetch(url).then(r=>r.ok,()=>false)) return child
  }
  child.kill()
  throw Error('启动超时')
}
async function stop(child){
  if(child && child.exitCode===null && !child.signalCode){const closed=once(child,'exit'); child.kill(); await closed}
}
async function reset(faults=''){
  await stop(server)
  execFileSync(process.execPath,['scripts/data.ts',fs.existsSync(file)?'reset':'init'],{env,stdio:'inherit'})
  server=await start(['serve.ts'],api+'/api/v1/health',faults)
}
async function login(user='supervisor',next='/admin/products/P-1001'){
  const p=await browser.newPage({viewport:{width:1440,height:960}})
  p.setDefaultTimeout(6000)
  await p.goto(web+'login.html?next='+encodeURIComponent(next))
  await p.fill('#username',user)
  await p.fill('#password','demo')
  await p.click('.submit')
  await p.waitForURL(url=>url.href.startsWith(web)&&!url.href.includes('login.html'))
  await p.getByText('有机燕麦片 500g',{exact:false}).first().waitFor()
  return p
}
async function adjust(p,n){
  await p.locator('.vsa-detail__actions').getByText('调整库存').click()
  await p.fill('.adjust input[type=number]',String(n))
  await p.fill('.adjust input[type=text]','盘点差异')
  await p.getByText('12 → '+(12-n),{exact:false}).first().waitFor()
}
const shot=(p,name)=>p.screenshot({animations:'disabled',path:__dirname+'/screenshots/'+name+'.png',fullPage:true})
async function check(){
  browser=await chromium.launch({channel:'chrome',headless:true})
  console.log('Chrome',browser.version())
  await reset()
  preview=await start(['node_modules/@lh199.123/vue-schema-admin/bin/vsa.mjs','preview','--port','18743','--api',api],web)
  const p=await login('supervisor','//example.invalid')
  assert.ok(p.url().startsWith(web))
  await p.getByText('有机燕麦片 500g',{exact:true}).first().click()
  await p.locator('.ledger').waitFor()
  const q=await login()
  await adjust(q,1)
  await adjust(p,3)
  assert.equal(data().products[0].stock,12)
  await shot(p,'18-reviewed-preview')
  await p.getByText('确认减少 3 件').click()
  await p.locator('.ledger').getByText(/12 → 9/).first().waitFor()
  assert.equal(data().products[0].version,8)
  console.log('正常提交 12/7 → 9/8，焦点',await p.evaluate(()=>document.activeElement.textContent.trim().slice(0,30)))
  await q.getByText('确认减少 1 件').click()
  await q.getByText('按最新库存重新预览',{exact:true}).click()
  await q.getByText(/9 → 8/).first().waitFor()
  assert.equal(data().ledger.length,1)
  console.log('版本冲突，重新预览 9 → 8，流水 1')
  await p.locator('select').first().selectOption('south')
  await p.getByText(/版本 3/).first().waitFor()
  assert.match(await p.locator('.ledger').innerText(),/60/)
  const op=await login('operator')
  await op.locator('.ledger').waitFor()
  assert.equal(await op.getByText('调整库存',{exact:true}).count(),0)
  console.log('切区华南 60/3，运营无调整入口，外站跳转被拦截')
  await reset()
  const a=await login()
  const b=await login('operator')
  async function request(page,path,method='GET',body,operation,workspace='east'){
    return page.evaluate(async ({path,method,body,operation,workspace})=>{
      const headers={authorization:'Bearer '+sessionStorage.getItem('vsa-demo.token'),'x-vsa-workspace':workspace}
      if(operation) headers['x-operation-id']=operation
      if(body) headers['content-type']='application/json'
      const response=await fetch('/api/v1/'+path,{method,headers,body:JSON.stringify(body)})
      return {status:response.status,body:await response.json()}
    },{path,method,body,operation,workspace})
  }
  const product='products/P-1001', adjustPath=product+'/adjustments'
  const body={direction:'decrease',quantity:3,version:7,reason:'盘点'}
  const write=(id,values=body)=>request(a,adjustPath,'POST',values,id)
  assert.equal((await request(a,'stock-alerts?threshold=15')).body.count,1)
  assert.equal((await request(a,'stock-alerts?threshold=10&view=main')).body.count,0)
  assert.equal((await request(a,product,'PATCH',{price:1,version:7})).status,403)
  assert.equal((await request(b,adjustPath,'POST',body,'op_browser_other')).status,403)
  for(const [path,method,values] of [[product,'GET'],[adjustPath,'POST',body],['operations/op_browser_other','GET']]){
    assert.equal((await request(b,path,method,values,'op_browser_other','south')).status,403)
  }
  const id='op_browser_k08'
  const parallel=await Promise.all(Array.from({length:5},()=>write(id)))
  assert.deepEqual(parallel.map(v=>v.status).sort(),[200,200,200,200,201])
  assert.equal((await write(id)).status,200)
  assert.equal((await write(id,{...body,quantity:4})).status,409)
  assert.equal((await write(id+'2')).status,409)
  assert.equal(data().ledger.length,1)
  assert.equal((await request(a,'stock-alerts?threshold=15')).body.count,1)
  assert.equal((await request(a,'stock-alerts?threshold=10&view=main')).body.count,1)
  console.log('浏览器 HTTP 阈值 15/10 计数 1/0 → 1/1，五次越权均 403，同键并发与重放仅写一次，改内容和旧版本均 409')
  await reset()
  const race=await Promise.all([write('browser_race_1'),write('browser_race_2')])
  assert.deepEqual(race.map(v=>v.status).sort(),[201,409])
  assert.equal(data().ledger.length,1)
  console.log('不同键相同版本并发 201/409')
  await reset('drop-response:1')
  const r=await login()
  let writes=0
  r.on('request',req=>{if(req.url().endsWith('/adjustments'))writes++})
  await adjust(r,3)
  await r.getByText('确认减少 3 件').click()
  await r.locator('.adjust').getByText(/结果尚未确认/).waitFor()
  await shot(r,'19-reviewed-unknown')
  const before=data()
  assert.equal(before.products[0].stock,9)
  assert.equal(before.ledger.length,1)
  await r.getByRole('button',{name:'稍后处理'}).click()
  await r.locator('.ledger').getByRole('button',{name:'重新核实'}).click()
  await r.locator('.ledger').getByText('已核实').waitFor()
  await r.getByText('版本 8',{exact:true}).first().waitFor()
  await shot(r,'20-reviewed-verified')
  const receiptPath='operations/'+before.ledger[0].operation
  const receipt=await request(r,receiptPath)
  assert.equal(receipt.body.result.after,9)
  await stop(server)
  server=await start(['serve.ts'],api+'/api/v1/health')
  await r.reload()
  await r.locator('.ledger').getByText(/12 → 9/).first().waitFor()
  assert.deepEqual(data(),before)
  assert.deepEqual(await request(r,receiptPath),receipt)
  assert.equal((await request(r,'stock-alerts?threshold=10')).body.count,1)
  assert.equal(writes,1)
  console.log('落盘断网→核实→重启回读，POST 1，流水 1，库存 9，版本 8，持久化内容一致')
}
check().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop(preview);await stop(server)})

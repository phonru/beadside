'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {browserTest}=require('../tools/browser.cjs');
const {verify}=require('./sheet.cjs');
const root=path.resolve(__dirname,'..'),tmp=path.join(root,'.studio','beadside-qa');
fs.mkdirSync(tmp,{recursive:true});
const input=path.resolve(process.argv[2]||path.join(root,'releases','beadside-1.0.0.html'));
const original=fs.readFileSync(input),copy=path.join(tmp,'desktop.html');fs.writeFileSync(copy,original);
browserTest(copy,async(page,context,url)=>{
  await context.setOffline(true);
  const q=s=>page.locator(s),text=s=>q(s).innerText(),click=s=>q(s).click(),fill=(s,v)=>q(s).fill(v);
  const key=k=>page.keyboard.press(k),choose=(s,v)=>q(s).selectOption(v);
  const shot=name=>page.screenshot({path:path.join(tmp,name+'.png'),fullPage:true});
  const wait=title=>q('#modalTitle').filter({hasText:title}).waitFor();
  const color=k=>'.color[data-hex="'+k+'"]';
  const file=(id,name,bytes)=>q(id).setInputFiles({name,mimeType:name.endsWith('json')?'application/json':'text/csv',buffer:Buffer.from(bytes)});
  const width=async(w,h=900)=>{
    await page.setViewportSize({width:w,height:h});
    const over=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('dialog[open],.panel'),el=>el.scrollWidth-el.clientWidth)]);
    a.ok(over.every(n=>n<2),'overflow '+w+' '+over);
  };
  async function download(id){
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:12000}),click(id)]);
    a.equal(await d.failure(),null);return fs.readFileSync(await d.path());
  }
  const project=async()=>JSON.parse((await download('#save')).toString('utf8'));
  const open=async data=>{await file('#project','project.json',JSON.stringify(data));await wait('打开工程');await click('#confirm');};
  await q('#canvas').waitFor();a.match(await text('#summary'),/570 颗/);
  a.equal(await q('.color').count(),9);a.equal(await text('#total'),'0 / 570 颗');
  await width(1440,980);await shot('desk');
  await width(990);await width(831);await width(390,830);await shot('mobile');await width(320);
  for(const id of ['#help','#import','#labels','#export','#reset']){
    await click(id);await width(320);await key('Escape');
  }
  await width(1360);const start=await project();
  await fill('#size','120');await click('#resize');a.match(await text('#pending'),/5–58/);
  await click('#export');a.ok(!await q('#modal').isVisible());a.match(await text('#pending'),/29 格/);
  await key('Escape');a.equal(await q('#size').inputValue(),'29');a.ok(!await q('#pending').isVisible());
  a.equal(start.state.cursor,47);await q('#canvas').press('Space');
  a.equal(await text('#total'),'1 / 570 颗');
  await click('#mirror');a.match(await text('#coords'),/31 列 · 原图第 9 列/);
  await choose('#board','1');a.match(await text('#scope'),/第 2 板/);
  const mirror=await project();a.deepEqual(mirror.state.done,[47]);a.equal(mirror.state.cursor,47);
  a.ok(mirror.state.mirror);a.ok(mirror.state.single);a.ok(await q('#ack').isVisible());
  await choose('#board','all');a.ok(!await q('#ack').isVisible());await choose('#board','1');
  a.ok(await q('#ack').isVisible());
  await click('#ack');a.equal(await text('#dirty'),'');
  await click('#undo');a.equal(await text('#total'),'0 / 570 颗');
  await click('#redo');a.equal(await text('#total'),'1 / 570 颗');
  await choose('#board','all');await click(color('#FFFFFF'));await click('#hide');await click('#codes');
  await click('#rowDone');await wait('核对本行');await click('#cancel');a.equal(await text('#total'),'1 / 570 颗');
  await click('#rowDone');await click('#confirm');const partial=await project();
  a.deepEqual(partial.state.hidden,['#FFFFFF']);a.ok(partial.state.done.length>1);
  for(const i of partial.state.done.slice(1))a.equal(start.grid.cells[i],'#FFFFFF');
  await click('#next');await key(' ');await click('#undo');
  a.deepEqual((await project()).state.done,partial.state.done);
  await click('#export');const zip=await download('#confirm');const result=await verify(page,zip,start.grid);
  a.deepEqual(result,{cells:1092,printed:479,blank:91});
  await click('#reset');await click('#confirm');a.equal(await text('#total'),'0 / 570 颗');
  await open(partial);a.deepEqual(await project(),partial);a.ok(await q('#undo').isDisabled());
  console.log('PASS offline artwork, scope, keyboard, hidden white, paired download, progress and project restore');
  await click('#import');await fill('#data','#FF0000,TRANSPARENT\n#FFFFFF');await click('#confirm');
  a.match(await text('#problem'),/列/);await key('Escape');a.deepEqual(await project(),partial);
  const loadCsv=async body=>{
    await click('#import');await file('#file','not-exported.csv',body);await wait('核对新格表');await click('#confirm');
  };
  const listed='\uFEFF'+[
    ['色板','原号 "示例"'],['图纸尺寸','7 × 2'],[],['色号','HEX','数量'],
    ['T01','#FFFFFF',3],['A2','#FFEEDD',2],['M5','#771100',1],[],['总颗数',6],[],
    ['逐格 HEX（空格不放豆）'],['#FFFFFF','','#ffeedd','','#ffffff','',''],['','#771100','','#FFEEDD','','#FFFFFF','']
  ].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  await loadCsv(listed);
  const originalMap=await project();
  a.equal(originalMap.grid.brand,'原号 "示例"');a.equal(originalMap.grid.cells.length,14);
  a.equal(originalMap.grid.cells.at(-1),null);a.equal(await text('#total'),'0 / 6 颗');
  a.match(await text('#cursor'),/T01/);a.equal(await q('.color').count(),3);
  for(const [body,pattern] of [[listed.replace('"总颗数","6"','"总颗数","4"'),/总颗数/],
    [listed.replace('"#FFFFFF","3"','"#FFFFFF","4"'),/清单/],['T01,#FFFFFF,42',/颜色值/],
    ['#001122,\n#334455,TRANSPARENT',/空位/],[Buffer.from([255,245,0]),/UTF-8/],[Buffer.alloc(524289),/512 KiB/]]){
    await click('#import');await file('#file','bad.csv',body);await wait('没有替换图纸');
    a.match(await text('#body'),pattern);await key('Escape');
    a.deepEqual(await project(),originalMap);
  }
  const corrupt=structuredClone(originalMap);corrupt.state.done=[1];
  await file('#project','broken.json',JSON.stringify(corrupt));await wait('没有替换图纸');
  a.match(await text('#body'),/空位/);await click('#cancel');
  await click('#labels');await fill('#chart','T01,#FFEEDD');await click('#confirm');
  a.match(await text('#problem'),/多种颜色/);await fill('#chart','A01,#ffffff\nK38,#FEFEFE');
  await click('#confirm');await wait('核对精确匹配');a.match(await text('#body'),/本图匹配 1 色/);await click('#confirm');
  a.match(await text('#cursor'),/A01/);await click('#undo');a.match(await text('#cursor'),/T01/);
  await click('#redo');a.match(await text('#cursor'),/A01/);
  await fill('#size','5');await click('#resize');a.equal(await q('#size').inputValue(),'5');
  a.ok(!await q('#pending').isVisible());await click('#mirror');await choose('#board','1');
  await q('#canvas').press('ArrowLeft');a.match(await text('#cursor'),/空位/);
  a.ok(await q('#mark').isDisabled());await key('Space');a.equal(await text('#total'),'0 / 6 颗');
  await key('ArrowRight');await key('Enter');
  const one=await project();a.deepEqual(one.state.done,[0]);a.equal(one.state.size,5);
  await click('#front');a.equal(await q('#board').inputValue(),'0');a.match(await text('#cursor'),/已放/);
  await click('#quick');await click('#fit');
  const pos=await q('#stage').boundingBox(),pitch=(pos.width-46)/5;
  await page.mouse.click(pos.x+23+pitch*2.5,pos.y+23+pitch*.5);
  a.deepEqual((await project()).state.done,[0,2]);
  await click(color('#FFFFFF'));await page.mouse.click(pos.x+23+pitch*2.5,pos.y+23+pitch*.5);
  a.deepEqual((await project()).state.done,[0,2]);
  await click('#export');const narrow=await download('#confirm');
  a.deepEqual(await verify(page,narrow,one.grid),{cells:14,printed:6,blank:0});
  const kept=await project();
  await page.evaluate(()=>{
    const read=File.prototype.arrayBuffer;
    File.prototype.arrayBuffer=function(){
      File.prototype.arrayBuffer=read;
      return new Promise((resolve,reject)=>{
        window.go=async()=>{try{resolve(await read.call(this));}catch(e){reject(e);}};
      });
    };
  });
  await click('#import');await file('#file','late.csv','#123456');await wait('正在核对本机文件');await click('#cancel');
  await click('#help');await page.evaluate(()=>window.go());a.equal(await text('#modalTitle'),'跟拼说明');
  await click('#cancel');a.deepEqual(await project(),kept);
  await loadCsv('\ufeff#FFFFFF,TRANSPARENT,#000000\r\nTRANSPARENT,#FFFFFE,TRANSPARENT\r\n');
  a.equal(await text('#total'),'0 / 3 颗');a.equal(await q('.color').count(),3);
  await click('#import');await fill('#data','#234567');await click('#confirm');await click('#confirm');
  await click('#mark');a.equal(await text('#total'),'1 / 1 颗');a.ok(await q('#next').isDisabled());
  await click('#undo');a.equal(await text('#total'),'0 / 1 颗');
  const colors=Array.from({length:96},(_,i)=>'#'+(0x1A4200+1000*i).toString(16).padStart(6,'0'));
  const maximum=Array.from({length:120},(_,y)=>Array.from({length:120},(_,x)=>colors[(x+y*120)%96]).join(',')).join('\r\n');
  await loadCsv(maximum);a.equal(await text('#total'),'0 / 14400 颗');a.equal(await q('.color').count(),96);
  await width(320);await click('#mirror');await click('#jump');await q('#canvas').press('End');
  await key('Space');a.deepEqual((await project()).state.done,[0]);
  await click('#rowDone');await click('#confirm');a.equal(await text('#total'),'120 / 14400 颗');
  await click('#undo');a.equal(await text('#total'),'1 / 14400 颗');
  await fill('#size','5');await click('#resize');await choose('#board','575');await click('#next');await key('Enter');
  const large=await project();
  a.equal(large.state.done.length,2);a.ok(large.state.done[1]>=115*120);
  await width(1150);await open(large);a.deepEqual(await project(),large);
  await width(320);await choose('#board','all');await click('#fit');a.ok(await q('#density').isVisible());
  await click('#quick');a.ok(!await q('#density').isVisible());
  await click('#fit');a.ok(await q('#density').isVisible());
  const small=await q('#stage').boundingBox();await page.mouse.click(small.x+40,small.y+50);
  a.ok(!await q('#density').isVisible());a.deepEqual((await project()).state.done,large.state.done);
  console.log('PASS both CSV formats, corrupt or cancelled loads, exact code table, clicks, 96 colors and 576 boards');
  a.deepEqual(fs.readFileSync(input),original);
}).catch(e=>{console.error(e);process.exitCode=1;});

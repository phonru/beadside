'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path');
const {browserTest}=require('../tools/browser.cjs');
const root=path.resolve(__dirname,'..'),tmp=path.join(root,'.studio','beadside-qa');
fs.mkdirSync(tmp,{recursive:true});
const file=path.join(tmp,'board.html');
fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Board test</title>'+
  '<div id="frame"><div id="stage"><canvas id="canvas" tabindex="0"></canvas></div></div>');
browserTest(file,async(page,context)=>{
  await page.addStyleTag({path:path.join(__dirname,'../style.css')});
  for(const part of ['grid','layout','archive','sheet','sample','board'])await page.addScriptTag({path:path.join(__dirname,'../'+part+'.js')});
  await context.setOffline(true);
  await page.evaluate(()=>{
    const id=k=>document.getElementById(k);
    window.bd=new BeadBoard(id('frame'),id('stage'),id('canvas'),n=>{window.picked=n;},k=>{window.moved=k;});
    window.g=BeadSample.harbour();window.s=BeadLayout.start(g);
    window.draw=()=>bd.update(g,s,BeadLayout.view(g,s),BeadLayout.colors(g,s),false,true);
    draw();
  });
  await page.locator('#canvas').screenshot({path:path.join(tmp,'grid.png')});
  await page.locator('#canvas').press('ArrowLeft');a.equal(await page.evaluate(()=>window.moved),'ArrowLeft');
  for(const width of [860,320]){
    await page.setViewportSize({width,height:720});
    for(const mirror of [false,true]){
      for(const i of [0,38,39*15+19,1091]){
        const pos=await page.evaluate(async({i,mirror})=>{
          s.cursor=i;s.mirror=mirror;draw();bd.locate();
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          window.picked=-1;
          const area=bd.stage.getBoundingClientRect(),bounds=bd.canvas.getBoundingClientRect();
          const x=area.left+23+((mirror?38-i%39:i%39)+.5)*bd.pitch,y=area.top+23+(Math.floor(i/39)+.5)*bd.pitch;
          return {x,y,visible:x>=bounds.left&&x<bounds.right&&y>=bounds.top&&y<bounds.bottom};
        },{i,mirror});
        a.ok(pos.visible,JSON.stringify({width,mirror,i,pos}));
        await page.mouse.click(pos.x,pos.y);a.equal(await page.evaluate(()=>window.picked),i);
      }
    }
  }
  const rect=await page.evaluate(async()=>{
    s.cursor=39*15+19;draw();bd.locate();window.picked=-1;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return bd.canvas.getBoundingClientRect().toJSON();
  });
  for(const [x,y] of [[10,40],[40,10],[rect.width-10,40],[40,rect.height-10]]){
    await page.mouse.click(rect.left+x,rect.top+y);
    a.equal(await page.evaluate(()=>window.picked),-1,'ruler '+x+' '+y);
  }
  await page.mouse.click(rect.left+25,rect.top+25);
  a.ok(await page.evaluate(()=>window.picked>=0),'a visible inner cell is selectable');
  console.log('PASS 16 pointer checks in both orientations after zoom, four ruler guards and inner cell');
},{width:860,height:1000}).catch(e=>{console.error(e);process.exitCode=1;});

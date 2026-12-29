'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {browserTest}=require('../tools/browser.cjs');
const {unpack}=require('./readzip.cjs');
const G=require('../grid.js'),S=require('../sample.js');
const root=path.resolve(__dirname,'..'),tmp=path.join(root,'.studio','beadside-qa');
fs.mkdirSync(tmp,{recursive:true});
const file=path.join(tmp,'sheet.html');
if(require.main===module)fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><title>PNG test</title>');
async function verify(page,buffer,grid,save=false){
  const files=unpack(buffer);
  a.deepEqual(Object.keys(files),['front.png','front.csv','mirror.png','mirror.csv','legend.csv','readme.txt']);
  const front=G.parse(files['front.csv'].toString()),mirror=G.parse(files['mirror.csv'].toString());
  a.deepEqual(front.cells,grid.cells);
  for(let y=0;y<grid.height;y++){
    const start=y*grid.width,end=start+grid.width;
    a.deepEqual(mirror.cells.slice(start,end),grid.cells.slice(start,end).reverse());
  }
  const legend=files['legend.csv'].toString().trim().split('\r\n').slice(1).map(line=>line.split(','));
  a.equal(legend.length,new Set(grid.cells.filter(Boolean)).size);
  for(const [,hex,n] of legend)a.equal(grid.cells.filter(c=>c===hex).length,+n);
  if(save){
    fs.writeFileSync(path.join(tmp,'pair.zip'),buffer);
    for(const name of ['front.png','mirror.png'])fs.writeFileSync(path.join(tmp,name),files[name]);
  }
  const stats=await page.evaluate(async({grid,imgs,save})=>{
    const canvases=[];
    for(const src of imgs){
      const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
      canvases.push(ctx);
      if(save&&canvases.length===2){
        document.body.style.margin=0;img.style.width='890px';img.style.display='block';document.body.replaceChildren(img);
      }
    }
    const unit=Math.max(grid.width,grid.height)>95?28:Math.max(grid.width,grid.height)>60?32:Math.max(grid.width,grid.height)>36?38:48;
    const left=(canvases[0].canvas.width-unit*grid.width)/2,top=161;
    let cells=0,printed=0,blank=0;
    for(let y=0;y<grid.height;y++)for(let x=0;x<grid.width;x++){
      const ref=grid.cells[y*grid.width+x]||'#E6EAE9';
      const x0=left+x*unit,x1=left+(grid.width-x-1)*unit,row=top+y*unit;
      const color=parseInt(ref.slice(1),16);
      const bytes=[(color>>16)&255,(color>>8)&255,color&255,255];
      const values=canvases.map((ctx,i)=>{
        const px=i?x1:x0;
        const sample=ctx.getImageData(px+4,row+4,1,1).data;
        if(!sample.every((v,j)=>v===bytes[j]))throw Error('cell '+x+','+y+' orientation '+i+' expected '+ref+' got '+sample);
        return ctx.getImageData(px+3,row+3,unit-6,unit-6).data;
      });
      if(!values[0].every((v,j)=>v===values[1][j]))throw Error('different symbol pixels '+x+','+y);
      cells++;
      if(grid.cells[y*grid.width+x]){
        if(values[0].some((v,j)=>v!==bytes[j%4]))printed++;else blank++;
      }
    }
    return {cells,printed,blank};
  },{grid,imgs:['front.png','mirror.png'].map(k=>files[k].toString('base64')),save});
  a.equal(stats.cells,grid.width*grid.height);
  a.equal(stats.blank,legend.filter(r=>r[3]==='隐藏').reduce((n,r)=>n+Number(r[2]),0));
  a.equal(stats.printed+stats.blank,grid.cells.filter(Boolean).length);
  return stats;
}
module.exports={verify};
if(require.main===module)browserTest(file,async(page,context)=>{
  for(const k of ['grid','layout','archive','sheet','sample'])await page.addScriptTag({path:path.join(__dirname,'../'+k+'.js')});
  await context.setOffline(true);
  const raw=await page.evaluate(async()=>{
    const g=BeadSample.harbour(),s=BeadLayout.start(g);s.mirror=true;s.single=true;s.filter='#FFFFFF';s.done=[s.cursor];
    const blob=await BeadSheet.pair(g,s);
    return await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(blob);});
  });
  const stats=await verify(page,Buffer.from(raw,'base64'),S.harbour(),true);
  a.equal(stats.printed,570);a.equal(stats.blank,0);
  await page.locator('img').screenshot({path:path.join(tmp,'mirror-preview.png')});
  const samples=await page.evaluate(async()=>{
    const grid=BeadGrid.parse('#FFFFFF,#Fffffe,TRANSPARENT,#EE4038,#FFFFFF,#112233');
    const state={...BeadLayout.start(grid),names:[{hex:'#EE4038',code:'ABCD0123'}],hidden:['#FFFFFF'],size:5};
    const blob=await BeadSheet.pair(grid,state);
    const data=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(blob);});
    return {data,grid};
  });
  const exact=await verify(page,Buffer.from(samples.data,'base64'),samples.grid);
  a.deepEqual(exact,{cells:6,printed:3,blank:2});
  console.log('PASS PNG and ZIP, mirrored whole map with unmirrored glyphs',stats);
},{width:900,height:800}).catch(e=>{console.error(e);process.exitCode=1;});

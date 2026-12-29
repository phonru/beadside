'use strict';
const test=require('node:test'),a=require('node:assert/strict'),G=require('../grid.js'),L=require('../layout.js');
const red='#DA3C19',white='#FFFFFF',blue='#0033DD',none='TRANSPARENT';
const row=[red,none,white,none,blue,white,red].join(',');
const grid=G.parse(row+'\n'+row);
test('the harbour sample has two unequal boards and the same white and empty positions after round-trip',()=>{
  const sample=require('../sample.js').harbour(),state=L.start(sample);
  a.deepEqual(G.parse(G.matrix(sample)),sample);
  a.equal(L.view(sample,state).plan.count,2);a.equal(L.colors(sample,state).length,9);
  a.equal(sample.cells.filter(c=>c===white).length,91);
  a.equal(sample.cells.filter(Boolean).length,570);
  a.equal(L.view(sample,state).remaining.length,sample.cells.filter(Boolean).length);
  a.equal(L.view(sample,state).plan.area(1).w,10);
});
test('flip the entire image first, keep both partial boards and global edge columns',()=>{
  const plan=L.layout(grid,5,true);
  a.deepEqual(plan.indices(0),[6,5,4,3,2,13,12,11,10,9]);a.deepEqual(plan.indices(1),[1,0,8,7]);
  a.deepEqual(plan.locate(0),{x:6,y:0,original:0,board:1,u:1,v:0});
  a.deepEqual(plan.area(1),{x:5,y:0,w:2,h:2});
  a.equal(plan.at(7,0),-1);a.equal(plan.at(0,2),-1);
});
test('independent row-slice oracle on 1,280 combinations of aspect, orientation and board edge',()=>{
  let cases=0;
  for(const width of [1,2,4,5,6,28,29,30,53,120])for(const height of [1,2,6,29,32,51,61,120])
    for(const size of [5,6,10,16,23,29,52,58])for(const mirror of [false,true]){
      cases++;
      const sample={width,height};
      const rows=Array.from({length:height},(_,y)=>{
        const row=Array.from({length:width},(_,x)=>width*y+x);
        return mirror?row.reverse():row;
      });
      const plan=L.layout(sample,size,mirror);let k=0;
      for(let y=0;y<height;y+=size)for(let x=0;x<width;x+=size){
        const ref=rows.slice(y,y+size).flatMap(r=>r.slice(x,x+size));
        a.deepEqual(plan.indices(k),ref);
        for(const i of ref){
          const p=plan.locate(i);
          a.equal(p.board,k);a.equal(rows[y+p.v][x+p.u],i);
        }
        k++;
      }
      a.equal(k,plan.count);
    }
  a.equal(cases,1280);
});
test('progress follows the original cell, not a board or a repeated color',()=>{
  const s=new L.Progress(grid);s.toggle(0);
  s.configure({mirror:true,size:5,single:true});
  a.equal(L.view(grid,s.state).point.board,1);
  a.deepEqual(L.view(grid,s.state).remaining,[7]);a.deepEqual(s.state.done,[0]);
  s.configure({size:6,filter:red});a.equal(L.view(grid,s.state).next(),7);
  a.throws(()=>s.toggle(6));a.throws(()=>s.toggle(1));s.configure({single:false});
  a.equal(L.view(grid,s.state).next(),13);
  s.markRow();a.deepEqual(s.state.done,[0,6]);s.undo();a.deepEqual(s.state.done,[0]);
  a.ok(s.state.mirror);s.redo();a.deepEqual(s.state.done,[0,6]);
  a.equal(L.stats(grid,s.state)[0].placed,2);s.configure({filter:white});
  a.throws(()=>s.toggle(0));a.equal(L.view(grid,s.state).next(),12);
});
test('hiding white symbols never affects counting or completion, chart edits can be undone',()=>{
  const s=new L.Progress(grid);
  s.record({hidden:[white]});s.configure({filter:white});s.markRow();
  const stats=L.stats(grid,s.state).find(c=>c.hex===white);
  a.deepEqual([stats.hidden,stats.count,stats.placed],[true,4,2]);
  const change=L.applyChart(grid,s.state,G.chart('W,#FFFFFF\nR,#DA3C19\nX,#123456'));
  a.deepEqual([change.matched,change.unmatched,change.extra],[2,1,1]);
  s.record({names:change.names});a.equal(L.colors(grid,s.state)[0].symbol,'R');
  a.throws(()=>L.applyChart(grid,s.state,G.chart('R,#0033dd')),/多种颜色/);
  a.throws(()=>L.applyChart(grid,s.state,G.chart('A1,#000000')),/近似/);
  s.undo();a.equal(L.colors(grid,s.state)[0].symbol,'·01');
  a.deepEqual(s.state.done,[2,5]);
});
test('project round-trip retains positions, direction, board edge and names but no foreign data',()=>{
  const s=new L.Progress(grid);
  s.configure({filter:red,mirror:true,size:5,single:true,cursor:6});
  s.toggle();s.record({names:[{hex:red,code:'R0'}],hidden:[white]});
  const text=L.serialize(grid,s.state),raw=JSON.parse(text);
  a.deepEqual(L.restore(text),{grid,state:s.state});
  for(const patch of [{cursor:15},{done:[0,0]},{done:[1]},{size:59},{single:1},{mirror:''},{extra:'x'},
    {filter:'#000000'},{names:[{hex:red,code:'Red',origin:'x'}]},{hidden:[red,red]}])
    a.throws(()=>L.restore(JSON.stringify({...raw,state:{...s.state,...patch}})));
  a.throws(()=>L.restore(JSON.stringify({...raw,version:'other'})));
  a.throws(()=>L.restore(JSON.stringify({...raw,grid:{...grid,filename:'private'}})));
});

'use strict';
const a=require('node:assert/strict'),test=require('node:test'),zlib=require('node:zlib');
const A=require('../archive.js'),G=require('../grid.js'),L=require('../layout.js'),S=require('../sheet.js');
const {unpack}=require('./readzip.cjs');
test('stored ZIP entries round trip with native CRC32 and central directory',async()=>{
  const bytes=new TextEncoder().encode('豆图\n#CC0000,TRANSPARENT');
  const z=A.zip([{name:'front.csv',bytes},{name:'test.txt',bytes:bytes.subarray(2)}]);
  a.equal(A.crc32(bytes),zlib.crc32(bytes));
  const buffer=Buffer.from(await z.arrayBuffer());
  const files=unpack(buffer);
  a.deepEqual(files['front.csv'],Buffer.from(bytes));a.deepEqual(files['test.txt'],Buffer.from(bytes.subarray(2)));
  buffer[45]^=4;a.throws(()=>unpack(buffer));
  for(const name of ['../bad.txt','x/y.txt','a.zip.exe','/out.txt','folder\\name.csv'])a.throws(()=>A.zip([{name,bytes}]));
  a.throws(()=>A.zip([{name:'a.csv',bytes},{name:'a.csv',bytes}]));
});
test('PNG work area accommodates full rows, 96 colors, long symbols and a one-cell design',()=>{
  for(const width of [1,36,37,59,60,61,95,96,120])for(const height of [1,39,120]){
    const m=S.metrics({width,height},96);
    a.ok(m.left>=70);a.ok(m.top>=120);a.ok(m.legend>m.top+m.unit*height);
    a.ok(m.columns>=3&&m.width*m.height<17000000);
    a.ok(m.height>=m.legend+Math.ceil(96/m.columns)*51+72);
  }
  a.ok(S.light('#FFFFFF'));a.ok(!S.light('#162438'));
});
test('legends retain stable count and HEX order in mirror view or after marking',()=>{
  const g=G.parse('#fefefe,#ffffff,#112233,#ffffff,TRANSPARENT');
  const s=new L.Progress(g);s.toggle();
  s.configure({mirror:true,filter:'#112233',hidden:['#FFFFFF'],names:[{hex:'#FFFFFF',code:'T01'}]});
  const key=S.legend(g,s.state);
  a.equal(key,'\uFEFF图上编号,HEX,数量,格内显示\r\nT01,#FFFFFF,2,隐藏\r\n·02,#112233,1,显示\r\n·03,#FEFEFE,1,显示\r\n');
  const v=S.format(g,s.state,true);a.deepEqual([v.total,v.empty],[4,1]);
  a.deepEqual(v.colors,S.format(g,s.state,false).colors);
});

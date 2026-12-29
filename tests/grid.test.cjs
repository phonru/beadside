'use strict';
const test=require('node:test'),a=require('node:assert/strict'),G=require('../grid.js');
const raw='#a0B1C2,TRANSPARENT,#FFFFFF,#123456,TRANSPARENT,#a0b1c2\r\nTRANSPARENT,#FFFFFF,#FFFFFF,#123456,#FffFfe,TRANSPARENT';
const complete=[
  ['色板','样例 "甲", 4 色'],['图纸尺寸','6 × 2'],[],['色号','HEX','数量'],
  ['A1','#a0b1c2',2],['T01','#ffffff',3],['S4','#123456',2],['S5','#FFFFFE',1],[],['总颗数',8],[],['逐格 HEX（空格不放豆）'],
  ['#a0B1C2','','#FFFFFF','#123456','','#a0b1c2'],['','#FFFFFF','#FFFFFF','#123456','#FffFfe','']
];
const pack=rows=>'\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
test('raw matrix preserves edge holes, interior space, real and almost white',()=>{
  for(const ending of ['\n','\r','\r\n']){
    const g=G.parse('\uFEFF'+raw.replaceAll('\r\n',ending)+ending);
    a.deepEqual([g.width,g.height],[6,2]);a.deepEqual(g.cells.slice(0,4),['#A0B1C2',null,'#FFFFFF','#123456']);
    a.deepEqual(G.palette(g).map(c=>c.count),[3,2,2,1]);a.equal(g.cells.at(-1),null);
    a.equal(G.matrix(g),raw.toUpperCase()+'\r\n');
    const flip=G.parse(G.matrix(g,true));
    a.deepEqual(G.parse(G.matrix(flip,true)),g);a.deepEqual(G.palette(flip),G.palette(g));
    a.equal(flip.cells[2],'#123456');a.equal(flip.cells[6],null);
  }
});
test('listed export keeps exact brand codes, handles quoted empty last cell and verifies counts',()=>{
  const m=G.parse(pack(complete));
  a.equal(m.brand,'样例 "甲", 4 色');a.deepEqual(m.cells,G.parse(raw).cells);
  a.deepEqual(G.palette(m).map(c=>c.symbol),['T01','S4','A1','S5']);
  a.equal(G.parse(pack([['色板','样例'],['图纸尺寸','1 × 2'],[],['色号','HEX','数量'],
    ['A1','#000000',1],[],['总颗数',1],[],['逐格 HEX（空格不放豆）'],[''],['#000000']])).cells[0],null);
});
test('reject stale summaries, ragged records and conflicting keys',()=>{
  for(const [r,c,value,pattern] of [[1,1,'6 × 3',/尺寸/],[9,1,7,/总颗数/],[4,2,5,/清单/],
    [4,0,'T01',/一一对应/],[5,1,'#a0b1c2',/重复统计/],[11,0,'图',/逐格/],[13,0,'TRANSPARENT',/颜色值/]]){
    const rows=structuredClone(complete);rows[r][c]=value;a.throws(()=>G.parse(pack(rows)),pattern);
  }
  const rows=structuredClone(complete);rows[12][0]='#FFFFFF';rows[12][2]='#a0b1c2';
  a.doesNotThrow(()=>G.parse(pack(rows)),'counts alone cannot reveal swapped positions');
  rows[13].pop();a.throws(()=>G.parse(pack(rows)),/首行/);
});
test('do not repair ambiguous matrices, long lines, malformed quoting, formula or shopping lists',()=>{
  for(const value of ['',',','#123456,','TRANSPARENT','TRANSPARENT,TRANSPARENT','FFFFFF','01,#123456',
    '色板,A\n色号,数量\nT01,9','"a,b','#ababab\n\n#ffffff','="A"',raw+'\n\n',raw+'\n#fff',
    new Array(122).fill('#111111').join(','),'X'.repeat(524289),new Array(123).fill('#000000').join('\n')])
    a.throws(()=>G.parse(value));
  const many=Array.from({length:97},(_,i)=>'#'+String(i).padStart(6,'0')).join(',');
  a.throws(()=>G.parse(many),/96/);
});
test('an exact local chart cannot hide duplicates or merge nearly equal colors',()=>{
  const m=G.chart('T01,#fffFff\r\nW2,#fffffe');
  a.equal(m.get('#FFFFFF'),'T01');a.equal(m.get('#FFFFFE'),'W2');
  for(const body of ['A1,#FFFFFF\nA2,#ffffff','A1,#111111\nA1,#000000','x','A@,#000001','=TEST,#aa11cc'])a.throws(()=>G.chart(body));
});

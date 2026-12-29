(function(root){
  'use strict';
  const LIMIT={side:120,colors:96,bytes:512*1024,project:1024*1024};
  function check(ok,why){if(!ok)throw Error(why);}
  function exact(v,keys){
    return v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  }
  const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  function rgb(v,where){
    check(typeof v==='string'&&/^#[a-fA-F0-9]{6}$/.test(v),where+' 需要 #RRGGBB 颜色值');
    return v.toUpperCase();
  }
  function code(value,where='色号'){
    check(typeof value==='string'&&/^[0-9A-Za-z][0-9A-Za-z._-]{0,7}$/.test(value),
      where+'需为 1–8 个英文字母、数字、点、横线或下划线，首位为字母或数字');
    return value;
  }
  function text(value){
    check(typeof value==='string'&&value.length<=48&&value.trim()===value&&
      !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(value),'色板名称无效或超过 48 个字符单位');
    return value;
  }
  function lines(source,maxRows=320){
    check(typeof source==='string'&&source.length<=LIMIT.bytes,'格表过大');
    check(new TextEncoder().encode(source).length<=LIMIT.bytes,'格表超过 512 KiB');
    const part=source.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
    if(part.at(-1)==='')part.pop();
    check(part.length,'没有内容，请选择逐格 CSV');
    check(part.length<=maxRows,'物理行超过 '+maxRows+' 行');
    return part.map((line,i)=>{
      check(line.length<=4096,'第 '+(i+1)+' 行过长');
      if(!line)return [];
      const row=[];
      let p=0;
      while(true){
        check(row.length<LIMIT.side,'第 '+(i+1)+' 行超过 '+LIMIT.side+' 列');
        let value='';
        if(line[p]==='"'){
          p++;let closed=false;
          while(p<line.length){
            if(line[p]!=='"'){value+=line[p++];continue;}
            p++;
            if(line[p]!=='"'){closed=true;break;}
            value+='"';p++;
          }
          check(closed&&(p===line.length||line[p]===','),'第 '+(i+1)+' 行双引号不完整，不支持跨行字段');
        }else{
          const comma=line.indexOf(',',p),end=comma<0?line.length:comma;
          value=line.slice(p,end);p=end;
          check(!value.includes('"'),'第 '+(i+1)+' 行字段中有多余引号');
        }
        row.push(value);
        if(p===line.length)break;
        p++;
      }
      return row;
    });
  }
  function positive(s,where){
    check(typeof s==='string'&&/^[1-9][0-9]{0,4}$/.test(s)&&+s<=LIMIT.side**2,where+'需为正整数');
    return +s;
  }
  function mapRows(rows,start,listed){
    const height=rows.length,width=rows[0]?.length;
    check(integer(width,1,LIMIT.side)&&integer(height,1,LIMIT.side),'图纸宽高各为 1–'+LIMIT.side+' 格，不可含空行');
    const cells=[];
    for(const [y,row] of rows.entries()){
      const rowName='第 '+(y+start+1)+' 行';
      check(row.length===width,rowName+' 有 '+row.length+' 列，首行是 '+width+' 列，请保留空位与末列');
      for(const [x,value] of row.entries()){
        const where=rowName+'第 '+(x+1)+' 列';
        if(listed?value==='':value==='TRANSPARENT')cells.push(null);
        else{
          check(value!=='',where+' 为空。无表头格表请用 TRANSPARENT 明确空位');
          cells.push(rgb(value,where));
        }
      }
    }
    return {width,height,cells};
  }
  function validate(raw){
    check(exact(raw,['width','height','cells','brand','codes']),'工程格表字段异常');
    const {width,height,cells,codes,brand}=raw;
    check(integer(width,1,LIMIT.side)&&integer(height,1,LIMIT.side)&&Array.isArray(cells)&&cells.length===width*height,
      '图纸尺寸与格数不符，边长应为 1–'+LIMIT.side);
    text(brand);
    const unique=new Set();
    for(const item of cells)if(item!==null){
      check(rgb(item,'格子')===item,'工程颜色须大写');unique.add(item);
    }
    check(unique.size>0,'没有要放的豆子，请检查空位');
    check(unique.size<=LIMIT.colors,'最多 '+LIMIT.colors+' 种颜色，不会自动合并相近颜色');
    check(Array.isArray(codes)&&codes.length<=unique.size,'色号表长度有误');
    const seen=new Set(),used=new Set();
    for(const item of codes){
      check(exact(item,['hex','code'])&&unique.has(item.hex),'色号表引用了格表外的颜色');
      check(!seen.has(item.hex)&&!used.has(code(item.code)),'色号和 HEX 必须一一对应');
      seen.add(item.hex);used.add(item.code);
    }
    check(!brand||codes.length===unique.size,'带色板名称的格表须保留每个颜色的色号');
    return {width,height,cells:cells.slice(),brand,codes:codes.map(c=>({...c}))};
  }
  function palette(map){
    const table=new Map(map.codes.map(({hex,code})=>[hex,code]));
    const counts=new Map();
    for(const hex of map.cells)if(hex!==null)counts.set(hex,(counts.get(hex)||0)+1);
    const ordered=[...counts].sort(([a,n],[b,m])=>m-n||(a<b?-1:a>b?1:0));
    return ordered.map(([hex,count],i)=>({
      hex,count,code:table.get(hex)||'',symbol:table.get(hex)||'·'+String(i+1).padStart(2,'0')
    }));
  }
  function parse(source){
    const rows=lines(source);
    if(rows[0][0]!=='色板'){
      return validate({...mapRows(rows,0,false),brand:'',codes:[]});
    }
    const at=(index,...expected)=>rows[index]?.length===expected.length&&expected.every((s,j)=>rows[index][j]===s);
    check(rows[0].length===2&&rows[0][1]&&rows[1]?.length===2&&rows[1][0]==='图纸尺寸'&&
      at(2)&&at(3,'色号','HEX','数量'),'不支持此色板表头，需要带数量和逐格 HEX 的完整导出');
    const brand=text(rows[0][1]),size=/^([1-9]\d{0,2})\s*×\s*([1-9]\d{0,2})$/.exec(rows[1][1]);
    check(size,'图纸尺寸应为 列 × 行');
    let i=4;
    const codes=[],declared=new Map();
    while(i<rows.length&&rows[i].length){
      const row=rows[i++],where='第 '+i+' 行';
      check(row.length===3,where+' 需要色号、HEX 和数量');
      const hex=rgb(row[1],where);
      check(!declared.has(hex),where+' 重复统计 '+hex);
      declared.set(hex,positive(row[2],where+'的数量'));
      codes.push({hex,code:code(row[0],where+'的色号')});
    }
    check(codes.length&&at(i)&&rows[i+1]?.length===2&&rows[i+1][0]==='总颗数'&&at(i+2)&&at(i+3,'逐格 HEX（空格不放豆）'),
      '缺少总颗数或逐格 HEX 段，不能从清单推断每颗豆子的位置');
    const total=positive(rows[i+1][1],'总颗数'),start=i+4;
    const grid=mapRows(rows.slice(start),start,true);
    check(grid.width===Number(size[1])&&grid.height===Number(size[2]),'图纸尺寸与逐格数据不符');
    const result=validate({...grid,brand,codes}),colors=palette(result);
    check(colors.reduce((n,c)=>n+c.count,0)===total,'总颗数与逐格数据不符');
    for(const c of colors)check(declared.get(c.hex)===c.count,c.hex+' 清单 '+declared.get(c.hex)+' 颗，格表 '+c.count+' 颗');
    return result;
  }
  function matrix(map,mirror=false){
    const rows=[];
    for(let y=0;y<map.height;y++){
      const row=map.cells.slice(map.width*y,map.width*(y+1));
      if(mirror)row.reverse();
      rows.push(row.map(v=>v||'TRANSPARENT').join(','));
    }
    return rows.join('\r\n')+'\r\n';
  }
  function chart(source){
    const rows=lines(source,512),byColor=new Map(),keys=new Set();
    for(const [i,row] of rows.entries()){
      const where='对照表第 '+(i+1)+' 行';
      check(row.length===2,where+' 需要两列，分别是色号与 #RRGGBB');
      const k=code(row[0],where+'的色号'),hex=rgb(row[1],where);
      check(!keys.has(k)&&!byColor.has(hex),where+' 重复使用色号或 HEX，不能自动决定');
      keys.add(k);byColor.set(hex,k);
    }
    return byColor;
  }
  const api={LIMIT,check,exact,integer,code,parse,validate,palette,matrix,chart};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BeadGrid=api;
})(globalThis);

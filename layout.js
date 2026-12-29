(function(root){
  'use strict';
  const G=root.BeadGrid||require('./grid.js');
  const {check,integer,exact}=G;
  function layout(grid,size,mirror){
    check(integer(size,5,58)&&typeof mirror==='boolean','底板边长应为 5–58 的整数，方向应为正向或左右镜像');
    const {width,height}=grid,nx=Math.ceil(width/size),ny=Math.ceil(height/size);
    function at(x,y){
      if(!integer(x,0,width-1)||!integer(y,0,height-1))return -1;
      return y*width+(mirror?width-1-x:x);
    }
    function locate(index){
      check(integer(index,0,width*height-1),'找不到该格');
      const original=index%width,y=Math.floor(index/width),x=mirror?width-1-original:original;
      return {x,y,original,board:Math.floor(y/size)*nx+Math.floor(x/size),u:x%size,v:y%size};
    }
    function area(board){
      if(board===null)return {x:0,y:0,w:width,h:height};
      check(integer(board,0,nx*ny-1),'底板编号无效');
      const x=board%nx*size,y=Math.floor(board/nx)*size;
      return {x,y,w:Math.min(size,width-x),h:Math.min(size,height-y)};
    }
    function indices(board){
      const {x,y,w,h}=area(board),result=[];
      for(let r=y;r<y+h;r++)for(let col=x;col<x+w;col++)result.push(at(col,r));
      return result;
    }
    return {at,locate,area,indices,nx,ny,count:nx*ny};
  }
  const fields=['size','mirror','single','cursor','filter','done','names','hidden'];
  function start(map){
    return {size:29,mirror:false,single:false,cursor:map.cells.findIndex(Boolean),filter:null,done:[],names:[],hidden:[]};
  }
  function colors(grid,state){
    const extra=new Map(state.names.map(r=>[r.hex,r.code]));
    const keys=new Set();
    return G.palette(grid).map(r=>{
      const symbol=extra.get(r.hex)||r.symbol;
      check(!keys.has(symbol),'色号 '+symbol+' 在本图中对应多种颜色，请先修正对照表');
      keys.add(symbol);
      return {...r,symbol,hidden:state.hidden.includes(r.hex)};
    });
  }
  function validate(grid,state){
    check(exact(state,fields),'工程进度字段不完整或版本不符');
    const {size,mirror,single,cursor,filter,done,names,hidden}=state;
    layout(grid,size,mirror);
    check(typeof single==='boolean'&&integer(cursor,0,grid.cells.length-1),'工程光标位置或分板状态有误');
    const present=new Set(grid.cells.filter(Boolean));
    check(filter===null||present.has(filter),'筛选颜色不在图中');
    check(Array.isArray(done)&&done.length<=grid.cells.length&&done.every(i=>integer(i,0,grid.cells.length-1)&&grid.cells[i])&&
      new Set(done).size===done.length,'进度有空位、重复或超界的格子');
    check(Array.isArray(hidden)&&hidden.length<=present.size&&hidden.every(k=>present.has(k))&&
      new Set(hidden).size===hidden.length,'隐藏的色号不在图中或有重复');
    check(Array.isArray(names)&&names.length<=present.size,'自定义色号过多');
    const seen=new Set();
    for(const row of names){
      check(exact(row,['hex','code'])&&present.has(row.hex)&&!seen.has(row.hex),'自定义色号指向未知颜色或重复');
      G.code(row.code);seen.add(row.hex);
    }
    colors(grid,state);
    return {size,mirror,single,cursor,filter,done:[...done],names:names.map(x=>({...x})),hidden:[...hidden]};
  }
  function view(grid,state){
    const plan=layout(grid,state.size,state.mirror),point=plan.locate(state.cursor);
    const board=state.single?point.board:null;
    const area=plan.area(board),indices=plan.indices(board);
    const marked=new Set(state.done);
    const allowed=i=>!!grid.cells[i]&&(!state.filter||grid.cells[i]===state.filter);
    const matches=indices.filter(allowed);
    const remaining=matches.filter(i=>!marked.has(i));
    const row=matches.filter(i=>Math.floor(i/grid.width)===point.y);
    const rowLeft=row.filter(i=>!marked.has(i));
    function next(){
      const i=indices.indexOf(state.cursor);
      for(let n=1;n<=indices.length;n++){
        const target=indices[(i+n)%indices.length];
        if(allowed(target)&&!marked.has(target))return target;
      }
      return -1;
    }
    return {plan,point,board,area,indices,marked,allowed,matches,remaining,rowLeft,next};
  }
  function stats(grid,state){
    const done=new Set(state.done);
    const counts=colors(grid,state).map(c=>({...c,placed:0,local:0,localDone:0}));
    const counter=new Map(counts.map(c=>[c.hex,c]));
    const {indices}=view(grid,state);
    for(const i of done)counter.get(grid.cells[i]).placed++;
    for(const i of indices){
      const c=counter.get(grid.cells[i]);
      if(c){c.local++;if(done.has(i))c.localDone++;}
    }
    return counts;
  }
  function applyChart(grid,state,byColor){
    const present=new Set(grid.cells.filter(Boolean));
    const table=new Map(state.names.map(({hex,code})=>[hex,code]));
    let matched=0;
    for(const [hex,code] of byColor)if(present.has(hex)){matched++;table.set(hex,code);}
    check(matched,'没有精确相同的 #RRGGBB，不会按近似颜色匹配');
    const names=[...table].map(([hex,code])=>({hex,code}));
    const proposed=validate(grid,{...state,names});
    return {names:proposed.names,matched,unmatched:present.size-matched,extra:byColor.size-matched};
  }
  function serialize(grid,state){
    const safe=G.validate(grid),checked=validate(safe,state);
    const body=JSON.stringify({version:'beadside/1',grid:safe,state:checked});
    check(new TextEncoder().encode(body).length<=G.LIMIT.project,'工程超过 1 MiB');
    return body;
  }
  function restore(body){
    check(typeof body==='string'&&body.length<=G.LIMIT.project&&new TextEncoder().encode(body).length<=G.LIMIT.project,'工程超过 1 MiB');
    let raw;try{raw=JSON.parse(body);}catch{throw Error('工程 JSON 解析失败');}
    check(exact(raw,['version','grid','state'])&&raw.version==='beadside/1','工程字段或版本不符');
    const grid=G.validate(raw.grid);
    return {grid,state:validate(grid,raw.state)};
  }
  class Progress{
    constructor(grid,state){
      this.grid=G.validate(grid);this.state=validate(this.grid,state||start(this.grid));this.past=[];this.future=[];
    }
    configure(patch){this.state=validate(this.grid,{...this.state,...patch});}
    record(patch){
      check(Object.keys(patch).every(k=>['done','names','hidden'].includes(k)),'只撤回拼制或标注修改');
      const before={};
      for(const k of Object.keys(patch))before[k]=this.state[k];
      if(JSON.stringify(patch)===JSON.stringify(before))return false;
      this.configure(patch);this.past.push({before,after:patch});
      if(this.past.length>60)this.past.shift();
      this.future=[];return true;
    }
    toggle(index=this.state.cursor){
      const v=view(this.grid,this.state);
      check(v.indices.includes(index)&&v.allowed(index),'空格、当前板外或筛选外的格子不能标记');
      if(v.marked.has(index))v.marked.delete(index);else v.marked.add(index);
      return this.record({done:[...v.marked]});
    }
    markRow(){
      const {rowLeft}=view(this.grid,this.state);
      return rowLeft.length?this.record({done:this.state.done.concat(rowLeft)}):false;
    }
    undo(){
      if(!this.past.length)return false;
      const change=this.past.pop();this.configure(change.before);this.future.push(change);return true;
    }
    redo(){
      if(!this.future.length)return false;
      const change=this.future.pop();this.configure(change.after);this.past.push(change);return true;
    }
  }
  const api={layout,view,start,validate,colors,stats,applyChart,restore,serialize,Progress};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BeadLayout=api;
})(globalThis);

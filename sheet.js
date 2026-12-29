(function(root){
  'use strict';
  const G=root.BeadGrid||require('./grid.js'),L=root.BeadLayout||require('./layout.js');
  const A=root.BeadArchive||require('./archive.js');
  const navy='#17364C',blue='#275C72',teal='#106B69',coral='#BA4127',paper='#FFFDF7';
  function light(hex){
    const s=[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)/255)
      .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    return .2126*s[0]+.7152*s[1]+.0722*s[2]>.179;
  }
  function metrics(grid,count){
    const side=Math.max(grid.width,grid.height),unit=side>95?28:side>60?32:side>36?38:48;
    const width=Math.max(950,unit*grid.width+144),left=Math.floor((width-unit*grid.width)/2),top=161;
    const columns=Math.floor((width-88)/282),legend=top+grid.height*unit+84;
    const height=legend+Math.ceil(count/columns)*51+91;
    return {width,height,unit,left,top,columns,legend};
  }
  function format(grid,state,mirror){
    const plan=L.layout(grid,state.size,mirror),colors=L.colors(grid,state);
    const table=new Map(colors.map(row=>[row.hex,row]));
    const total=colors.reduce((n,c)=>n+c.count,0),empty=grid.cells.length-total;
    const dims=metrics(grid,colors.length);
    return {plan,colors,table,total,empty,dims};
  }
  function render(grid,state,mirror){
    const {plan,colors,table,total,empty,dims}=format(grid,state,mirror);
    const {width,height,unit,left,top,columns,legend}=dims;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw Error('无法创建图纸画布，请缩小格表');
    const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
    const print=(t,x,y,size,color=navy,align='left',weight=550,max=0)=>{
      ctx.font=weight+' '+size+'px system-ui,"Microsoft YaHei",sans-serif';
      ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
      if(max)ctx.fillText(t,x,y,max);else ctx.fillText(t,x,y);
    };
    const band=mirror?coral:teal;
    rect(0,0,width,height,paper);rect(0,0,width,81,navy);
    rect(0,81,width,5,band);
    print('翻豆',38,39,31,'#FFD07B','left',800);
    print(mirror?'左右镜像  /  施工图':'正向  /  施工图',144,39,28,'#FFFFFF','left',720);
    print(grid.width+' 列 × '+grid.height+' 行    '+total+' 颗    '+empty+' 空位    '+colors.length+' 色',width-38,40,19,'#FFFFFF','right');
    print('底板 '+state.size+' × '+state.size+' 格  ·  横向 '+plan.nx+' 板，纵向 '+plan.ny+' 板',40,111,18,blue);
    print(mirror?'左端为原图第 '+grid.width+' 列，右端为原图第 1 列':'从左到右与原格表同向',width-40,111,18,band,'right');
    const right=left+unit*grid.width,bottom=top+unit*grid.height;
    const numberSize=Math.min(17,Math.floor(unit*.51));
    for(let x=0;x<grid.width;x++){
      const cx=left+(x+.5)*unit;
      print(x+1,cx,top-17,numberSize,x%state.size===0?coral:blue,'center');
      print(x+1,cx,bottom+18,numberSize,x%state.size===0?coral:blue,'center');
    }
    for(let y=0;y<grid.height;y++){
      const cy=top+(y+.5)*unit;
      print(y+1,left-13,cy,numberSize,y%state.size===0?coral:blue,'right');
      print(y+1,right+13,cy,numberSize,y%state.size===0?coral:blue);
      for(let x=0;x<grid.width;x++){
        const px=left+unit*x,py=top+unit*y,cx=px+unit/2;
        const hex=grid.cells[plan.at(x,y)],entry=table.get(hex);
        rect(px,py,unit,unit,hex||'#E6EAE9');
        if(!hex){
          rect(cx-1.5,cy-1.5,3,3,'#7C9095');
        }else if(!entry.hidden){
          const font=Math.min(20,Math.floor(unit*.51));
          const color=light(hex)?'#000000':'#FFFFFF';
          const symbol=entry.symbol;
          if(symbol.length>4){
            const half=Math.ceil(symbol.length/2);
            print(symbol.slice(0,half),cx,cy-unit*.20,Math.floor(unit*.36),color,'center',650,unit-5);
            print(symbol.slice(half),cx,cy+unit*.20,Math.floor(unit*.36),color,'center',650,unit-5);
          }else print(symbol,cx,cy,font,color,'center',700,unit-5);
        }
      }
    }
    const line=(n,v)=>{
      const end=n===0||n===(v?grid.width:grid.height),joint=n%state.size===0&&!end;
      const w=end?3:joint?4:n%5===0?2:1;
      const tone=end?navy:joint?coral:n%5===0?'#3F6268':'#829398';
      const pos=(v?left:top)+unit*n-Math.floor(w/2);
      if(v)rect(pos,top,w,bottom-top,tone);else rect(left,pos,right-left,w,tone);
      if(joint){
        if(v)rect(pos+1,top,1,bottom-top,'#FFE3A8');else rect(left,pos+1,right-left,1,'#FFE3A8');
      }
    };
    for(let i=0;i<=grid.width;i++)line(i,true);
    for(let i=0;i<=grid.height;i++)line(i,false);
    print('用豆表',43,legend-25,22,navy,'left',750);
    print('灰底点为空位，红线为板缝。带 · 的编号只用于本图。',width-43,legend-25,17,blue,'right');
    const slot=(width-88)/columns;
    for(const [i,c] of colors.entries()){
      const x=44+Math.floor(i%columns*slot),y=legend+Math.floor(i/columns)*51;
      rect(x,y,slot-12,44,'#EFF2ED');rect(x+8,y+7,30,30,'#9DAEAC');rect(x+9,y+8,28,28,c.hex);
      print(c.symbol,x+46,y+22,17,navy,'left',750,78);
      print(c.hex,x+132,y+22,15,blue);
      print(c.count+' 颗',x+slot-21,y+22,16,navy,'right',600,61);
      if(c.hidden)rect(x+46,y+36,68,3,coral);
    }
    print('红色下划线表示格内隐藏编号，仍需放豆。按显示方向数行列。请先核对方向与色号。',43,height-54,17,blue);
    print('图纸按格计数，打印尺寸不对应实际底板。',43,height-25,16,blue);
    return canvas;
  }
  async function png(grid,state,mirror){
    const canvas=render(grid,state,mirror);
    try{
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob||!blob.size)throw Error('无法编码 PNG，请减小图纸再试');
      return blob;
    }finally{canvas.width=0;canvas.height=0;}
  }
  function legend(grid,state){
    const {colors}=format(grid,state,false);
    return '\uFEFF图上编号,HEX,数量,格内显示\r\n'+colors.map(c=>[c.symbol,c.hex,c.count,c.hidden?'隐藏':'显示'].join(',')).join('\r\n')+'\r\n';
  }
  async function pair(grid,state){
    const map=G.validate(grid),settings=L.validate(map,state);
    const encode=s=>new TextEncoder().encode(s);
    const parts=[];
    for(const mirror of [false,true]){
      const base=mirror?'mirror':'front';
      const image=await png(map,settings,mirror);
      parts.push({name:base+'.png',bytes:new Uint8Array(await image.arrayBuffer())},
        {name:base+'.csv',bytes:encode(G.matrix(map,mirror))});
    }
    parts.push({name:'legend.csv',bytes:encode(legend(map,settings))});
    parts.push({name:'readme.txt',bytes:encode([
      '翻豆 · 正反工作图','',
      'front 与导入的原始格表同向，mirror 是整张格表的左右镜像。格内编号始终正读。',
      'PNG 是全图，标记的是整图显示坐标。红线是板缝，灰底点为空位，白色格仍要放豆。',
      'legend.csv 为两张图共用的数量表，带 · 的编号仅在本图内使用。请按文本查看色号。',
      'front.csv 和 mirror.csv 只记录 #RRGGBB 和 TRANSPARENT，不含色号与进度。',
      '若将 mirror.csv 再导入，请保持正向，再次切换镜像会回到原方向。',
      '若要续拼，请从工作台另存工程 JSON。打印前自行核对方向与缩放。'
    ].join('\r\n'))});
    return A.zip(parts);
  }
  const api={light,metrics,format,render,png,legend,pair};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BeadSheet=api;
})(globalThis);

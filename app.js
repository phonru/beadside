(function(){
  'use strict';
  const G=BeadGrid,L=BeadLayout,S=BeadSheet;
  const $=id=>document.getElementById(id);
  const put=(id,value)=>{$(id).textContent=value;};
  const on=(id,fn)=>$(id).addEventListener('click',fn);
  const press=(id,value)=>$(id).setAttribute('aria-pressed',String(value));
  const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
  const modal=$('modal'),holder=$('body'),palette=$('palette');
  const board=new BeadBoard($('frame'),$('stage'),$('canvas'),pick,move);
  let progress,grid,state,view,colors,total,sample,showCodes=false,quick=false;
  let saved,requested,confirm,epoch=0,optionKey='';
  let buttons=new Map();
  const guard=(test,message)=>{if(!test)throw Error(message);};
  function feedback(message,error=false){
    put('notice',message);$('notice').parentElement.classList.toggle('error',error);
  }
  function stamp(){
    return JSON.stringify([state.size,state.mirror,state.single,state.cursor,state.filter,state.done,state.names,state.hidden]);
  }
  function dirty(){
    const key=stamp(),pending=saved!==key;
    const widthPending=$('size').value!==String(state.size);
    $('pending').hidden=!widthPending;$('resize').classList.toggle('primary',widthPending);
    put('pending','仍按 '+state.size+' 格分板。请点「应用」，或在板宽框内按 Esc 恢复。');
    $('ack').hidden=widthPending||!pending||key!==requested;
    put('dirty',!pending?'':key===requested?'请核实下载':'尚未保存');
  }
  function dialog(title,items=[],ok='',handler=null){
    epoch++;confirm=handler;
    put('modalTitle',title);put('problem','');put('cancel',ok?'取消':'关闭');put('confirm',ok);
    $('confirm').hidden=!ok;$('confirm').disabled=false;
    holder.replaceChildren(...items);if(!modal.open)modal.showModal();
    modal.scrollTop=0;$('cancel').focus({preventScroll:true});
    return epoch;
  }
  function close(){
    epoch++;confirm=null;modal.close();holder.replaceChildren();
  }
  function current(id){return epoch===id&&modal.open;}
  on('cancel',close);modal.addEventListener('cancel',e=>{e.preventDefault();close();});
  on('confirm',async()=>{
    if(!confirm||$('confirm').disabled)return;
    const id=epoch;$('confirm').disabled=true;put('problem','');
    try{await confirm(id);}
    catch(error){if(current(id)){put('problem',error.message);$('problem').scrollIntoView({block:'nearest'});}}
    finally{if(current(id))$('confirm').disabled=false;}
  });
  function download(blob,name){
    const link=el('a'),url=URL.createObjectURL(blob);
    link.download=name;link.href=url;document.body.append(link);
    link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),40000);
  }
  function init(map,settings,isSample=false){
    const session=new L.Progress(map,settings);
    grid=session.grid;progress=session;state=session.state;
    sample=isSample;optionKey='';board.zoom=null;buttons.clear();palette.replaceChildren();
    showCodes=false;quick=false;requested=null;
    total=grid.cells.filter(Boolean).length;
    saved=settings||isSample?stamp():null;
    $('size').value=state.size;$('sample').hidden=!sample;
    put('title',sample?'灯塔港':grid.brand||'我的拼豆图');
    refresh(true);
  }
  function renderOptions(){
    const {plan,board:active}=view;
    const key=[plan.count,state.size,state.mirror].join('/');
    const select=$('board');
    if(optionKey!==key){
      const opts=document.createDocumentFragment();
      opts.append(new Option('整图 · '+plan.count+' 板','all'));
      for(let i=0;i<plan.count;i++){
        const a=plan.area(i);
        opts.append(new Option('第 '+(i+1)+' 板 · '+(Math.floor(i/plan.nx)+1)+'排'+(i%plan.nx+1)+'列 · '+a.w+'×'+a.h,String(i)));
      }
      select.replaceChildren(opts);optionKey=key;
    }
    select.value=active===null?'all':String(active);
  }
  function colorRows(){
    let totalLocal=0,doneLocal=0;
    for(const c of colors){
      let b=buttons.get(c.hex);
      if(!b){
        b=el('button','','color');b.dataset.hex=c.hex;
        const swatch=el('span','','chip'),name=el('span'),stats=el('span','','number');
        swatch.style.backgroundColor=c.hex;
        name.append(el('b'),el('small',c.hex));stats.append(el('span'),el('progress'));
        b.append(swatch,name,stats);buttons.set(c.hex,b);palette.append(b);
      }
      b.setAttribute('aria-pressed',String(state.filter===c.hex));
      const count=b.querySelector('.number span'),meter=b.querySelector('progress');
      b.querySelector('b').textContent=c.symbol+(c.hidden?' · 隐字':'');
      count.textContent=c.localDone+' / '+c.local;
      b.title='整图 '+c.placed+' / '+c.count+' 颗';
      meter.max=c.local||1;meter.value=c.localDone;meter.setAttribute('aria-label',c.symbol+' 已放数量');
      b.setAttribute('aria-label',c.symbol+' '+c.hex+' 当前范围已放 '+c.localDone+' 颗，共 '+c.local+' 颗');
      totalLocal+=c.local;doneLocal+=c.localDone;
    }
    put('allCount',doneLocal+' / '+totalLocal+' 颗');
    put('scope',(state.single?'第 '+(view.board+1)+' 板':'整图')+' · 已放 / 应放');
    $('choice').hidden=!state.filter;
    const chosen=colors.find(c=>c.hex===state.filter);
    if(chosen){
      put('activeColor',chosen.symbol+' · '+chosen.hex);
      put('hide',chosen.hidden?'恢复格内编号':'隐藏格内编号');
    }
    press('all',!state.filter);
  }
  function describe(){
    const {point,allowed,marked,remaining,rowLeft}=view;
    const i=state.cursor,hex=grid.cells[i],done=marked.has(i),which=colors.find(c=>c.hex===hex);
    $('swatch').style.backgroundColor=hex||'';$('swatch').classList.toggle('empty',!hex);
    put('cursor',!hex?'空位 · 不放豆':which.symbol+'　'+hex+' · '+(done?'已放':'待放')+(!allowed(i)?' · 筛选外':''));
    put('coords','图上 '+(point.y+1)+' 行 '+(point.x+1)+' 列 · 原图第 '+(point.original+1)+' 列 · 第 '+(point.board+1)+' 板内 '+(point.v+1)+' 行 '+(point.u+1)+' 列');
    put('orientation',state.mirror?'左右镜像 · 左端对应原图第 '+(grid.width-view.area.x)+' 列':
      '正向 · 从原图第 '+(view.area.x+1)+' 列开始');
    $('orientation').parentElement.classList.toggle('reverse',state.mirror);
    $('mark').disabled=!allowed(i);put('mark',done?'取消已放':'放好这颗');
    $('next').disabled=!remaining.length;
    $('rowDone').disabled=!rowLeft.length;
    put('rowDone','完成本行 · '+rowLeft.length);
    $('rowDone').title='仅限当前范围和所选颜色';
    $('canvas').setAttribute('aria-label','拼豆图。'+$('orientation').textContent+'。'+$('cursor').textContent+'。'+$('coords').textContent);
  }
  function refresh(center=false){
    state=progress.state;view=L.view(grid,state);colors=L.stats(grid,state);
    put('summary',grid.width+' 列 × '+grid.height+' 行 · '+colors.length+' 色 · '+total+' 颗 · '+(grid.cells.length-total)+' 空位');
    put('total',state.done.length+' / '+total+' 颗');
    $('overall').max=total;$('overall').value=state.done.length;
    press('front',!state.mirror);press('mirror',state.mirror);
    press('codes',showCodes);press('quick',quick);
    $('undo').disabled=!progress.past.length;$('redo').disabled=!progress.future.length;
    renderOptions();colorRows();describe();dirty();
    board.update(grid,state,view,colors,showCodes,center);
  }
  function goto(index,center=true){
    if(index<0||index>=grid.cells.length)return;
    progress.configure({cursor:index});refresh(center);
  }
  function focusMap(){ $('canvas').focus({preventScroll:true}); }
  function pick(index){
    goto(index,false);
    if(quick&&board.pitch<12){
      board.locate();feedback('已放大查看，刚才没有标记。核对后再点一下标记。');
    }else if(quick)toggle();
    else feedback($('coords').textContent);
    focusMap();
  }
  function completed(){
    if(state.done.length===total)return '整图已全部标记完成，请对照实物核验。';
    if(!view.remaining.length)return '当前范围已完成。可换一块底板或切换颜色。';
    return '当前范围还要放 '+view.remaining.length+' 颗。';
  }
  function toggle(){
    if(!view.allowed(state.cursor)){
      feedback(grid.cells[state.cursor]?'这是筛选外的颜色。点「全部颜色」再标记。':'这是空格，不能标记。',true);
      return;
    }
    progress.toggle();refresh();
    feedback((view.marked.has(state.cursor)?'已标记。':'已取消标记。')+completed());
  }
  function next(){
    const index=view.next();
    if(index<0){feedback('当前范围已没有待放的豆子。');return;}
    goto(index);focusMap();feedback('已定位。'+completed());
  }
  function move(key){
    if(key===' '||key==='Enter'){toggle();return;}
    if(key.toLowerCase()==='n'){next();return;}
    const {area,point,plan}=view;
    let {x,y}=point;
    if(key==='ArrowUp')y--;if(key==='ArrowDown')y++;
    if(key==='ArrowLeft')x--;if(key==='ArrowRight')x++;
    if(key==='Home')x=area.x;if(key==='End')x=area.x+area.w-1;
    if(x>=area.x&&x<area.x+area.w&&y>=area.y&&y<area.y+area.h)goto(plan.at(x,y));
  }
  on('mark',toggle);on('next',next);
  on('rowDone',()=>{
    const n=view.rowLeft.length;if(!n)return;
    const which=colors.find(c=>c.hex===state.filter);
    const where=(state.single?'第 '+(view.board+1)+' 板内，':'整图范围，')+'图上第 '+(view.point.y+1)+' 行';
    dialog('核对本行',[el('p',where+'。'+(which?'只标记 '+which.symbol+' 的':'标记所有颜色的')+'剩余 '+n+' 颗。'),
      el('p','本次操作可整行撤回，不会改变空位或已经完成的格子。','note')],'确认已放 '+n+' 颗',()=>{
      close();progress.markRow();refresh();feedback(completed());
    });
  });
  function history(redo){
    const changed=redo?progress.redo():progress.undo();
    if(changed){refresh();feedback((redo?'已重做。':'已撤回。')+completed());}
  }
  on('undo',()=>history(false));on('redo',()=>history(true));
  function direction(mirror){
    if(state.mirror===mirror)return;
    progress.configure({mirror});refresh(true);board.ensureVisible(true);board.draw();
    feedback('已切换方向。整图先左右翻转再分板，进度与光标仍跟随原格。');
  }
  on('front',()=>direction(false));on('mirror',()=>direction(true));
  function setSize(){
    const raw=$('size').value;
    if(!/^\d{1,2}$/.test(raw)||+raw<5||+raw>58){
      put('pending','板宽应为 5–58 的整数，仍按 '+state.size+' 格分板。按 Esc 恢复。');
      $('pending').hidden=false;$('size').select();return;
    }
    progress.configure({size:+raw});$('size').value=progress.state.size;
    refresh(true);feedback('每块底板 '+state.size+' × '+state.size+'，末板只显示有效行列。');
  }
  on('resize',setSize);
  $('size').addEventListener('input',dirty);
  $('size').addEventListener('keydown',e=>{
    if(e.key==='Enter')setSize();
    if(e.key==='Escape'){$('size').value=state.size;dirty();}
  });
  function ready(){
    if($('size').value===String(state.size))return true;
    dirty();$('size').focus();return false;
  }
  $('board').addEventListener('change',()=>{
    const raw=$('board').value;
    if(raw==='all')progress.configure({single:false});
    else{
      const indices=view.plan.indices(+raw);
      const i=indices.includes(state.cursor)?state.cursor:indices.find(i=>view.allowed(i)&&!view.marked.has(i))??
        indices.find(i=>grid.cells[i])??indices[0];
      progress.configure({single:true,cursor:i});
    }
    board.zoom=null;refresh(true);feedback('范围已切换，整图进度保留。');
  });
  on('fit',()=>board.magnify(0));on('plus',()=>board.magnify(1));on('minus',()=>board.magnify(-1));
  on('jump',()=>{board.locate();focusMap();});
  on('codes',()=>{
    showCodes=!showCodes;refresh();
    if(showCodes&&board.pitch<24)board.locate();
    feedback(showCodes?'格内显示编号。小于 18 像素时显示圆豆，请放大看编号。':'已恢复圆豆视图。');
  });
  on('quick',()=>{
    quick=!quick;press('quick',quick);
    if(quick&&board.pitch<12)board.locate();
    feedback(quick?'点格标记已打开，点一下会切换已放状态。':'点击只查看，按空格或操作按钮才标记。');
  });
  function chooseColor(hex){
    const indices=view.indices;
    const hit=hex?indices.find(i=>grid.cells[i]===hex&&!view.marked.has(i))??indices.find(i=>grid.cells[i]===hex):undefined;
    progress.configure({filter:hex,cursor:hit??state.cursor});refresh(true);
    feedback(!hex?'已取消筛选。':hit===undefined?'当前板上没有该色，可切到整图查看。':'已高亮所选颜色，其他颜色不能标记。');
  }
  on('palette',e=>{
    const b=e.target.closest('button[data-hex]');if(b)chooseColor(b.dataset.hex===state.filter?null:b.dataset.hex);
  });
  on('all',()=>chooseColor(null));
  on('hide',()=>{
    const k=state.filter;if(!k)return;
    const hidden=state.hidden.includes(k)?state.hidden.filter(v=>v!==k):[...state.hidden,k];
    progress.record({hidden});refresh();feedback('格内编号显示已更新，计数和位置没有改变。');
  });

  function review(data,isSample=false){
    const map=data.grid,n=map.cells.filter(Boolean).length,options=data.state;
    const desc=map.width+' 列 × '+map.height+' 行，'+G.palette(map).length+' 色，'+n+' 颗，空位 '+(map.cells.length-n)+' 个。';
    const items=[el('p',desc),el('p',map.brand?'色板「'+map.brand+'」。保留原表提供的精确色号。':'本图编号按颗数从多到少排列，同数按 HEX 排列。可再填入精确色号对照。')];
    if(options)items.push(el('p','工程保存了 '+options.done.length+' 颗已放记录，方向为'+(options.mirror?'左右镜像。':'正向。')));
    else items.push(el('p','导入后的正向就是原文件从左到右的顺序。如果源文件已翻过，请先核对方向。','note'));
    if(saved!==stamp())items.push(el('p','当前工程有未确认保存的改动。需要保留时请取消，先保存进度。','warning'));
    items.push(el('p','打开后将替换当前图纸并清空撤回历史。','note'));
    dialog(isSample?'重开灯塔港':options?'打开工程':'核对新格表',items,'替换当前图纸',()=>{
      close();init(map,options,isSample);feedback('载入完成。'+desc);
    });
  }
  function paste(body=''){
    const label=el('label','粘贴已有格表'),input=el('textarea'),btn=el('button','选择本机 CSV 文件');
    input.id='data';input.value=body;input.spellcheck=false;input.wrap='off';label.append(input);
    input.placeholder='#FFFFFF,TRANSPARENT,#183F56\n#EB6246,#FFFFFF,TRANSPARENT';
    btn.addEventListener('click',()=>$('file').click());
    dialog('导入逐格 CSV',[btn,el('p','一种格式是无表头矩阵，每格写 #RRGGBB，空位写 TRANSPARENT，逗号分隔。另一种是带色板、尺寸、数量统计和「逐格 HEX」段的完整豆点表。'),
      label,el('p','UTF-8，最多 512 KiB、120 × 120 格、96 色。无法从采购清单、截图或白化的背景反推出原格。','note')],
      '核对格表',()=>review({grid:G.parse(input.value)}));
  }
  function bindFile(id,project){
    const control=$(id);
    control.addEventListener('change',async()=>{
      const file=control.files[0];control.value='';
      if(!file)return;
      const epochAtRead=dialog('正在核对本机文件',[el('p','关闭窗口可以取消本次载入。')]);
      put('cancel','取消读取');
      try{
        guard(file.size>0,'文件为空');
        guard(file.size<=(project?G.LIMIT.project:G.LIMIT.bytes),project?'工程文件超过 1 MiB':'CSV 超过 512 KiB');
        const bytes=await file.arrayBuffer();
        if(!current(epochAtRead))return;
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('请选择 UTF-8 编码的文件');}
        review(project?L.restore(text):{grid:G.parse(text)});
      }catch(error){
        if(current(epochAtRead))dialog('没有替换图纸',[el('p',error.message,'warning'),el('p','当前工程保持不变。')]);
      }
    });
  }
  on('import',()=>paste());on('open',()=>$('project').click());
  bindFile('file',false);bindFile('project',true);
  on('reset',()=>review({grid:BeadSample.harbour()},true));
  function labelDialog(value){
    const label=el('label','色号与 HEX · 每行两列，逗号分隔'),input=el('textarea');
    const list=el('details'),helper=el('button','填入本图全部颜色'),reset=el('button','清除自定义色号');
    input.wrap='off';input.spellcheck=false;input.id='chart';input.placeholder='T01,#FFFFFF\nA03,#183F56';
    input.value=value??state.names.map(c=>c.code+','+c.hex).join('\n');label.append(input);
    const info=colors.map(c=>c.symbol+'　'+c.hex+'　'+c.count+' 颗').join('\n');
    list.append(el('summary','查看本图编号和颜色'),el('pre',info));
    helper.addEventListener('click',()=>{
      const rows=colors.map(c=>(c.symbol.startsWith('·')?'':c.symbol)+','+c.hex).join('\n');
      if(input.value.trim()&&!window.confirm('将替换输入区内容，继续填入全部颜色吗？'))return;
      input.value=rows;input.focus();
    });
    reset.addEventListener('click',()=>{
      dialog('恢复图纸原编号',[el('p','将清除本次添加的所有自定义色号，保留原表中的编号、完成进度和隐藏选项。')],'恢复原编号',()=>{
        close();progress.record({names:[]});refresh();feedback('已恢复图纸原编号。');
      });
    });
    reset.disabled=!state.names.length;
    dialog('设置精确色号',[el('p','请使用自己的色卡。无表头，色号为 1–8 个英文字母、数字、点、短横线或下划线，首位需为字母或数字。每个颜色与色号一一对应。'),
      list,helper,label,el('p','仅替换精确匹配项。未匹配的颜色保留现有编号。填入全部颜色后请补齐色号，或删除无需改动的行。','note'),reset],
      '预览对照',()=>{
        const value=input.value,comparison=L.applyChart(grid,state,G.chart(value));
        const after=L.colors(grid,{...state,names:comparison.names});
        const lines=after.map((c,i)=>c.hex+'　'+colors[i].symbol+' → '+c.symbol).join('\n');
        const detail=el('details'),back=el('button','返回修改');detail.open=true;detail.append(el('summary','本图所有编号'),el('pre',lines));
        back.addEventListener('click',()=>labelDialog(value));
        dialog('核对精确匹配',[el('p','本图匹配 '+comparison.matched+' 色，保留未匹配 '+comparison.unmatched+' 色。另有 '+comparison.extra+' 色未用到。'),detail,back],
          '应用色号',()=>{
            close();progress.record({names:comparison.names});refresh();feedback('已应用精确色号，原图位置与进度保持不变。');
          });
      });
  }
  on('labels',()=>labelDialog());
  on('save',()=>{
    if(!ready())return;
    try{
      const body=L.serialize(grid,state);
      download(new Blob([body],{type:'application/json;charset=utf-8'}),'beadside-project.json');
      requested=stamp();dirty();feedback('已请求下载工程 JSON，请在下载目录确认已保存。');
    }catch(error){feedback(error.message,true);}
  });
  on('ack',()=>{
    if(requested!==stamp())return;
    saved=requested;dirty();feedback('你已确认保存这版工程。后续更改仍需重新保存。');
  });
  on('export',()=>{
    if(!ready())return;
    const items=[el('p','一次下载一个 ZIP，包括整图正向和左右镜像两张 PNG、两份逐格 CSV、共同数量表和说明。'),
      el('p','当前板宽 '+state.size+' 格 · '+total+' 颗 · '+colors.length+' 色 · '+state.hidden.length+' 色隐藏格内编号。'),
      el('p','工作图包含所有颜色，按整图重新分板，忽略当前筛选和已放标记。只隐藏格内文字，仍会保留该色的豆子。'),
      el('p','仅在本机生成。此包不带进度，继续拼制请单独保存工程。打印尺寸不对应实体底板。','note')];
    dialog('下载正反工作图',items,'生成并下载 ZIP',async id=>{
      put('confirm','正在生成…');
      try{
        const blob=await S.pair(grid,state);
        if(!current(id))return;
        download(blob,'beadside-pair.zip');close();
        feedback('正反图下载已发起。解压后 front 为原方向，mirror 为左右镜像。');
      }finally{if(current(id))put('confirm','生成并下载 ZIP');}
    });
  });
  on('help',()=>dialog('跟拼说明',[
    el('p','1　用示例练习，或导入逐格 CSV。工作台不识别原照片，不自动猜色号。缺少色卡时用 ·01 这样的本图编号。'),
    el('p','2　确认施工时要看的方向。整图左右翻转后，从新的左上角分板，底板从左到右、从上到下编号。原图进度始终跟随原来那一格。'),
    el('p','3　点图查格，选择颜色高亮。空格键或「放好这颗」改变进度，N 定位当前范围的下一颗。可选择单板，方向键只在当前范围移动。'),
    el('p','4　「完成本行」只影响当前范围内符合筛选的剩余豆子。最近 60 次标记和色号调整可撤回。切换方向、板宽或筛选不会撤回已放记录。'),
    el('p','5　正反图是工作图。续拼要保存工程 JSON，文件包含格表、板宽、方向、编号和进度，不含撤回历史。保存后请到下载目录查验。'),
    el('p','透明标记表示空位。实白与透明分开统计。真实拼制前请自行核对编号、方向和板缝。','note')
  ]));
  window.addEventListener('beforeunload',e=>{if(saved!==stamp()){e.preventDefault();e.returnValue=true;}});
  init(BeadSample.harbour(),null,true);
})();

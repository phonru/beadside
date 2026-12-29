(function(root){
  'use strict';
  const PAD=23,NAVY='#17364C',ORANGE='#BC431D',PAPER='#EFF1EC';
  const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
  class Board{
    constructor(frame,stage,canvas,select,move){
      this.frame=frame;this.stage=stage;this.canvas=canvas;
      this.select=select;this.move=move;
      this.zoom=null;this.painting=false;
      frame.addEventListener('scroll',()=>this.schedule());
      window.addEventListener('resize',()=>{if(this.grid)this.resize(true);});
      canvas.addEventListener('click',e=>{
        const box=canvas.getBoundingClientRect();
        if(e.clientX<box.left+PAD||e.clientX>=box.right-PAD||
          e.clientY<box.top+PAD||e.clientY>=box.bottom-PAD)return;
        const rect=stage.getBoundingClientRect();
        const col=Math.floor((e.clientX-rect.left-PAD)/this.pitch),row=Math.floor((e.clientY-rect.top-PAD)/this.pitch);
        const {area,plan}=this.view;
        if(col>=0&&col<area.w&&row>=0&&row<area.h)this.select(plan.at(area.x+col,area.y+row));
      });
      canvas.addEventListener('keydown',e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        if(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','Home','End',' ','Enter','n','N'].includes(e.key)){
          e.preventDefault();
          if(!e.repeat||e.key.startsWith('Arrow'))this.move(e.key);
        }
      });
    }
    update(grid,state,view,colors,showCodes,center=false){
      const resized=this.grid!==grid||this.view?.area.w!==view.area.w||this.view?.area.h!==view.area.h;
      this.grid=grid;this.state=state;this.view=view;this.showCodes=showCodes;
      this.colors=new Map(colors.map(c=>[c.hex,{...c,ink:BeadSheet.light(c.hex)?'#000000':'#FFFFFF'}]));
      if(resized)this.resize(center);
      else{
        if(center)this.ensureVisible(false);
        this.draw();
      }
    }
    schedule(){
      if(this.painting)return;
      this.painting=true;requestAnimationFrame(()=>{this.painting=false;this.draw();});
    }
    resize(center){
      const {area}=this.view,{frame,canvas,stage}=this;
      const maxH=Math.max(110,parseFloat(getComputedStyle(frame).maxHeight)-2);
      const available=frame.offsetWidth-2;
      const unit=clamp(Math.floor(Math.min((available-2*PAD)/area.w,(maxH-2*PAD)/area.h)),2,44);
      this.pitch=this.zoom||unit;
      const hint=document.getElementById('density');
      if(hint)hint.hidden=this.pitch>=12;
      const w=area.w*this.pitch+2*PAD,h=area.h*this.pitch+2*PAD;
      stage.style.width=w+'px';stage.style.height=h+'px';
      stage.style.marginBlock=Math.max(0,(110-h)/2)+'px';
      canvas.style.width=canvas.style.height='1px';
      const cw=Math.min(w,frame.clientWidth),ch=Math.min(h,frame.clientHeight);
      this.ratio=Math.min(2,window.devicePixelRatio||1);
      canvas.style.width=cw+'px';canvas.style.height=ch+'px';
      canvas.width=Math.round(cw*this.ratio);canvas.height=Math.round(ch*this.ratio);
      this.cw=cw;this.ch=ch;
      if(center)this.ensureVisible(true);
      else frame.scrollTo(0,0);
      this.draw();
    }
    magnify(step){
      this.zoom=step?clamp(this.pitch+(step>0?Math.max(3,Math.ceil(this.pitch*.42)):-Math.max(3,Math.ceil(this.pitch*.28))),2,60):null;
      this.resize(step!==0);
    }
    locate(){
      this.zoom=Math.max(35,this.pitch);this.resize(true);
    }
    ensureVisible(always){
      const {point,area}=this.view,{frame,pitch}=this;
      const x=(point.x-area.x+.5)*pitch+PAD,y=(point.y-area.y+.5)*pitch+PAD;
      const nearEdge=(p,scroll,size)=>p-scroll<PAD+pitch/2||p-scroll>size-PAD-pitch/2;
      if(always||nearEdge(x,frame.scrollLeft,frame.clientWidth))frame.scrollLeft=x-frame.clientWidth/2;
      if(always||nearEdge(y,frame.scrollTop,frame.clientHeight))frame.scrollTop=y-frame.clientHeight/2;
    }
    draw(){
      if(!this.grid)return;
      const {canvas,cw,ch,ratio,frame,pitch:u,grid,state,view,colors}=this;
      const {area,point,plan,marked}=view;
      const ctx=canvas.getContext('2d',{alpha:false});
      const ox=PAD-frame.scrollLeft,oy=PAD-frame.scrollTop;
      const col0=clamp(Math.floor(-ox/u),0,area.w),col1=clamp(Math.ceil((cw-ox)/u),0,area.w);
      const row0=clamp(Math.floor(-oy/u),0,area.h),row1=clamp(Math.ceil((ch-oy)/u),0,area.h);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
      function dot(x,y,r,color){
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
      }
      function text(t,x,y,px,color,max=100){
        ctx.font='bold '+px+'px Consolas,monospace';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillStyle=color;ctx.fillText(t,x,y,max);
      }
      rect(0,0,cw,ch,PAPER);
      ctx.save();ctx.beginPath();ctx.rect(PAD-2,PAD-2,cw-PAD*2+4,ch-PAD*2+4);ctx.clip();
      for(let r=row0;r<row1;r++)for(let c=col0;c<col1;c++){
        const i=plan.at(area.x+c,area.y+r),hex=grid.cells[i];
        const x=ox+c*u,y=oy+r*u,cx=x+u*.5,cy=y+u*.5;
        if(!hex){
          if(u>=6)dot(cx,cy,Math.min(2,u*.085),'#A4B4B2');
          continue;
        }
        const color=colors.get(hex),muted=state.filter&&state.filter!==hex,done=marked.has(i);
        const codes=this.showCodes&&u>=18;
        if(muted)ctx.globalAlpha=.19;
        if(u<8){
          rect(x,y,u,u,hex);
          rect(x,y,1,1,color.ink);
          if(done)rect(x,y+u-1,u,1,color.ink);
        }else if(codes){
          rect(x+.5,y+.5,u-1,u-1,hex);
          if(hex==='#FFFFFF'){ctx.strokeStyle='#B7C3C4';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,u-1,u-1);}
          if(!color.hidden&&!done){
            if(color.symbol.length<=4)text(color.symbol,cx,cy+.5,clamp(u*.45,10,20),color.ink,u-3);
            else{
              const split=Math.ceil(color.symbol.length/2);
              text(color.symbol.slice(0,split),cx,cy-u*.19,clamp(u*.34,8,18),color.ink,u-3);
              text(color.symbol.slice(split),cx,cy+u*.19,clamp(u*.34,8,18),color.ink,u-3);
            }
          }
        }else{
          dot(cx,cy+.45,u*.486,'#AAB9B7');
          dot(cx,cy-.3,u*.466,hex);
          dot(cx,cy-.05,u*.205,'#182E4740');
          dot(cx,cy+u*.028,u*.156,PAPER);
          if(u>12){
            ctx.beginPath();ctx.arc(cx,cy,u*.37,Math.PI*1.1,Math.PI*1.55);
            ctx.strokeStyle='#FFFFFF66';ctx.lineWidth=Math.max(1,u*.065);ctx.stroke();
          }
        }
        if(done&&u>=8){
          dot(cx,cy,u*.36,'#114D49');
          ctx.beginPath();ctx.moveTo(x+.31*u,y+.51*u);ctx.lineTo(x+.46*u,y+.65*u);ctx.lineTo(x+.71*u,y+.35*u);
          ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,u*.08);ctx.stroke();
        }
        ctx.globalAlpha=1;
      }
      for(const vertical of [true,false]){
        const first=vertical?col0:row0,last=vertical?col1:row1,offset=vertical?area.x:area.y;
        for(let i=first;i<=last;i++){
          const n=offset+i;
          const joint=n%state.size===0&&n!==0&&i!==0&&i!==(vertical?area.w:area.h);
          if(!joint&&(n%5||u<8))continue;
          const size=joint?2:1,color=joint?'#E06936':'#24445A27';
          if(vertical)rect(ox+u*i-(joint?1:0),oy,size,area.h*u,color);
          else rect(ox,oy+u*i-(joint?1:0),area.w*u,size,color);
        }
      }
      const px=ox+(point.x-area.x)*u,py=oy+(point.y-area.y)*u;
      for(const [tone,thickness] of [['#FFFFFF',4],['#B83111',2]]){
        ctx.lineWidth=thickness;ctx.strokeStyle=tone;ctx.strokeRect(px,py,Math.max(3,u),Math.max(3,u));
      }
      ctx.restore();
      for(const vertical of [true,false]){
        const first=vertical?col0:row0,last=vertical?col1:row1;
        const focus=vertical?point.x:point.y,offset=vertical?area.x:area.y;
        const interval=u>=24?1:u>=6?5:10;
        for(let i=first;i<last;i++){
          const n=offset+i,c=(vertical?ox:oy)+(i+.5)*u,edge=vertical?cw:ch;
          if(c<PAD||c>edge-PAD)continue;
          if(n!==focus&&((n+1)%interval!==0||Math.abs(n-focus)*u<19))continue;
          const value=n+1,ink=n===focus?ORANGE:NAVY;
          if(vertical){
            text(value,c,11,11,ink);text(value,c,ch-10,11,ink);
          }else{
            text(value,10,c,11,ink);text(value,cw-11,c,11,ink);
          }
        }
      }
    }
  }
  root.BeadBoard=Board;
})(globalThis);

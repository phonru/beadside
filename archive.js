(function(root){
  'use strict';
  // Small ZIPs for generated worksheets. Only flat file names and stored data.
  const lut=Uint32Array.from({length:256},(_,n)=>{
    for(let j=0;j<8;j++)n=(n&1)?(n>>>1)^0xedb88320:n>>>1;
    return n>>>0;
  });
  function crc32(data){
    let crc=0xffffffff;
    for(let i=0;i<data.length;i++)crc=(crc>>>8)^lut[(crc^data[i])&255];
    return (~crc)>>>0;
  }
  function header(n){
    const data=new Uint8Array(n),view=new DataView(data.buffer);
    return {data,u16:(at,v)=>view.setUint16(at,v,true),u32:(at,v)=>view.setUint32(at,v,true)};
  }
  function zip(files){
    if(!Array.isArray(files)||!files.length||files.length>16)throw Error('打包文件数量有误');
    const used=new Set(),local=[],directory=[];
    const encoder=new TextEncoder();
    let offset=0,dirSize=0;
    for(const entry of files){
      const {name,bytes}=entry;
      if(typeof name!=='string'||!/^[a-z][a-z0-9_-]{0,40}\.[a-z]{2,4}$/.test(name)||used.has(name))
        throw Error('打包文件名无效或重复');
      if(!(bytes instanceof Uint8Array)||!bytes.length||offset+bytes.length>32*1024*1024)
        throw Error('请使用较小的图样');
      used.add(name);
      const key=encoder.encode(name),a=header(30),b=header(46),crc=crc32(bytes);
      a.u32(0,0x04034b50);a.u16(4,20);a.u16(6,0x800);a.u16(12,0x21);
      a.u32(14,crc);a.u32(18,bytes.length);a.u32(22,bytes.length);a.u16(26,key.length);
      b.u32(0,0x02014b50);b.u16(4,20);
      b.data.set(a.data.subarray(4),6);b.u32(42,offset);
      local.push(a.data,key,bytes);directory.push(b.data,key);
      offset+=30+key.length+bytes.length;dirSize+=46+key.length;
    }
    const end=header(22);
    end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);
    end.u32(12,dirSize);end.u32(16,offset);
    return new Blob([...local,...directory,end.data],{type:'application/zip'});
  }
  const api={zip,crc32};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BeadArchive=api;
})(globalThis);

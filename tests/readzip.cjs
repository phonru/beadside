'use strict';
const a=require('node:assert/strict'),zlib=require('node:zlib');
function unpack(b){
  const u16=i=>b.readUInt16LE(i),u32=i=>b.readUInt32LE(i);
  const end=b.length-22;
  a.equal(u32(end),0x06054b50);a.equal(u16(end+20),0);
  const size=u16(end+8),start=u32(end+16);
  a.equal(size,u16(end+10));a.equal(u32(end+12),end-start);
  let at=start,last=0;
  const files=Object.create(null);
  for(let i=0;i<size;i++){
    a.equal(u32(at),0x02014b50);
    const offset=u32(at+42);a.equal(offset,last);
    a.equal(u32(offset),0x04034b50);
    a.equal(u16(at+10),0);a.equal(u16(at+8),0x800);
    const name=b.toString('utf8',at+46,at+46+u16(at+28));
    a.equal(name,b.toString('utf8',offset+30,offset+30+u16(offset+26)));
    a.equal(u32(at+20),u32(at+24));a.equal(u32(at+20),u32(offset+18));
    const data=offset+30+u16(offset+26)+u16(offset+28);
    last=data+u32(at+24);
    const body=b.subarray(data,last);
    a.equal(u32(at+16),zlib.crc32(body));a.equal(u32(offset+14),u32(at+16));
    a.ok(!(name in files));files[name]=body;
    at+=46+u16(at+28)+u16(at+30)+u16(at+32);
  }
  a.equal(at,end);a.equal(last,start);
  return files;
}
module.exports={unpack};

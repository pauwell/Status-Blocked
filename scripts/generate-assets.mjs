import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const output = path.resolve('public/assets');
fs.mkdirSync(path.join(output, 'sprites'), { recursive: true });
fs.mkdirSync(path.join(output, 'tilesets'), { recursive: true });

function png(width, height, paint) {
  const pixels = Buffer.alloc(width * height * 4);
  const put = (x, y, color) => {
    if (x < 0 || y < 0 || x >= width || y >= height || color === null) return;
    const offset = (y * width + x) * 4;
    pixels[offset] = color[0]; pixels[offset + 1] = color[1]; pixels[offset + 2] = color[2]; pixels[offset + 3] = color[3] ?? 255;
  };
  const rect = (x, y, w, h, color) => { for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) put(px, py, color); };
  paint({ put, rect });
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buffer) => { let c = 0xffffffff; for (const byte of buffer) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const name = Buffer.from(type); const size = Buffer.alloc(4); size.writeUInt32BE(data.length); const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc(Buffer.concat([name, data]))); return Buffer.concat([size, name, data, checksum]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  const scanlines = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) pixels.copy(scanlines, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))]);
}
const save = (relative, width, height, paint) => fs.writeFileSync(path.join(output, relative), png(width, height, paint));
const C = { ink:[39,39,33], shadow:[48,47,38], cream:[190,181,151], light:[222,210,174], teal:[83,119,111], teal2:[111,145,131], mustard:[174,143,72], burgundy:[117,66,61], skin:[204,157,122], hair:[54,45,38], olive:[103,105,73], metal:[115,116,102], screen:[97,127,116], paper:[214,204,176] };

// 16px tiles: carpet, worn carpet, wall, window, rug, meeting floor, warning floor, vent.
save('tilesets/office.png', 128, 16, ({rect}) => {
  for (let i=0;i<8;i++) {
    const x=i*16; const base=[C.olive,[91,93,67],[117,108,84],[100,113,102],[126,111,81],[105,100,75],[127,85,69],[105,107,99]][i];
    rect(x,0,16,16,base);
    if (i<2) { rect(x+2,3,1,1,[133,128,95]); rect(x+10,9,2,1,[73,77,58]); rect(x+6,13,1,1,[146,132,88]); }
    if (i===2) { rect(x,0,16,4,[67,67,58]); rect(x,13,16,3,[54,55,47]); rect(x+3,6,9,1,[129,120,99]); }
    if (i===3) { rect(x+2,2,12,10,[88,111,102]); rect(x+3,3,10,8,[148,156,135]); rect(x+7,3,1,8,[78,82,69]); rect(x+3,7,10,1,[78,82,69]); }
    if (i===4) { rect(x,0,16,2,[143,123,83]); rect(x,14,16,2,[143,123,83]); rect(x+2,2,12,12,[118,98,68]); }
    if (i===6) { rect(x+3,2,10,1,[188,71,55]); rect(x+2,6,12,1,[188,71,55]); rect(x+4,10,8,1,[188,71,55]); }
    if (i===7) { for(let k=2;k<15;k+=4) rect(x+k,4,1,8,[65,67,59]); }
  }
});

// 32x24 office props, arranged as 8 original sprite frames.
save('sprites/office_props.png', 256, 96, ({rect}) => {
  const frame=(index, draw)=>draw((index%8)*32,Math.floor(index/8)*24);
  frame(0,(x,y)=>{ rect(x+2,y+7,28,12,[126,86,57]); rect(x+3,y+6,26,3,[173,128,78]); rect(x+5,y+19,3,5,[69,57,43]); rect(x+24,y+19,3,5,[69,57,43]); rect(x+10,y+2,12,6,[50,56,52]); rect(x+11,y+3,10,4,C.screen); rect(x+13,y+8,6,2,[81,76,58]); rect(x+26,y+8,3,3,[214,205,169]); });
  frame(1,(x,y)=>{ rect(x+5,y+3,22,17,[81,78,63]); rect(x+7,y+5,18,11,[128,145,127]); rect(x+9,y+7,10,1,[197,188,153]); rect(x+9,y+10,13,1,[197,188,153]); rect(x+11,y+18,10,4,[55,58,50]); rect(x+14,y+21,4,3,[130,119,89]); });
  frame(2,(x,y)=>{ rect(x+8,y+5,16,8,[112,81,54]); rect(x+6,y+13,20,3,[151,111,69]); rect(x+8,y+16,3,7,[59,57,46]); rect(x+21,y+16,3,7,[59,57,46]); rect(x+11,y+7,10,1,[187,151,93]); });
  frame(3,(x,y)=>{ rect(x+6,y+5,20,13,[127,127,113]); rect(x+8,y+3,16,3,[173,170,145]); rect(x+9,y+7,14,7,[72,91,83]); rect(x+10,y+8,12,1,[173,170,145]); rect(x+9,y+18,14,5,[68,67,56]); rect(x+23,y+9,4,6,[143,78,62]); });
  frame(4,(x,y)=>{ rect(x+9,y+7,14,14,[102,78,54]); rect(x+7,y+5,18,3,[156,113,70]); rect(x+11,y+9,10,1,[202,173,122]); rect(x+12,y+21,8,2,[59,59,48]); rect(x+14,y+12,4,1,[59,59,48]); });
  frame(5,(x,y)=>{ rect(x+7,y+16,18,3,[89,89,61]); rect(x+9,y+8,4,8,[73,99,66]); rect(x+14,y+4,5,12,[81,108,70]); rect(x+20,y+10,4,6,[93,115,72]); rect(x+13,y+7,1,3,[165,151,104]); rect(x+9,y+19,2,3,[79,65,47]); rect(x+22,y+19,2,3,[79,65,47]); });
  frame(6,(x,y)=>{ rect(x+5,y+4,22,17,[68,70,62]); rect(x+7,y+6,18,4,[124,126,108]); rect(x+7,y+12,18,7,[51,58,53]); rect(x+9,y+13,14,1,[191,79,59]); rect(x+9,y+16,7,1,[159,147,113]); rect(x+18,y+16,4,1,[159,147,113]); rect(x+10,y+21,3,2,[45,47,41]); rect(x+20,y+21,3,2,[45,47,41]); });
  frame(7,(x,y)=>{ rect(x+2,y+7,28,10,[120,88,60]); rect(x+4,y+5,24,3,[170,130,84]); rect(x+6,y+17,3,6,[63,57,46]); rect(x+23,y+17,3,6,[63,57,46]); rect(x+9,y+8,4,3,[207,196,166]); rect(x+18,y+8,7,2,[71,90,81]); });
});

function person(base, hair, shirt, frame) {
  const [put, rect]=[base.put,base.rect];
  rect(4,3,8,5,hair); rect(3,5,2,5,hair); rect(11,5,2,4,hair); rect(5,6,1,1,C.skin); rect(10,6,1,1,C.skin);
  rect(4,8,8,8,shirt); rect(3,9,2,6,shirt); rect(11,9,2,6,shirt);
  rect(5,16,3,5,C.ink); rect(9,16,3,5,C.ink);
  rect(5,21,3,2,[76,63,50]); rect(9,21,3,2,[76,63,50]);
  if(frame%2){ rect(2,11,2,3,shirt); rect(12,9,2,3,shirt); rect(5,20,3,1,C.shadow); rect(9,21,3,1,C.shadow); }
  if(frame===3){ rect(4,3,2,1,C.light); }
}
for (const [file,hair,shirt] of [['player.png',C.hair,C.teal],['mina.png',[43,39,34],[125,91,75]],['jules.png',[73,53,42],[89,113,111]],['ash.png',[89,78,56],[139,118,71]]]) {
  save(`sprites/${file}`,64,24,({rect,put})=>{ for(let f=0;f<4;f++){const dx=f*16; person({put:(x,y,c)=>put(dx+x,y,c),rect:(x,y,w,h,c)=>rect(dx+x,y,w,h,c)},hair,shirt,f); } });
}

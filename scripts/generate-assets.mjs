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
const C = { ink:[25,35,39], shadow:[35,47,51], cream:[192,208,198], light:[228,237,221], teal:[49,124,122], teal2:[93,184,164], mustard:[225,179,80], burgundy:[154,78,73], skin:[212,163,126], hair:[45,42,39], olive:[133,158,137], metal:[102,127,128], screen:[76,150,165], paper:[217,228,210] };

// 16px tiles: carpet, worn carpet, wall, window, rug, meeting floor, warning floor, vent.
save('tilesets/office.png', 128, 16, ({rect}) => {
  for (let i=0;i<8;i++) {
    const x=i*16; const base=[C.olive,[120,147,132],[107,131,119],[84,137,136],[85,128,119],[145,155,132],[133,84,67],[111,137,139]][i];
    rect(x,0,16,16,base);
    if (i<2) { rect(x+2,3,1,1,[204,216,184]); rect(x+10,9,2,1,[89,112,101]); rect(x+6,13,1,1,[218,214,177]); }
    if (i===2) { rect(x,0,16,4,[44,59,61]); rect(x,13,16,3,[31,43,47]); rect(x+3,6,9,1,[104,132,128]); }
    if (i===3) { rect(x+2,2,12,10,[58,93,94]); rect(x+3,3,10,8,[174,207,186]); rect(x+7,3,1,8,[53,86,88]); rect(x+3,7,10,1,[53,86,88]); }
    if (i===4) { rect(x,0,16,2,[120,164,143]); rect(x,14,16,2,[120,164,143]); rect(x+2,2,12,12,[77,117,109]); }
    if (i===6) { rect(x+3,2,10,1,[188,71,55]); rect(x+2,6,12,1,[188,71,55]); rect(x+4,10,8,1,[188,71,55]); }
    if (i===7) { for(let k=2;k<15;k+=4) rect(x+k,4,1,8,[50,69,72]); }
  }
});

// 32x24 office props, arranged as 8 original sprite frames.
save('sprites/office_props.png', 256, 96, ({rect}) => {
  const frame=(index, draw)=>draw((index%8)*32,Math.floor(index/8)*24);
  frame(0,(x,y)=>{ rect(x+2,y+7,28,12,[67,91,84]); rect(x+3,y+6,26,3,[111,151,121]); rect(x+5,y+19,3,5,[40,50,48]); rect(x+24,y+19,3,5,[40,50,48]); rect(x+10,y+2,12,6,[38,54,58]); rect(x+11,y+3,10,4,C.screen); rect(x+13,y+8,6,2,[62,91,87]); rect(x+26,y+8,3,3,[225,179,80]); });
  frame(1,(x,y)=>{ rect(x+5,y+3,22,17,[81,78,63]); rect(x+7,y+5,18,11,[128,145,127]); rect(x+9,y+7,10,1,[197,188,153]); rect(x+9,y+10,13,1,[197,188,153]); rect(x+11,y+18,10,4,[55,58,50]); rect(x+14,y+21,4,3,[130,119,89]); });
  frame(2,(x,y)=>{ rect(x+8,y+5,16,8,[49,78,78]); rect(x+6,y+13,20,3,[75,124,113]); rect(x+8,y+16,3,7,[39,52,52]); rect(x+21,y+16,3,7,[39,52,52]); rect(x+11,y+7,10,1,[141,189,159]); });
  frame(3,(x,y)=>{ rect(x+6,y+5,20,13,[127,127,113]); rect(x+8,y+3,16,3,[173,170,145]); rect(x+9,y+7,14,7,[72,91,83]); rect(x+10,y+8,12,1,[173,170,145]); rect(x+9,y+18,14,5,[68,67,56]); rect(x+23,y+9,4,6,[143,78,62]); });
  frame(4,(x,y)=>{ rect(x+9,y+7,14,14,[48,75,73]); rect(x+7,y+5,18,3,[89,143,128]); rect(x+11,y+9,10,1,[225,179,80]); rect(x+12,y+21,8,2,[39,52,52]); rect(x+14,y+12,4,1,[39,52,52]); });
  frame(5,(x,y)=>{ rect(x+7,y+16,18,3,[132,91,67]); rect(x+9,y+8,4,8,[90,147,92]); rect(x+14,y+4,5,12,[110,171,101]); rect(x+20,y+10,4,6,[129,184,106]); rect(x+13,y+7,1,3,[206,204,133]); rect(x+9,y+19,2,3,[74,61,49]); rect(x+22,y+19,2,3,[74,61,49]); rect(x+12,y+5,2,2,[190,207,132]); rect(x+21,y+8,2,2,[216,210,141]); });
  frame(6,(x,y)=>{ rect(x+5,y+4,22,17,[68,70,62]); rect(x+7,y+6,18,4,[124,126,108]); rect(x+7,y+12,18,7,[51,58,53]); rect(x+9,y+13,14,1,[191,79,59]); rect(x+9,y+16,7,1,[159,147,113]); rect(x+18,y+16,4,1,[159,147,113]); rect(x+10,y+21,3,2,[45,47,41]); rect(x+20,y+21,3,2,[45,47,41]); });
  frame(7,(x,y)=>{ rect(x+2,y+7,28,10,[67,91,84]); rect(x+4,y+5,24,3,[111,151,121]); rect(x+6,y+17,3,6,[40,50,48]); rect(x+23,y+17,3,6,[40,50,48]); rect(x+9,y+8,4,3,[217,228,210]); rect(x+18,y+8,7,2,[76,150,165]); });
  frame(8,(x,y)=>{ rect(x+3,y+3,26,18,[47,72,76]); rect(x+5,y+5,22,14,[220,211,167]); rect(x+7,y+7,18,10,[133,174,151]); rect(x+8,y+8,16,1,[225,179,80]); rect(x+8,y+11,12,1,[230,236,205]); rect(x+8,y+14,14,1,[230,236,205]); rect(x+13,y+20,6,2,[47,72,76]); });
  frame(9,(x,y)=>{ rect(x+5,y+3,22,18,[52,78,78]); rect(x+7,y+5,18,14,[196,219,190]); rect(x+9,y+7,14,4,[87,145,131]); rect(x+9,y+13,10,1,[68,130,128]); rect(x+9,y+16,13,1,[68,130,128]); rect(x+12,y+21,8,2,[52,78,78]); });
});

function person(base, hair, shirt, frame, style) {
  const { put, rect } = base;
  const legSwing = frame % 2;
  rect(4,28,16,2,[24,34,37,120]);
  // Hair silhouette and face: each teammate has a distinct cut and accessory.
  rect(7,3,10,3,hair); rect(6,5,2,7,hair); rect(16,5,2,6,hair);
  rect(8,6,8,9,C.skin); rect(6,9,2,3,C.skin); rect(16,9,2,3,C.skin);
  if (style === 'mina') { rect(5,5,3,13,hair); rect(16,5,3,13,hair); rect(7,2,10,3,[66,61,57]); rect(17,9,3,2,[225,179,80]); }
  else if (style === 'jules') { rect(8,2,8,3,hair); rect(16,4,4,3,hair); rect(19,5,3,6,[93,184,164]); rect(10,13,2,1,[225,179,80]); }
  else if (style === 'ash') { rect(6,3,12,4,[77,112,106]); rect(7,2,10,2,[93,184,164]); rect(6,6,2,4,hair); }
  else { rect(7,2,10,2,[69,75,70]); rect(8,11,1,1,C.ink); rect(15,11,1,1,C.ink); }
  rect(9,11,1,1,C.ink); rect(14,11,1,1,C.ink); rect(10,14,4,1,[151,86,74]);
  rect(9,15,6,2,[203,143,108]);
  rect(6,17,12,9,shirt); rect(4,18,3,7,shirt); rect(17,18,3,7,shirt);
  rect(7,18,2,2,C.light); rect(15,18,2,2,C.light); rect(11,18,2,7,[225,179,80]);
  rect(8,25,4,4,[42,54,59]); rect(13,25,4,4,[42,54,59]);
  if (legSwing) { rect(7,25,4,3,[42,54,59]); rect(14,26,4,3,[42,54,59]); }
  rect(7,29,5,2,[31,39,43]); rect(13,29,5,2,[31,39,43]);
  if (frame === 1 || frame === 3) { rect(3,20,3,3,shirt); rect(18,19,3,3,shirt); }
  else { rect(4,23,3,2,[212,163,126]); rect(17,23,3,2,[212,163,126]); }
}
for (const [file,hair,shirt] of [['player.png',[54,46,41],[49,124,122]],['mina.png',[42,40,37],[105,157,137]],['jules.png',[66,50,42],[89,139,145]],['ash.png',[85,76,60],[210,160,71]]]) {
  const style = file.replace('.png','');
  save(`sprites/${file}`,96,32,({rect,put})=>{ for(let f=0;f<4;f++){const dx=f*24; person({put:(x,y,c)=>put(dx+x,y,c),rect:(x,y,w,h,c)=>rect(dx+x,y,w,h,c)},hair,shirt,f,style); } });
}

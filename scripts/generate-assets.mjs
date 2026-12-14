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
const C = { ink:[23,58,50], shadow:[44,75,57], cream:[255,244,211], light:[255,250,230], teal:[22,130,118], teal2:[74,190,145], mustard:[245,189,67], burgundy:[230,108,78], skin:[224,166,123], hair:[54,43,34], olive:[190,202,143], metal:[97,127,94], screen:[45,177,163], paper:[255,235,184] };

// 16px tiles: carpet, worn carpet, wall, window, rug, meeting floor, warning floor, vent.
save('tilesets/office.png', 128, 16, ({rect}) => {
  for (let i=0;i<8;i++) {
    const x=i*16; const base=[C.olive,[207,213,159],[194,201,146],[92,170,151],[143,186,128],[226,205,147],[230,108,78],[123,157,126]][i];
    rect(x,0,16,16,base);
    if (i<2) { rect(x+2,3,1,1,[255,246,207]); rect(x+10,9,2,1,[133,151,94]); rect(x+6,13,1,1,[240,212,129]); }
    if (i===2) { rect(x,0,16,4,[120,89,61]); rect(x,13,16,3,[90,62,43]); rect(x+3,6,9,1,[222,157,89]); }
    if (i===3) { rect(x+2,2,12,10,[22,130,118]); rect(x+3,3,10,8,[228,238,193]); rect(x+7,3,1,8,[86,105,66]); rect(x+3,7,10,1,[86,105,66]); }
    if (i===4) { rect(x,0,16,2,[245,189,67]); rect(x,14,16,2,[245,189,67]); rect(x+2,2,12,12,[88,145,98]); }
    if (i===6) { rect(x+3,2,10,1,[188,71,55]); rect(x+2,6,12,1,[188,71,55]); rect(x+4,10,8,1,[188,71,55]); }
    if (i===7) { for(let k=2;k<15;k+=4) rect(x+k,4,1,8,[50,69,72]); }
  }
});

// 32x24 office props, arranged as 8 original sprite frames.
save('sprites/office_props.png', 256, 96, ({rect}) => {
  const frame=(index, draw)=>draw((index%8)*32,Math.floor(index/8)*24);
  frame(0,(x,y)=>{ rect(x+2,y+7,28,12,[151,91,47]); rect(x+3,y+6,26,3,[220,147,73]); rect(x+5,y+19,3,5,[79,54,37]); rect(x+24,y+19,3,5,[79,54,37]); rect(x+10,y+2,12,6,[37,58,51]); rect(x+11,y+3,10,4,C.screen); rect(x+13,y+8,6,2,[58,105,75]); rect(x+26,y+8,3,3,[245,189,67]); });
  frame(1,(x,y)=>{ rect(x+5,y+3,22,17,[55,83,68]); rect(x+7,y+5,18,11,[74,190,145]); rect(x+9,y+7,10,1,[255,244,211]); rect(x+9,y+10,13,1,[255,244,211]); rect(x+11,y+18,10,4,[23,58,50]); rect(x+14,y+21,4,3,[201,124,62]); });
  frame(2,(x,y)=>{ rect(x+8,y+5,16,8,[93,55,34]); rect(x+6,y+13,20,3,[220,147,73]); rect(x+8,y+16,3,7,[79,54,37]); rect(x+21,y+16,3,7,[79,54,37]); rect(x+11,y+7,10,1,[245,189,67]); });
  frame(3,(x,y)=>{ rect(x+6,y+5,20,13,[89,117,101]); rect(x+8,y+3,16,3,[238,211,149]); rect(x+9,y+7,14,7,[32,131,113]); rect(x+10,y+8,12,1,[255,244,211]); rect(x+9,y+18,14,5,[66,73,55]); rect(x+23,y+9,4,6,[230,108,78]); });
  frame(4,(x,y)=>{ rect(x+9,y+7,14,14,[128,75,39]); rect(x+7,y+5,18,3,[220,147,73]); rect(x+11,y+9,10,1,[245,189,67]); rect(x+12,y+21,8,2,[79,54,37]); rect(x+14,y+12,4,1,[79,54,37]); });
  frame(5,(x,y)=>{ rect(x+7,y+16,18,3,[120,75,45]); rect(x+9,y+8,4,8,[73,166,91]); rect(x+14,y+4,5,12,[62,187,94]); rect(x+20,y+10,4,6,[123,203,75]); rect(x+13,y+7,1,3,[255,210,87]); rect(x+9,y+19,2,3,[74,61,49]); rect(x+22,y+19,2,3,[74,61,49]); rect(x+12,y+5,2,2,[235,235,101]); rect(x+21,y+8,2,2,[255,210,87]); });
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

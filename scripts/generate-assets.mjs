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

// Small, original pixel UI glyphs: board, document, person, automation, and objective.
save('sprites/ui_icons.png', 40, 8, ({ rect }) => {
  const dark = [37, 61, 51], light = [255, 247, 221], gold = [242, 190, 86];
  for (let i=0;i<5;i++) rect(i*8,0,8,8, i === 4 ? gold : dark);
  rect(1,1,6,6,light); rect(2,2,1,4,dark); rect(4,2,2,1,dark); rect(4,4,2,1,dark);
  rect(10,1,4,6,light); rect(11,3,2,1,dark); rect(11,5,2,1,dark);
  rect(19,1,2,2,light); rect(18,3,4,3,light); rect(17,6,6,1,light);
  rect(27,1,2,6,light); rect(25,3,6,2,light); rect(27,3,2,2,dark);
  rect(35,1,2,4,dark); rect(34,5,4,1,dark); rect(35,6,2,1,dark);
});

// 16px tiles: carpet, worn carpet, wall, window, rug, meeting floor, warning floor, vent.
save('tilesets/office.png', 128, 16, ({rect}) => {
  for (let i=0;i<8;i++) {
    const x=i*16; const base=[[137,151,119],[143,157,125],[174,167,139],[120,150,136],[95,128,112],[205,191,156],[166,112,91],[105,123,111]][i];
    rect(x,0,16,16,base);
    if (i<2) {
      // Woven carpet tiles: fine diagonal fibres with a quiet seam, not scattered pixels.
      rect(x,0,16,1,[127,145,113]); rect(x,0,1,16,[127,145,113]);
      for (let y=3;y<16;y+=6) for(let px=3;px<16;px+=8) { rect(x+px,y,3,1,[151,165,132]); rect(x+px+2,y+1,1,1,[132,149,118]); }
    }
    if (i===2) { rect(x,0,16,3,[83,91,74]); rect(x,3,16,9,[181,175,149]); rect(x,12,16,2,[113,114,92]); rect(x,14,16,2,[70,80,66]); rect(x+2,6,12,1,[202,195,166]); }
    if (i===3) { rect(x+1,1,14,13,[61,86,79]); rect(x+2,2,12,10,[168,194,175]); rect(x+7,2,2,10,[72,91,80]); rect(x+2,7,12,1,[72,91,80]); rect(x+3,3,3,1,[224,229,199]); rect(x,14,16,2,[83,91,74]); }
    if (i===4) { rect(x,0,16,2,[191,178,129]); rect(x,14,16,2,[191,178,129]); rect(x+2,2,12,12,[77,113,99]); rect(x+4,4,8,1,[127,154,124]); rect(x+4,11,8,1,[127,154,124]); }
    if (i===5) { rect(x,0,16,1,[169,157,127]); rect(x,8,16,1,[169,157,127]); rect(x+7,0,1,8,[177,164,132]); rect(x+2,8,1,8,[177,164,132]); rect(x+2,3,4,1,[224,210,177]); rect(x+10,12,4,1,[224,210,177]); }
    if (i===6) { rect(x+3,2,10,1,[188,71,55]); rect(x+2,6,12,1,[188,71,55]); rect(x+4,10,8,1,[188,71,55]); }
    if (i===7) { for(let k=2;k<15;k+=4) rect(x+k,4,1,8,[50,69,72]); }
  }
});

// 32x24 office props, arranged as 8 original sprite frames.
save('sprites/office_props.png', 256, 96, ({rect}) => {
  const frame=(index, draw)=>draw((index%8)*32,Math.floor(index/8)*24);
  frame(0,(x,y)=>{ rect(x+1,y+8,30,13,[67,62,49]); rect(x+2,y+7,28,10,[156,111,72]); rect(x+3,y+6,26,3,[209,166,112]); rect(x+3,y+16,26,2,[107,76,51]); rect(x+4,y+19,3,5,[58,56,46]); rect(x+25,y+19,3,5,[58,56,46]); rect(x+9,y+1,14,8,[43,57,51]); rect(x+10,y+2,12,6,[85,160,143]); rect(x+11,y+3,5,1,[197,219,190]); rect(x+11,y+5,9,1,[143,200,170]); rect(x+14,y+8,4,2,[52,69,57]); rect(x+12,y+11,8,2,[219,207,172]); rect(x+22,y+10,4,5,[233,222,193]); rect(x+23,y+11,2,1,[164,151,122]); rect(x+5,y+10,3,3,[220,167,80]); });
  frame(1,(x,y)=>{ rect(x+4,y+2,24,17,[42,59,54]); rect(x+5,y+3,22,15,[82,104,89]); rect(x+7,y+4,18,11,[68,143,130]); rect(x+8,y+5,16,1,[136,198,168]); rect(x+9,y+7,10,1,[233,231,196]); rect(x+9,y+10,13,1,[205,222,192]); rect(x+21,y+12,3,2,[218,169,96]); rect(x+11,y+18,10,3,[52,62,50]); rect(x+13,y+21,6,2,[133,108,78]); });
  frame(2,(x,y)=>{ rect(x+8,y+5,16,8,[93,55,34]); rect(x+6,y+13,20,3,[220,147,73]); rect(x+8,y+16,3,7,[79,54,37]); rect(x+21,y+16,3,7,[79,54,37]); rect(x+11,y+7,10,1,[245,189,67]); });
  frame(3,(x,y)=>{ rect(x+6,y+5,20,13,[89,117,101]); rect(x+8,y+3,16,3,[238,211,149]); rect(x+9,y+7,14,7,[32,131,113]); rect(x+10,y+8,12,1,[255,244,211]); rect(x+9,y+18,14,5,[66,73,55]); rect(x+23,y+9,4,6,[230,108,78]); });
  frame(4,(x,y)=>{ rect(x+9,y+7,14,14,[128,75,39]); rect(x+7,y+5,18,3,[220,147,73]); rect(x+11,y+9,10,1,[245,189,67]); rect(x+12,y+21,8,2,[79,54,37]); rect(x+14,y+12,4,1,[79,54,37]); });
  frame(5,(x,y)=>{ rect(x+7,y+16,18,3,[120,75,45]); rect(x+9,y+8,4,8,[73,166,91]); rect(x+14,y+4,5,12,[62,187,94]); rect(x+20,y+10,4,6,[123,203,75]); rect(x+13,y+7,1,3,[255,210,87]); rect(x+9,y+19,2,3,[74,61,49]); rect(x+22,y+19,2,3,[74,61,49]); rect(x+12,y+5,2,2,[235,235,101]); rect(x+21,y+8,2,2,[255,210,87]); });
  frame(6,(x,y)=>{ rect(x+5,y+4,22,17,[68,70,62]); rect(x+7,y+6,18,4,[124,126,108]); rect(x+7,y+12,18,7,[51,58,53]); rect(x+9,y+13,14,1,[191,79,59]); rect(x+9,y+16,7,1,[159,147,113]); rect(x+18,y+16,4,1,[159,147,113]); rect(x+10,y+21,3,2,[45,47,41]); rect(x+20,y+21,3,2,[45,47,41]); });
  frame(7,(x,y)=>{ rect(x+2,y+7,28,10,[67,91,84]); rect(x+4,y+5,24,3,[111,151,121]); rect(x+6,y+17,3,6,[40,50,48]); rect(x+23,y+17,3,6,[40,50,48]); rect(x+9,y+8,4,3,[217,228,210]); rect(x+18,y+8,7,2,[76,150,165]); });
  frame(8,(x,y)=>{ rect(x+3,y+3,26,18,[47,72,76]); rect(x+5,y+5,22,14,[220,211,167]); rect(x+7,y+7,18,10,[133,174,151]); rect(x+8,y+8,16,1,[225,179,80]); rect(x+8,y+11,12,1,[230,236,205]); rect(x+8,y+14,14,1,[230,236,205]); rect(x+13,y+20,6,2,[47,72,76]); });
  frame(9,(x,y)=>{ rect(x+5,y+3,22,18,[52,78,78]); rect(x+7,y+5,18,14,[196,219,190]); rect(x+9,y+7,14,4,[87,145,131]); rect(x+9,y+13,10,1,[68,130,128]); rect(x+9,y+16,13,1,[68,130,128]); rect(x+12,y+21,8,2,[52,78,78]); });
  frame(10,(x,y)=>{ rect(x+3,y+4,26,17,[61,72,61]); rect(x+5,y+5,22,13,[196,183,148]); rect(x+7,y+7,18,9,[239,225,184]); rect(x+9,y+8,5,4,[217,153,113]); rect(x+16,y+8,6,3,[175,193,142]); rect(x+12,y+13,7,2,[115,154,135]); rect(x+20,y+13,4,2,[201,168,104]); rect(x+5,y+19,22,2,[84,86,67]); });
  frame(11,(x,y)=>{ rect(x+5,y+4,22,18,[60,69,55]); rect(x+7,y+5,18,15,[150,120,86]); rect(x+8,y+7,16,2,[211,185,139]); rect(x+8,y+12,16,2,[211,185,139]); rect(x+9,y+8,4,4,[178,93,76]); rect(x+14,y+8,3,4,[119,162,136]); rect(x+18,y+8,4,4,[221,194,136]); rect(x+10,y+14,5,4,[226,204,165]); rect(x+16,y+14,6,4,[113,140,110]); });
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

// Original transparent portrait for Brovo, the office coordinator and tutorial guide.
// Four frames provide closed/open/wide mouth and a blink; each frame is 64 × 72 pixels.
save('sprites/tutorial_guide.png', 256, 72, ({ rect }) => {
  for (let frame = 0; frame < 4; frame++) {
    const x = frame * 64;
    const ink = [39, 38, 42], hair = [69, 51, 42], hairLight = [105, 72, 49];
    const skin = [219, 158, 118], skinLight = [239, 185, 140], shirt = [218, 204, 174];
    const jacket = [74, 91, 77], jacketLight = [104, 120, 92], tie = [170, 87, 67];
    // Broad shoulder silhouette disappears below the lower edge of the screen.
    rect(x+10,52,48,20,ink); rect(x+6,59,56,13,ink);
    rect(x+13,52,42,20,jacket); rect(x+8,60,54,12,jacket);
    rect(x+12,57,9,15,jacketLight); rect(x+48,57,7,15,[54,72,61]);
    rect(x+23,48,18,14,ink); rect(x+25,47,14,11,skin);
    rect(x+20,54,24,18,shirt); rect(x+25,57,4,5,[255,246,218]); rect(x+35,57,4,5,[255,246,218]);
    rect(x+29,59,5,4,tie); rect(x+30,63,4,9,tie);
    // Hair, ears and face; strong outline remains legible at any scale.
    rect(x+15,14,34,32,ink); rect(x+12,20,40,22,ink);
    rect(x+16,12,31,9,hair); rect(x+12,18,38,10,hair);
    rect(x+14,16,34,4,hairLight); rect(x+17,12,25,3,hairLight);
    rect(x+17,23,30,22,skin); rect(x+20,21,24,26,skinLight);
    rect(x+13,28,5,9,skin); rect(x+46,28,5,9,skin);
    rect(x+16,18,31,7,hair); rect(x+17,21,9,5,hair); rect(x+39,21,8,5,hair);
    rect(x+20,26,8,2,hair); rect(x+36,26,8,2,hair);
    rect(x+21,30,5,4,ink); rect(x+38,30,5,4,ink);
    rect(x+22,30,2,2,[255,250,230]); rect(x+39,30,2,2,[255,250,230]);
    rect(x+29,35,5,2,skin); rect(x+28,40,9,2,ink);
    if (frame === 1 || frame === 2) { rect(x+28,40,frame === 2 ? 10 : 7,frame === 2 ? 5 : 3,ink); rect(x+30,42,5,1,[204,112,96]); }
    else rect(x+30,42,5,1,[169,102,80]);
    if (frame === 3) { rect(x+21,30,5,4,skinLight); rect(x+38,30,5,4,skinLight); rect(x+21,32,5,1,ink); rect(x+38,32,5,1,ink); }
    // Badge and raised hand: a recognizable office coordinator, not a floating icon.
    rect(x+42,57,7,8,ink); rect(x+43,58,5,6,[235,223,187]); rect(x+44,59,3,1,[170,87,67]);
    rect(x+2,46,9,15,ink); rect(x+4,44,5,14,skin); rect(x+3,45,2,4,skinLight);
    rect(x+6,40,3,9,skinLight); rect(x+9,43,3,10,skin);
  }
});

// Original conversational portraits, matched to each developer's office sprite.
for (const person of [
  { id: 'mina', hair: [42, 40, 37], shine: [75, 66, 59], shirt: [105, 157, 137], skin: [207, 151, 110] },
  { id: 'jules', hair: [66, 50, 42], shine: [111, 76, 51], shirt: [89, 139, 145], skin: [230, 178, 137] },
  { id: 'ash', hair: [85, 76, 60], shine: [136, 122, 91], shirt: [210, 160, 71], skin: [211, 159, 119] },
]) {
  save(`sprites/${person.id}_portrait.png`, 256, 72, ({ rect }) => {
    for (let frame = 0; frame < 4; frame++) {
      const x = frame * 64;
      const outline = [38, 42, 39], faceLight = person.skin.map((channel) => Math.min(255, channel + 17));
      rect(x+7, 54, 54, 18, outline); rect(x+11, 55, 48, 17, person.shirt);
      rect(x+8, 63, 54, 9, person.shirt); rect(x+23, 49, 18, 10, outline);
      rect(x+26, 48, 12, 12, person.skin); rect(x+22, 56, 20, 16, [233, 223, 195]);
      rect(x+29, 59, 5, 13, person.id === 'ash' ? [63, 106, 95] : [164, 92, 75]);
      if (person.id === 'mina') { rect(x+10, 20, 44, 37, outline); rect(x+13, 17, 38, 38, person.hair); }
      else { rect(x+14, 14, 38, 35, outline); rect(x+13, 18, 38, 12, person.hair); }
      rect(x+17, 13, 31, 12, person.hair); rect(x+18, 13, 24, 3, person.shine);
      rect(x+18, 24, 29, 22, person.skin); rect(x+21, 22, 23, 26, faceLight);
      rect(x+15, 29, 4, 8, person.skin); rect(x+46, 29, 4, 8, person.skin);
      rect(x+17, 19, 30, 7, person.hair); rect(x+20, 27, 7, 2, person.hair); rect(x+37, 27, 7, 2, person.hair);
      rect(x+21, 31, 5, 4, outline); rect(x+38, 31, 5, 4, outline);
      rect(x+22, 31, 2, 2, [255, 250, 230]); rect(x+39, 31, 2, 2, [255, 250, 230]);
      rect(x+28, 40, 9, frame === 2 ? 4 : 2, outline);
      if (frame === 1 || frame === 2) rect(x+30, 42, 5, 2, [164, 92, 75]);
      if (frame === 3) { rect(x+21,31,5,4,faceLight); rect(x+38,31,5,4,faceLight); rect(x+21,33,5,1,outline); rect(x+38,33,5,1,outline); }
      if (person.id === 'mina') { rect(x+47, 28, 4, 3, [225, 179, 80]); rect(x+14, 34, 3, 15, person.hair); }
      if (person.id === 'jules') { rect(x+46, 16, 8, 12, [93, 184, 164]); rect(x+49, 21, 5, 10, [63, 142, 135]); }
      if (person.id === 'ash') { rect(x+15, 14, 35, 7, [77, 112, 106]); rect(x+18, 12, 28, 3, [108, 157, 140]); }
      rect(x+44, 59, 7, 8, outline); rect(x+45, 60, 5, 6, [240, 230, 201]);
    }
  });
}

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core.js');
const baseline = { width: 609.6, height: 457.2, margin: 6.35, overlap: 12.7, guides: true, paper: 'letter', orientation: 'auto' };
const plan = overrides => core.buildPlan({ ...baseline, ...overrides });
const close = (a,b,eps = 1e-7) => assert.ok(Math.abs(a-b) < eps, `${a} vs ${b}`);

test('default compares actual paper against printable geometry and chooses the smaller run', () => {
  const p = plan();
  assert.deepEqual([p.mode,p.count,p.x.count,p.y.count,p.portrait.count,p.landscape.count], ['portrait',8,4,2,8,9]);
  assert.deepEqual(p.tiles.map(t => t.id), ['A1','A2','A3','A4','B1','B2','B3','B4']);
  close(p.tiles.at(-1).width,74.7);
  close(p.tiles.at(-1).height,215.4);
});

test('portrait, landscape, and stable portrait tie handling', () => {
  const land = plan({orientation:'landscape'});
  assert.equal(land.count,9);
  close(land.paperWidth,279.4);
  close(land.paperHeight,215.9);
  assert.equal(plan({width:100,height:100}).mode,'portrait');
  assert.equal(plan({width:210,height:45}).mode,'landscape');
});

test('edge sheet only prints the art that exists, without stretching it or adding a ghost row', () => {
  const p = plan({orientation:'portrait',guides:false});
  close(p.tiles.at(-1).x+p.tiles.at(-1).width,p.width);
  close(p.tiles.at(-1).y+p.tiles.at(-1).height,p.height);
  assert.equal(core.spans(206+2*193.3,206,12.7).count,3);
  assert.equal(core.spans(206+2*193.3+.0001,206,12.7).count,4);
  assert.equal(core.spans(206,206,12.7).count,1);
});

test('zero overlap, guides-only width difference, and exact ISO paper units', () => {
  const p=plan({paper:'a4',orientation:'portrait',guides:false,overlap:0});
  close(p.paperWidth,210); close(p.paperHeight,297);
  close(p.tiles[1].x,p.tiles[0].width);
  close(plan({guides:false}).usableWidth-plan().usableWidth,2*core.GUIDE_LANE);
  close(core.MM_PER_INCH * core.POINTS_PER_MM,72);
});

test('rejects invalid inputs and never allocates a too-large layout', () => {
  for (const invalid of [{width:NaN},{height:Infinity},{height:9},{width:5001},{paper:'constructor'},{orientation:'x'},{margin:-1},{margin:41},{overlap:51}]) {
    assert.throws(() => plan(invalid), RangeError);
  }
  const max=plan({width:5000,height:5000,margin:40,overlap:50});
  assert.ok(max.count>core.MAX_PAGES);
  assert.equal(max.tiles.length,0);
  assert.throws(()=>core.spans(5,2,2),RangeError);
});

test('all supported papers and 6,000 realistic cases have exact coverage and overlap', () => {
  let state=0x119d26b5;
  const rand = () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
  const papers = Object.keys(core.PAPERS);
  for(let i=0;i<6000;i++){
    const p=plan({width:10+rand()*1900,height:10+rand()*1900,margin:rand()*40,overlap:rand()*50,
      guides:i%2===0,paper:papers[i%papers.length],orientation:['auto','portrait','landscape'][i%3]});
    if(i%3===0) assert.equal(p.count,Math.min(p.portrait.count,p.landscape.count));
    if(p.count>core.MAX_PAGES){ assert.equal(p.tiles.length,0); continue; }
    const unique=new Set();
    for(const t of p.tiles){
      assert.ok(t.width>0&&t.height>0);
      assert.ok(t.width<=p.usableWidth+1e-7&&t.height<=p.usableHeight+1e-7);
      assert.ok(t.x+t.width<=p.width+1e-7&&t.y+t.height<=p.height+1e-7);
      assert.equal(t.number,t.row*p.x.count+t.column+1);
      unique.add(t.id);
      if(t.column===p.x.count-1) close(t.x+t.width,p.width);
      if(t.row===p.y.count-1) close(t.y+t.height,p.height);
      if(t.column>0) { const prev=p.tiles[t.number-2]; close(prev.x+prev.width-t.x,p.overlap); }
      if(t.row>0) { const prev=p.tiles[t.number-1-p.x.count]; close(prev.y+prev.height-t.y,p.overlap); }
    }
    assert.equal(unique.size,p.count);
  }
});

test('unique sheet IDs continue as AA1 rather than resetting at Z1', () => {
  const p=plan({width:100,height:5000,orientation:'landscape',margin:35,overlap:45});
  assert.equal(p.x.count,1);
  assert.ok(p.y.count>26);
  assert.deepEqual(p.tiles.slice(24,28).map(t=>t.id),['Y1','Z1','AA1','AB1']);
});

test('raster memory limit and effective resolution reflect PDF pixels', () => {
  assert.deepEqual(core.scaledRaster(2400,1800),{width:2400,height:1800});
  assert.deepEqual(core.scaledRaster(24000,1),{width:7200,height:1});
  const reduced=core.scaledRaster(9200,9200);
  assert.ok(reduced.width*reduced.height<=18000000);
  assert.ok(reduced.width>=4200);
  assert.throws(()=>core.scaledRaster(0,900),RangeError);
  close(core.printPpi({width:2400,height:1800},plan()),100);
});

test('download names cannot become query strings or paths', () => {
  assert.equal(core.mediaName('Library seed swap.png'),'library-seed-swap-tileweld.pdf');
  assert.equal(core.mediaName('../some\nposter.jpeg'),'some-poster-tileweld.pdf');
  assert.equal(core.mediaName('🌱.gif'),'poster-tileweld.pdf');
  assert.equal(core.mediaName('Library seed swap.png','B4'),'library-seed-swap-tileweld-sheet-b4.pdf');
  assert.equal(core.mediaName('poster.jpg','../A1'),'poster-tileweld.pdf');
});

test('real physical transform and content clipping for the first and last PDF sheets', () => {
  const p=plan();
  const f=core.drawTile(p,p.tiles[0],false);
  const l=core.drawTile(p,p.tiles.at(-1),true);
  assert.match(f,/35\.291 35\.291 541\.417 721\.417 re W n/);
  assert.match(f,/1728 0 0 1296 35\.291 -539\.291 cm/);
  assert.match(l,/1728 0 0 1296 -1480\.961 146\.126 cm/);
  assert.match(f,/1 in check/);
  assert.match(l,/25 mm check/);
  const no=plan({guides:false});
  assert.doesNotMatch(core.drawTile(no,no.tiles[0],false),/Print at|TILEWELD|check/);
});

test('PDF xref points to all exact objects and embeds raster once', async () => {
  const p=plan();
  const fakeJpg=new Uint8Array([255,216,255,217]);
  const blob=core.makePdf(p,fakeJpg,{width:2400,height:1800});
  assert.equal(blob.type,'application/pdf');
  const data=Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.match(data,/\/MediaBox \[0 0 612 792\]/);
  assert.match(data,/\/Count 8/);
  assert.equal((data.match(/\/Subtype \/Image/g)||[]).length,1);
  assert.equal((data.match(/W n\n/g)||[]).length,8);
  const start=Number(data.match(/startxref\n(\d+)/)[1]);
  const xref=data.slice(start).split('\n');
  assert.equal(xref[0],'xref');
  assert.equal(xref[1],'0 21');
  for(let i=1;i<=20;i++){
    const offset=Number(xref[i+2].slice(0,10));
    assert.equal(data.slice(offset,offset+`${i} 0 obj`.length),`${i} 0 obj`);
  }
  assert.throws(()=>core.makePdf(p,new Uint8Array(7),{width:1,height:1}),TypeError);
});

test('replacement PDF contains exactly the requested original tile and rejects bad indices', async () => {
  const p = plan();
  const jpg = new Uint8Array([255,216,255,217]);
  const art = {width:2400,height:1800};
  for (const index of [0,2,7]) {
    const bytes = await core.makePdf(p,jpg,art,true,index).arrayBuffer();
    const data = Buffer.from(bytes).toString('latin1');
    assert.match(data,/\/Count 1 \/Kids \[5 0 R\] \/MediaBox \[0 0 612 792\]/);
    assert.ok(data.includes(core.drawTile(p,p.tiles[index],true)));
    assert.equal((data.match(/W n\n/g)||[]).length,1);
    assert.equal((data.match(/\/Subtype \/Image/g)||[]).length,1);
  }
  for (const index of [-1,8,1.5,'1',NaN]) {
    assert.throws(()=>core.makePdf(p,jpg,art,false,index), RangeError);
  }
  assert.equal(p.count,8);
  assert.equal(p.tiles.at(-1).id,'B4');
});

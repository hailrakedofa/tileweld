(() => {
  'use strict';

  const core = globalThis.Tileweld;
  const $ = id => document.getElementById(id);
  const MAX_FILE = 40 * 1024 * 1024;
  const supportedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  const sizes = ['poster-size', 'margin', 'overlap'];
  const app = {
    art: null, factor: core.MM_PER_INCH, view: 'map', side: 'width',
    measures: { 'poster-size': 609.6, margin: 6.35, overlap: 12.7 },
    tile: 0, plan: null, loading: false, exporting: false, request: 0, revision: 0, exportMessage: ''
  };

  const decimals = (n, digits = 2) => Number(n.toFixed(digits)).toString();
  const units = () => app.factor === 1 ? 'mm' : 'in';
  const measurement = n => decimals(n / app.factor, app.factor === 1 ? 2 : 3);
  const dims = (x, y) => measurement(x) + ' × ' + measurement(y) + ' ' + units();
  const sheets = n => n === 1 ? 'sheet' : 'sheets';
  const orientationName = word => word[0].toUpperCase() + word.slice(1);
  const visualScale = (w, h, target = 1080) => Math.min(target / w, target / h);
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

  function setStatus(message) {
    $('load-status').textContent = message;
    $('load-status').hidden = !message;
  }

  function makeCanvas(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function setCanvasSize(canvas, w, h) {
    // Resizing clears the drawing and state; avoid doing it if geometry has not changed.
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }

  function ink(context, fill, ...points) {
    context.fillStyle = fill;
    context.beginPath();
    context.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
    context.closePath();
    context.fill();
  }

  function demoArt() {
    const c = makeCanvas(2400, 1800);
    const g = c.getContext('2d', { alpha: false });
    g.scale(2, 2);
    const moss = '#3b4d36', base = '#f2dfb4', carbon = '#292f23', amber = '#ffc95e', tomato = '#eb7854';
    g.fillStyle = base; g.fillRect(0,0,1200,900);
    g.fillStyle = moss; g.fillRect(717,0,483,900);
    g.lineWidth = 2;
    g.strokeStyle = carbon; g.strokeRect(30,31,1140,838);
    g.strokeStyle = '#a18d64'; g.strokeRect(40,41,660,818);
    g.strokeStyle = '#e2d8af'; g.strokeRect(731,41,429,818);

    g.fillStyle = carbon;
    g.font = '700 23px monospace';
    g.fillText('SPRING FIELD NOTES  /  VOL. 01',70,99);
    g.fillRect(68,123,597,2);
    g.fillStyle = tomato;
    g.fillRect(70,168,191,40);
    g.fillStyle = carbon;
    g.font = '700 20px monospace';
    g.fillText('NEIGHBOR DAY',84,195);
    g.font = 'bold 174px Georgia, serif';
    g.fillText('Seed',70,380);
    g.fillText('Swap',70,535);
    g.font = 'italic 38px Georgia, serif';
    g.fillText('Grow something together.',77,606);
    g.fillRect(70,655,595,2);
    g.font = 'bold 28px monospace';
    g.fillText('SAT / APR 24',75,711);
    g.fillText('10 AM — 2 PM',75,758);
    g.font = '19px monospace';
    g.fillText('MAPLE STREET LIBRARY',75,816);
    g.fillStyle = moss;
    g.fillRect(500,688,160,123);
    g.fillStyle = '#fff1cb';
    g.font = 'bold 24px monospace';
    g.fillText('FREE',546,740);
    g.font = '17px monospace';
    g.fillText('ALL AGES',537,773);

    g.fillStyle = amber;
    g.beginPath(); g.arc(948,367,148,0,Math.PI*2); g.fill();
    g.fillStyle = '#c3ce90';
    for (const [x, y, size] of [[820,210,4],[1100,280,6],[1127,171,4],[829,653,5],[1086,691,5],[800,572,2],[1110,560,3],[972,136,5]]) {
      g.beginPath(); g.arc(x,y,size,0,Math.PI*2); g.fill();
    }
    const stem = (x,y,cx,cy,dx,dy,color,width) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(cx,cy,dx,dy); g.stroke();
    };
    stem(955,736,971,564,949,290,carbon,15);
    stem(953,549,923,481,847,458,carbon,8);
    stem(961,508,1009,437,1083,415,carbon,8);
    stem(961,435,913,367,864,346,carbon,7);
    const leaf = (a,b,x,y,cp1,cp2,color) => {
      g.fillStyle = color; g.beginPath(); g.moveTo(a,b);
      g.quadraticCurveTo(cp1[0],cp1[1],x,y); g.quadraticCurveTo(cp2[0],cp2[1],a,b); g.fill();
    };
    leaf(948,410,822,302,[844,397],[921,277], '#9da95e');
    leaf(960,495,1112,386,[980,390],[1103,479], '#c0cc79');
    leaf(945,556,787,427,[845,551],[900,408], '#cfda8e');
    leaf(952,360,999,246,[942,277],[1040,269], '#899854');
    g.fillStyle = tomato;
    g.beginPath(); g.ellipse(949,651,106,87,-0.16,0,Math.PI*2); g.fill();
    ink(g, '#ad533e',831,681,1071,672,1027,797,872,797);
    g.fillStyle = '#f39a70'; g.fillRect(830,661,244,28);
    g.fillStyle = '#fbdfad';
    for (const [x,y] of [[897,715],[946,726],[997,714],[921,764],[972,767]]) {
      g.beginPath(); g.ellipse(x,y,5,10,.36,0,Math.PI*2); g.fill();
    }
    g.fillStyle = '#eed8ad'; g.font = '700 17px monospace'; g.fillText('FIG. 01 / START SMALL',784,102);
    let seed = 98241;
    function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    g.fillStyle = '#2e33232e';
    for(let i = 0; i < 12000; i++) g.fillRect(rand()*1200,rand()*900,rand()*1.5+.2,rand()*1.3+.2);
    g.fillStyle = '#fff5cb58';
    for(let i = 0; i < 11000; i++) g.fillRect(rand()*1200,rand()*900,rand()*1.15+.25,rand()*1.2+.25);
    return { canvas: c, original: { width: c.width, height: c.height }, name: 'Library seed swap.png', demo: true };
  }

  function setDemo() {
    app.request++;
    app.revision++;
    app.loading = false;
    app.art = demoArt();
    app.factor = core.MM_PER_INCH;
    app.measures = { 'poster-size': 609.6, margin: 6.35, overlap: 12.7 };
    app.side = 'width';
    $('paper').value = 'letter';
    $('orientation').value = 'auto';
    $('sized-side').value = 'width';
    $('guides').checked = true;
    app.tile = 0;
    app.view = 'map';
    app.exportMessage = '';
    setStatus('');
    writeInputs();
    refresh();
  }

  function writeInputs() {
    sizes.forEach(id => {
      $(id).value = Number.isFinite(app.measures[id]) ? measurement(app.measures[id]) : '';
    });
    document.querySelectorAll('[data-unit]').forEach(node => { node.textContent = units(); });
    $('inches').setAttribute('aria-pressed', String(app.factor !== 1));
    $('millimeters').setAttribute('aria-pressed', String(app.factor === 1));
  }

  function update() {
    app.revision++;
    app.exportMessage = '';
    app.tile = 0;
    refresh();
  }

  function selectTile(index) {
    if (!app.plan?.tiles[index] || app.tile === index) return;
    app.tile = index;
    app.revision++;
    app.exportMessage = '';
    refresh();
  }

  function measureForArt() {
    const aspect = app.art.original.width / app.art.original.height;
    const known = app.measures['poster-size'];
    return app.side === 'width' ? { width: known, height: known / aspect } : { width: known * aspect, height: known };
  }

  function refresh() {
    let error = '';
    const marker = $('guides').checked;
    const { width, height } = measureForArt();
    try {
      app.plan = core.buildPlan({
        width, height, margin: app.measures.margin, overlap: app.measures.overlap,
        guides: marker, paper: $('paper').value, orientation: $('orientation').value
      });
      if (!app.plan.tiles.length) error = `This layout needs ${app.plan.count} sheets. Use larger paper or a smaller poster (maximum ${core.MAX_PAGES} sheets).`;
    } catch (exception) {
      app.plan = null;
      error = exception.message;
    }
    const p = app.plan;
    const name = app.art.name;
    const o = app.art.original;
    const raster = app.art.canvas;
    const reduced = raster.width !== o.width || raster.height !== o.height;
    const ppi = p ? Math.floor(core.printPpi(raster, p) + 1e-8) : 0;
    $('image-meta').textContent = `${name} · ${o.width} × ${o.height} px`;
    $('image-meta').title = name;
    $('poster-actual').textContent = p ? `${dims(p.width, p.height)} overall · ${ppi} effective ppi` : 'The other side keeps the image’s original proportions.';
    $('comparison').textContent = p
      ? `Portrait: ${p.portrait.count} · Landscape: ${p.landscape.count}. ${orientationName(p.mode)} selected.`
      : 'Compare portrait and landscape sheet counts.';
    $('resolution-warning').hidden = !p || (ppi >= 100 && !reduced);
    $('resolution-warning').textContent = [
      ppi < 100 ? 'Below 100 ppi at this size. Use a higher-resolution image for sharper close-up prints.' : '',
      reduced ? `Large input resized to ${raster.width} × ${raster.height} px for export.` : ''
    ].filter(Boolean).join(' ');
    $('total-sheets').textContent = p ? p.count : '–';
    document.querySelector('.export-unit').textContent = ' ' + sheets(p ? p.count : 0);
    $('export-meta').textContent = p ? `${p.size.name} · ${p.mode}` : 'No printable layout';
    $('export').disabled = app.loading || app.exporting || !!error;
    $('export-single').hidden = !!error || !p || p.count < 2;
    $('export-single').disabled = $('export').disabled;
    $('export-status').textContent = app.exportMessage || (app.exporting
      ? 'Preparing the print PDF…' : (app.loading ? 'Reading image…' : (error ? 'Resolve the layout warning to export.' : 'Print at Actual Size / 100%, not Fit.')));
    $('stage-error').hidden = !error;
    $('stage-error-text').textContent = error;
    $('map-view').disabled = !!error;
    $('sheet-view').disabled = !!error;
    $('map-view').setAttribute('aria-pressed', String(app.view === 'map'));
    $('sheet-view').setAttribute('aria-pressed', String(app.view === 'sheet'));
    $('poster-panel').hidden = !!error || app.view !== 'map';
    $('sheet-panel').hidden = !!error || app.view !== 'sheet';
    $('sheet-selector').hidden = !!error;
    if (error) return;

    app.tile = clamp(app.tile, 0, p.tiles.length - 1);
    const tile = p.tiles[app.tile];
    const reprintLabel = `Download sheet ${tile.id} only`;
    if ($('export-single').textContent !== reprintLabel) $('export-single').textContent = reprintLabel;
    const jump = $('jump-sheet');
    const existingIds = [...jump.options].map(option => option.text);
    if (existingIds.length !== p.count || p.tiles.some((t,i) => t.id !== existingIds[i])) {
      jump.replaceChildren(...p.tiles.map((t, i) => new Option(t.id, i)));
    }
    jump.value = app.tile;
    $('prev-sheet').disabled = app.tile === 0;
    $('next-sheet').disabled = app.tile === p.count - 1;
    $('sheet-detail').textContent = `Sheet ${tile.id} · ${tile.number} of ${p.count} · ${dims(tile.width, tile.height)} art`;
    if (app.view === 'map') drawMap(p, tile);
    else drawSheet(p, tile);
  }

  function hatch(g, x, y, w, h, pixels) {
    if (w < 1 || h < 1) return;
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#1b382779';
    g.fillRect(x,y,w,h);
    g.strokeStyle = '#ecf2bfc9';
    g.lineWidth = 1.05 * pixels;
    const spacing = 5.2 * pixels;
    for (let d = -h; d <= w; d += spacing) {
      g.beginPath(); g.moveTo(x + d, y); g.lineTo(x + d + h, y + h); g.stroke();
    }
    g.restore();
  }

  function drawMap(plan, selected) {
    const map = $('map');
    const { width, height, x: horizontal, y: vertical } = plan;
    const stageWidth = Math.max(70, $('stage').clientWidth - 36);
    const viewMax = matchMedia('(max-width:755px)').matches ? 330 : 375;
    const scaleCss = Math.min(stageWidth/width, viewMax/height, 650/width);
    const displayW = Math.max(1, width*scaleCss);
    const displayH = Math.max(1, height*scaleCss);
    const density = Math.max(1, Math.min(2, globalThis.devicePixelRatio || 1));
    setCanvasSize(map, displayW*density, displayH*density);
    map.style.width = displayW + 'px';
    map.style.height = displayH + 'px';
    const ruler = $('poster-panel').querySelector('.ruler');
    ruler.style.width = displayW + 'px';
    $('map-width').textContent = measurement(width) + ' ' + units() + ' W';
    map.classList.toggle('has-hit', plan.count > 1);
    map.setAttribute('aria-label', `Poster map, ${dims(width,height)}, ${horizontal.count} columns by ${vertical.count} rows. Sheet ${selected.id} selected. Use the sheet selector below to choose another.`);

    const g = map.getContext('2d', {alpha:false});
    const W = map.width, H = map.height, sx = W / width, sy = H / height;
    g.drawImage(app.art.canvas, 0, 0, W, H);
    if (plan.overlap > 0) {
      for (let i=1; i<horizontal.count; i++) hatch(g,i*horizontal.stride*sx,0,plan.overlap*sx,H,density);
      for (let i=1; i<vertical.count; i++) hatch(g,0,i*vertical.stride*sy,W,plan.overlap*sy,density);
    }
    g.lineWidth = 1.1*density;
    g.strokeStyle = '#183828';
    g.setLineDash([4*density, 3*density]);
    for (const tile of plan.tiles) g.strokeRect(tile.x*sx,tile.y*sy,tile.width*sx,tile.height*sy);
    g.setLineDash([]);

    const inset = .8*density;
    g.lineWidth = 5.1*density;
    g.strokeStyle = '#1f382d';
    g.strokeRect(selected.x*sx+inset, selected.y*sy+inset, selected.width*sx-inset*2, selected.height*sy-inset*2);
    g.lineWidth = 2.2*density;
    g.strokeStyle = '#ebf8bc';
    g.strokeRect(selected.x*sx+inset, selected.y*sy+inset, selected.width*sx-inset*2, selected.height*sy-inset*2);

    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = `700 ${10.9*density}px monospace`;
    for (const tile of plan.tiles) {
      if (tile.width*sx < 33*density || tile.height*sy < 33*density) continue;
      const tx = (tile.x + (tile.column ? plan.overlap : 0))*sx + 4.5*density;
      const ty = (tile.y + (tile.row ? plan.overlap : 0))*sy + 6*density;
      const pill = Math.max(24*density,g.measureText(tile.id).width + 10*density);
      if (tx+pill+1.2*density > (tile.x+tile.width)*sx || ty+20*density > (tile.y+tile.height)*sy) continue;
      g.fillStyle = tile === selected ? '#eaf7bd' : '#233830';
      g.beginPath(); g.roundRect(tx,ty,pill,19*density,3*density); g.fill();
      g.fillStyle = tile === selected ? '#1f2b23' : '#f8f7eb';
      g.fillText(tile.id,tx+pill/2,ty+9.8*density);
    }
  }

  function drawSheet(plan, tile) {
    const canvas = $('sheet');
    const viewMax = matchMedia('(max-width:755px)').matches ? 340 : 395;
    const scale = Math.min(viewMax/plan.paperHeight, ($('stage').clientWidth-28)/plan.paperWidth);
    const pixel = Math.max(1, Math.min(2, globalThis.devicePixelRatio || 1));
    const sx = scale*pixel;
    canvas.style.width = plan.paperWidth*scale + 'px'; canvas.style.height = plan.paperHeight*scale + 'px';
    setCanvasSize(canvas, plan.paperWidth*sx, plan.paperHeight*sx);
    const g = canvas.getContext('2d', {alpha:false});
    g.fillStyle = '#fff';
    g.fillRect(0,0,canvas.width,canvas.height);
    const a = app.art.canvas;
    const left = plan.padding*sx, top = plan.padding*sx, right = (plan.padding+tile.width)*sx, bottom = (plan.padding+tile.height)*sx;
    g.drawImage(a, (tile.x/plan.width)*a.width, (tile.y/plan.height)*a.height, (tile.width/plan.width)*a.width, (tile.height/plan.height)*a.height,
      left,top,tile.width*sx,tile.height*sx);
    if (plan.guides) {
      g.strokeStyle = '#191919';
      g.lineWidth = .65*pixel;
      const segment = (x,y,x2,y2) => { g.beginPath(); g.moveTo(x,y); g.lineTo(x2,y2); g.stroke(); };
      for (const [x,y,h,v] of [[left,top,-1,-1],[right,top,1,-1],[left,bottom,-1,1],[right,bottom,1,1]]) {
        segment(x+h*.9*sx,y,x+h*3.8*sx,y);
        segment(x,y+v*.9*sx,x,y+v*3.8*sx);
      }
      g.fillStyle = '#191919';
      g.font = `600 ${2.5*sx}px system-ui`;
      g.fillText(`TILEWELD  /  ${tile.id}  /  ${tile.number} OF ${plan.count}`,left+3.5*sx,top-2.6*sx);
      const lineY = (plan.paperHeight-plan.margin-1.4)*sx;
      const endX = (plan.paperWidth-plan.padding)*sx;
      const startX = endX-(app.factor === 1 ? 25 : core.MM_PER_INCH)*sx;
      segment(startX,lineY,endX,lineY);
      segment(startX,lineY-.7*sx,startX,lineY+.7*sx);
      segment(endX,lineY-.7*sx,endX,lineY+.7*sx);
      g.font = `${2.15*sx}px system-ui`;
      g.fillText(app.factor === 1 ? '25 mm check' : '1 in check',startX,lineY-1.5*sx);
      g.fillText('Print at Actual Size / 100%',left+3.5*sx,lineY-1.5*sx);
    }
    canvas.setAttribute('aria-label', `PDF sheet ${tile.id} of ${plan.count} on ${plan.size.name}, ${plan.mode}. ${dims(tile.width,tile.height)} of artwork.`);
  }

  async function openImage(file) {
    if (!file) return;
    const request = ++app.request;
    app.loading = true;
    app.exportMessage = '';
    setStatus('Reading image locally…');
    refresh();
    let url;
    try {
      if (file.size > MAX_FILE) throw new Error('Choose an image smaller than 40 MB.');
      const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const jpeg = signature[0] === 255 && signature[1] === 216 && signature[2] === 255;
      const png = signature[0] === 137 && signature[1] === 80 && signature[2] === 78 && signature[3] === 71;
      const webp = String.fromCharCode(...signature.subarray(0,4)) === 'RIFF' && String.fromCharCode(...signature.subarray(8,12)) === 'WEBP';
      if (!(jpeg || png || webp) || (file.type && !supportedMimes.includes(file.type))) {
        throw new Error('Choose a JPEG, PNG or WebP image.');
      }
      url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      await image.decode();
      const original = { width: image.naturalWidth, height: image.naturalHeight };
      if (original.width > 24000 || original.height > 24000 || original.width * original.height > 95000000) {
        throw new Error('Image is too large for this tool. Resize it below 95 megapixels and 24,000 px per side.');
      }
      if (request !== app.request) return;
      const dims = core.scaledRaster(original.width, original.height);
      const canvas = makeCanvas(dims.width, dims.height);
      const g = canvas.getContext('2d', {alpha:false});
      if (!g) throw new Error('This browser could not allocate the image canvas.');
      g.fillStyle = '#fff'; g.fillRect(0,0,canvas.width,canvas.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(image,0,0,canvas.width,canvas.height);
      app.art = { canvas, original, name: file.name };
      app.revision++;
      app.tile = 0;
      app.view = 'map';
      setStatus('');
    } catch (error) {
      if (request === app.request) setStatus(error instanceof DOMException ? 'This image could not be opened. Try another JPEG, PNG or WebP.' : error.message);
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (request === app.request) {
        app.loading = false;
        refresh();
      }
    }
  }

  async function exportPdf(single = false) {
    if (app.exporting || app.loading || !app.plan?.tiles.length) return;
    const plan = app.plan, art = app.art, metric = app.factor === 1, revision = app.revision;
    const sheetIndex = single ? app.tile : null;
    const replacement = single ? plan.tiles[sheetIndex] : null;
    app.exporting = true;
    app.exportMessage = '';
    refresh();
    try {
      const jpg = await new Promise(resolve => art.canvas.toBlob(resolve, 'image/jpeg', .94));
      if (!jpg) throw new Error('No image could be encoded.');
      const pdf = core.makePdf(plan, new Uint8Array(await jpg.arrayBuffer()), { width: art.canvas.width, height: art.canvas.height }, metric, sheetIndex);
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = url;
      link.download = core.mediaName(art.name, replacement?.id);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      if (app.revision === revision) app.exportMessage = replacement
        ? `Sheet ${replacement.id} ready as a one-page PDF. Print at Actual Size / 100%.`
        : `${plan.count}-page PDF ready. Print page 1 at Actual Size / 100% first.`;
    } catch {
      if (app.revision === revision) app.exportMessage = 'The PDF could not be generated. Try a smaller source image.';
    } finally {
      app.exporting = false;
      refresh();
    }
  }

  for (const id of sizes) $(id).addEventListener('input', () => {
    app.measures[id] = $(id).value === '' ? NaN : $(id).valueAsNumber * app.factor;
    update();
  });
  for (const id of ['paper','orientation','guides']) $(id).addEventListener('change', update);
  $('sized-side').addEventListener('change', () => {
    const current = measureForArt();
    app.side = $('sized-side').value;
    // Changing which side is edited does not resize the poster.
    app.measures['poster-size'] = current[app.side];
    writeInputs();
    update();
  });
  $('inches').addEventListener('click', () => { app.factor = core.MM_PER_INCH; writeInputs(); refresh(); });
  $('millimeters').addEventListener('click', () => { app.factor = 1; writeInputs(); refresh(); });
  $('map-view').addEventListener('click', () => { app.view = 'map'; refresh(); });
  $('sheet-view').addEventListener('click', () => { app.view = 'sheet'; refresh(); });
  $('prev-sheet').addEventListener('click', () => selectTile(app.tile - 1));
  $('next-sheet').addEventListener('click', () => selectTile(app.tile + 1));
  $('jump-sheet').addEventListener('change', () => selectTile(Number($('jump-sheet').value)));
  $('map').addEventListener('click', event => {
    if (!app.plan?.tiles.length) return;
    const p = app.plan;
    const rect = $('map').getBoundingClientRect();
    const x = (event.clientX-rect.left) / rect.width * p.width;
    const y = (event.clientY-rect.top) / rect.height * p.height;
    const column = clamp(Math.floor((x-p.overlap/2) / p.x.stride),0,p.x.count-1);
    const row = clamp(Math.floor((y-p.overlap/2) / p.y.stride),0,p.y.count-1);
    selectTile(row*p.x.count+column);
  });
  $('pick-file').addEventListener('click', () => $('source-file').click());
  $('source-file').addEventListener('change', event => {
    openImage(event.target.files[0]);
    event.target.value = '';
  });
  $('load-demo').addEventListener('click', setDemo);
  $('export').addEventListener('click', () => exportPdf());
  $('export-single').addEventListener('click', () => exportPdf(true));
  $('stage').addEventListener('dragover', event => {
    if ([...event.dataTransfer.types].includes('Files')) {
      event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; $('stage').dataset.dragging = 'true';
    }
  });
  $('stage').addEventListener('dragleave', event => {
    if (!$('stage').contains(event.relatedTarget)) delete $('stage').dataset.dragging;
  });
  $('stage').addEventListener('drop', event => {
    event.preventDefault();
    delete $('stage').dataset.dragging;
    if (event.dataTransfer.files.length !== 1) { setStatus('Drop one image at a time.'); return; }
    openImage(event.dataTransfer.files[0]);
  });
  let previousWidth = 0;
  new ResizeObserver(entries => {
    const w = entries[0].contentRect.width;
    if (Math.abs(previousWidth - w) < .4) return;
    previousWidth = w;
    refresh();
  }).observe($('stage'));
  setDemo();
})();

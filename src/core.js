(function (root) {
  'use strict';

  // Geometry is millimetres throughout. Convert exactly once, at the PDF boundary.
  const MM_PER_INCH = 25.4;
  const POINTS_PER_MM = 72 / MM_PER_INCH;
  const GUIDE_LANE = 6.1;
  const MAX_PAGES = 80;
  const MAX_DIMENSION = 5000;
  const TOLERANCE = 1e-7;
  const PAPERS = Object.freeze({
    letter: Object.freeze({ name: 'US Letter', width: 215.9, height: 279.4 }),
    a4: Object.freeze({ name: 'A4', width: 210, height: 297 }),
    a3: Object.freeze({ name: 'A3', width: 297, height: 420 }),
    legal: Object.freeze({ name: 'US Legal', width: 215.9, height: 355.6 }),
    tabloid: Object.freeze({ name: 'US Tabloid', width: 279.4, height: 431.8 })
  });

  function spans(length, capacity, overlap) {
    if (![length, capacity, overlap].every(Number.isFinite) ||
        length <= 0 || capacity <= 0 || overlap < 0 || overlap >= capacity) {
      throw new RangeError('The sheet needs more room than the overlap.');
    }
    if (length <= capacity + TOLERANCE) return { count: 1, stride: capacity - overlap };
    const stride = capacity - overlap;
    const intervals = (length - capacity) / stride;
    const count = 1 + Math.ceil(intervals - TOLERANCE / stride);
    return { count, stride };
  }

  function rowLabel(row) {
    let label = '';
    for (let n = row + 1; n > 0; n = Math.floor((n - 1) / 26)) {
      label = String.fromCharCode(65 + (n - 1) % 26) + label;
    }
    return label;
  }

  function buildPlan(input) {
    const { width, height, margin, overlap, guides, paper, orientation } = input;
    if (![width, height, margin, overlap].every(Number.isFinite)) throw new RangeError('Enter a value in every measurement field.');
    if (width < 10 || height < 10 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
      throw new RangeError('Both poster sides must be from 10 mm to 5,000 mm.');
    }
    if (margin < 0 || margin > 40) throw new RangeError('Printer margin must be from 0 to 40 mm.');
    if (overlap < 0 || overlap > 50) throw new RangeError('Overlap must be from 0 to 50 mm.');
    if (!Object.hasOwn(PAPERS, paper) || !['auto', 'portrait', 'landscape'].includes(orientation)) {
      throw new RangeError('Choose a supported paper size and orientation.');
    }

    const padding = margin + (guides ? GUIDE_LANE : 0);
    const size = PAPERS[paper];
    function estimate(mode) {
      const paperWidth = mode === 'portrait' ? size.width : size.height;
      const paperHeight = mode === 'portrait' ? size.height : size.width;
      const usableWidth = paperWidth - 2 * padding;
      const usableHeight = paperHeight - 2 * padding;
      const x = spans(width, usableWidth, overlap);
      const y = spans(height, usableHeight, overlap);
      return { mode, paperWidth, paperHeight, usableWidth, usableHeight, x, y, count: x.count * y.count };
    }
    const portrait = estimate('portrait');
    const landscape = estimate('landscape');
    const chosen = orientation === 'auto'
      ? (landscape.count < portrait.count ? landscape : portrait)
      : (orientation === 'portrait' ? portrait : landscape);

    const tiles = [];
    if (chosen.count <= MAX_PAGES) {
      for (let row = 0; row < chosen.y.count; row++) {
        for (let column = 0; column < chosen.x.count; column++) {
          const x = column * chosen.x.stride;
          const y = row * chosen.y.stride;
          tiles.push({
            id: rowLabel(row) + (column + 1),
            number: tiles.length + 1,
            row,
            column,
            x,
            y,
            width: Math.min(chosen.usableWidth, width - x),
            height: Math.min(chosen.usableHeight, height - y)
          });
        }
      }
    }
    return { ...chosen, width, height, padding, margin, overlap, guides, paper, size, portrait, landscape, tiles };
  }

  function scaledRaster(width, height) {
    if (![width, height].every(value => Number.isInteger(value) && value > 0)) throw new RangeError('Image size is unavailable.');
    const factor = Math.min(1, 7200 / Math.max(width, height), Math.sqrt(18000000 / (width * height)));
    return { width: Math.max(1, Math.floor(width * factor)), height: Math.max(1, Math.floor(height * factor)) };
  }

  function printPpi(raster, plan) {
    return Math.min(raster.width / (plan.width / MM_PER_INCH), raster.height / (plan.height / MM_PER_INCH));
  }

  function mediaName(fileName, sheetId) {
    const suffix = typeof sheetId === 'string' && /^[A-Z]+[1-9][0-9]*$/.test(sheetId)
      ? '-sheet-' + sheetId.toLowerCase() : '';
    return (String(fileName || '').replace(/\.[^.]+$/, '').toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'poster') + '-tileweld' + suffix + '.pdf';
  }

  const ascii = new TextEncoder();
  const number = value => String(Number(value.toFixed(3)));
  const points = value => number(value * POINTS_PER_MM);
  const rectangle = (x, y, w, h) => `${points(x)} ${points(y)} ${points(w)} ${points(h)} re`;
  const line = (x1, y1, x2, y2) => `${points(x1)} ${points(y1)} m ${points(x2)} ${points(y2)} l S\n`;
  const label = (value, x, y, fontSize) => `BT /F1 ${fontSize} Tf ${points(x)} ${points(y)} Td (${value}) Tj ET\n`;

  function drawTile(plan, tile, metric) {
    const left = plan.padding;
    const top = plan.paperHeight - plan.padding;
    const bottom = top - tile.height;
    const right = left + tile.width;
    let contents = `q\n${rectangle(left, bottom, tile.width, tile.height)} W n\n`;
    contents += `${points(plan.width)} 0 0 ${points(plan.height)} ${points(left - tile.x)} ${points(top + tile.y - plan.height)} cm\n/I0 Do\nQ\n`;
    if (!plan.guides) return contents;

    // Registration marks stay outside the image, inside the reserved guide band.
    contents += 'q\n0.08 G 0.08 g 0.45 w\n';
    for (const [x, y, sx, sy] of [[left, top, -1, 1], [right, top, 1, 1], [left, bottom, -1, -1], [right, bottom, 1, -1]]) {
      contents += line(x + sx * 0.9, y, x + sx * 3.8, y);
      contents += line(x, y + sy * 0.9, x, y + sy * 3.8);
    }
    contents += label(`TILEWELD  /  ${tile.id}  /  ${tile.number} OF ${plan.count}`, left + 3.5, top + 2.6, 8);

    const scaleWidth = metric ? 25 : MM_PER_INCH;
    const scaleRight = plan.paperWidth - plan.padding;
    const scaleLeft = scaleRight - scaleWidth;
    const scaleY = plan.margin + 1.4;
    contents += line(scaleLeft, scaleY, scaleRight, scaleY);
    contents += line(scaleLeft, scaleY - .7, scaleLeft, scaleY + .7);
    contents += line(scaleRight, scaleY - .7, scaleRight, scaleY + .7);
    contents += label(metric ? '25 mm check' : '1 in check', scaleLeft, scaleY + 1.5, 6);
    contents += label('Print at Actual Size / 100%', plan.padding + 3.5, scaleY + 1.5, 6.5);
    return contents + 'Q\n';
  }

  function makePdf(plan, jpg, raster, metric = false, sheetIndex = null) {
    if (!plan.tiles.length || plan.tiles.length > MAX_PAGES || plan.count !== plan.tiles.length) {
      throw new RangeError('No exportable sheets in this layout.');
    }
    if (!(jpg instanceof Uint8Array) || jpg.length < 4 || jpg[0] !== 255 || jpg[1] !== 216) {
      throw new TypeError('The image could not be converted to JPEG.');
    }
    if (![raster.width, raster.height].every(value => Number.isSafeInteger(value) && value > 0)) {
      throw new TypeError('Invalid raster dimensions.');
    }
    if (sheetIndex !== null && (!Number.isInteger(sheetIndex) || sheetIndex < 0 || sheetIndex >= plan.tiles.length)) {
      throw new RangeError('Choose a sheet from the current layout.');
    }
    // Keep the original plan for artwork, overlap, and assembly labels. Only the PDF page list changes.
    const pages = sheetIndex === null ? plan.tiles : [plan.tiles[sheetIndex]];
    const fragments = [];
    let length = 0;
    const offsets = [0];
    function append(value) {
      const bytes = typeof value === 'string' ? ascii.encode(value) : value;
      fragments.push(bytes);
      length += bytes.length;
    }
    function object(id, body) {
      offsets[id] = length;
      append(`${id} 0 obj\n`);
      for (const part of Array.isArray(body) ? body : [body]) append(part);
      append('\nendobj\n');
    }
    function stream(bytes, extra = '') {
      return [`<< /Length ${bytes.length}${extra} >>\nstream\n`, bytes, '\nendstream'];
    }

    append('%PDF-1.5\n');
    append(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
    const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] /MediaBox [0 0 ${points(plan.paperWidth)} ${points(plan.paperHeight)}] /Resources << /XObject << /I0 3 0 R >> /Font << /F1 4 0 R >> >> >>`);
    object(3, stream(jpg, ` /Type /XObject /Subtype /Image /Width ${raster.width} /Height ${raster.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`));
    object(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    pages.forEach((tile, i) => {
      const id = 5 + i * 2;
      object(id, `<< /Type /Page /Parent 2 0 R /Contents ${id + 1} 0 R >>`);
      object(id + 1, stream(ascii.encode(drawTile(plan, tile, metric))));
    });
    const xref = length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(fragments, { type: 'application/pdf' });
  }

  const api = { MM_PER_INCH, POINTS_PER_MM, GUIDE_LANE, MAX_PAGES, PAPERS, spans, buildPlan, scaledRaster, printPpi, mediaName, drawTile, makePdf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Tileweld = api;
})(globalThis);

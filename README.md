# Tileweld

Tileweld is an offline poster tiler. Split an image across standard printer paper, see exactly where the pieces overlap, and download a full-scale, multipage print PDF. There is no account, server, or image upload.

![Tileweld's assembly map showing the seed-swap poster, eight numbered sheets, and the repeated overlap bands](docs/demo.webp)

**Try it:** The built-in 24 × 18-inch library poster takes **8 US Letter sheets in portrait instead of 9 in landscape** with a ¼-inch printer margin and ½-inch overlap. Click a tile to see its position, switch to **One sheet** to inspect what will print, and save the PDF.

## Quick start

1. [Download Tileweld.html](https://github.com/hailrakedofa/tileweld/raw/refs/heads/main/dist/Tileweld.html) and open the saved file in a recent desktop browser. You do not need to install anything. If GitHub displays the HTML as text, save the raw file and open the local copy.
2. Choose **Open image** or drop a JPEG, PNG, or WebP on the preview. Set the poster's width or height; the other side follows the image proportions.
3. Check the paper size and the printer's minimum nonprinting margin. **Fewest sheets** compares portrait and landscape. Turn on guides for the trim marks, sheet IDs, and scale bar.
4. Download the PDF. In your PDF reader choose the same paper size, simplex printing, and **Actual Size / 100%**, not Fit. Print page 1 and measure its 1-inch or 25 mm scale line before printing the rest.
5. Start with A1. Trim the left and top edges of sheets that have neighbors to their left and above, respectively, and match the repeated artwork. Tape on the back. Once assembled, trim any remaining outside margin to the image edge.

### Reprint a damaged or missing sheet

Restore the original image and print settings. Click the tile on the **Poster** map or choose its ID in the sheet picker. **One sheet** shows its crop. Click **Download sheet B4 only** (the button uses the selected ID) for a one-page PDF with the same paper, scale, overlap and original assembly label when guides are on. Print it at **Actual Size / 100%**. **Download tiled PDF** still exports the whole poster.

[Inspect one sheet](docs/one-sheet.webp) or [see the mobile layout](docs/mobile.webp).

### How it sizes the pages

The map is an overhead view of the artwork. The hatched bands are printed on both adjacent sheets; the highlighted outline is the selected sheet's artwork. The last column or row may use just part of its sheet. Optional guide lanes are outside the image and inside the user-specified printer margins.

The PDF embeds the source JPEG once and clips the full-size source to each sheet. It doesn't shrink an oversize image to fit or stretch individual tiles. Units change the controls and scale-bar label, not the physical geometry. The embedded demo art is original.

### Limits

- PDF page sizes: US Letter, A4, A3, US Legal and US Tabloid. Up to 80 sheets; both poster edges must be between 10 mm and 5 m. Margin and overlap use the same setting on every side.
- JPEG, PNG or WebP input, up to 40 MiB, 95 megapixels and 24,000 pixels per side. Output is RGB JPEG inside a PDF; transparency prints white. Oversized rasters are downsampled to at most 18 megapixels and 7,200 pixels on their longest edge. Tileweld reports effective print PPI and warns when it falls below 100.
- A printer driver can still change scale or orientation. Use the printed scale bar and first-page test; this tool cannot infer your printer's usable area. RGB is not a CMYK or color-proofing workflow.
- Verified with an offline Chromium browser and independently rendered PDFs. Physical printers, Safari, Firefox, and physical phones were not tested.

## Develop

```sh
npm run build       # rebuild the portable single HTML file
npm test            # Node 20+; no packages needed for these tests
npm ci
npx playwright install chromium
npm run test:browser
```

The final HTML needs no packages or network access. The Chromium suite runs with networking blocked. To generate PDF fixtures use `QA_OUTPUT=/tmp/tileweld-qa npm run test:browser`, then run `python tests/pdf.py /tmp/tileweld-qa` with PyMuPDF installed. This independently checks the printed dimensions, one-inch ruler, repeated overlap pixels, partial sheets, and pixel-identical replacement sheets.

**Share it:** “Tileweld splits a poster into overlapping printer pages and gives you an assembly map before you spend any ink.”

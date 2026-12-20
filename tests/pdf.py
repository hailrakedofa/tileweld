"""Open actual browser downloads independently and verify points, overlap, and output pixels."""
import math
import sys
from pathlib import Path

import fitz

folder = Path(sys.argv[1])
checks = 0


def check(condition, message):
    global checks
    assert condition, message
    checks += 1


def approx(a, b, tol=0.02):
    return abs(a - b) < tol


def point(page, x, y):
    pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
    return pix.pixel(round(x * 2), round(y * 2))


def rgb_near(a, b, tolerance=10):
    return all(abs(c - d) <= tolerance for c, d in zip(a, b))


portrait = fitz.open(folder / 'demo.pdf')
check(len(portrait) == 8, 'the default PDF has eight listed pages')
ids = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4']
xref = portrait[0].get_images()[0][0]
guide_mm = 6.35 + 6.1
inset = guide_mm * 72 / 25.4
stride_x = (215.9 - guide_mm * 2 - 12.7) * 72 / 25.4
stride_y = (279.4 - guide_mm * 2 - 12.7) * 72 / 25.4

for i, page in enumerate(portrait):
    check(tuple(page.rect) == (0, 0, 612, 792), f'{ids[i]} uses portrait US Letter')
    check(page.get_images()[0][0] == xref, f'{ids[i]} uses the same bitmap')
    readable = ' '.join(page.get_text().split())
    check(f'{ids[i]} / {i + 1} OF 8' in readable, f'{ids[i]} is labeled in assembly order')
    horiz = [d['items'][0] for d in page.get_drawings() if len(d['items']) == 1
             and d['items'][0][0] == 'l'
             and approx(d['items'][0][1].y, d['items'][0][2].y)]
    check(sum(approx(abs(b.x-a.x), 72) for _, a, b in horiz) == 1,
          f'{ids[i]} ruler is one physical inch')
    emb = page.get_image_info()[0]
    transformed = emb['bbox']
    check(approx(transformed[2]-transformed[0], 1728) and approx(transformed[3]-transformed[1], 1296),
          f'{ids[i]} image stays 24 × 18 inches without stretching')
    check(approx(transformed[0], inset-i%4*stride_x)
          and approx(transformed[1], inset-i//4*stride_y),
          f'{ids[i]} transform follows the actual tiled row/column')

# Three cross-seam samples from different lanes on every horizontal join.
for i in [0, 1, 2, 4, 5, 6]:
    for y in [114, 259, 414]:
        a = point(portrait[i], inset+stride_x+17, y)
        b = point(portrait[i+1], inset+17, y)
        check(rgb_near(a, b, 15), f'repeated art matches across {ids[i]}/{ids[i+1]} at y={y}: {a} {b}')

# Four vertical joins across the whole poster.
for i in range(4):
    for x in ([86, 148, 197] if i == 3 else [76, 165, 270]):
        a = point(portrait[i], x, inset+stride_y+14)
        b = point(portrait[i+4], x, inset+14)
        check(rgb_near(a, b, 18), f'repeated art matches across {ids[i]}/{ids[i+4]} at x={x}: {a} {b}')

# Last partial tile is clipped, and its blank right area stays blank.
check(rgb_near(point(portrait[-1],550,300),(255,255,255),0), 'last partial tile has blank space to the right')
check(not rgb_near(point(portrait[-1],100,300),(255,255,255),4), 'last partial tile contains real unscaled artwork')

landscape = fitz.open(folder / 'landscape.pdf')
check(len(landscape)==9 and tuple(landscape[8].rect)==(0,0,792,612),'nine landscape US Letter PDF sheets')
metric=fitz.open(folder/'a4-metric.pdf')
check(approx(metric[0].rect.width,595.276) and approx(metric[0].rect.height,841.890),'actual physical A4 page size')
check('25 mm check' in metric[0].get_text(),'metric scale label')
a4_draws=metric[0].get_drawings()
check(any(approx(abs(d['items'][0][2].x-d['items'][0][1].x),25*72/25.4)
          for d in a4_draws if d['items'][0][0]=='l'),'metric scale measures 25 mm')
plain = fitz.open(folder/'plain.pdf')
check(not plain[0].get_text().strip() and not plain[0].get_drawings(),'guides-off exports no marks or label')
mobile=fitz.open(folder/'mobile.pdf')
check(len(mobile)==8,'mobile-viewport export completes')
for ext in ('png','webp','jpeg'):
    fixture=fitz.open(folder/f'fixture-{ext}.pdf')
    check(approx(fixture[0].get_image_info()[0]['bbox'][2]-inset,1728),'fixture width is 24 inches')
    check(rgb_near(point(fixture[0],100,100),(211,45,72),8),f'{ext} color survives export')
    if ext!='jpeg':
        check(rgb_near(point(fixture[-1],80,300),(255,255,255),3),f'{ext} transparency prints white')
# Compare real full PDFs and their one-page replacement exports independently.
for source, index, replacement in [
    (portrait, 1, 'replacement-a2'),
    (portrait, 7, 'replacement-b4'),
    (landscape, 2, 'replacement-landscape'),
    (metric, 1, 'replacement-metric'),
    (plain, 2, 'replacement-plain'),
    (mobile, 1, 'replacement-mobile'),
]:
    with fitz.open(folder / (replacement + '.pdf')) as reprint:
        check(len(reprint)==1, f'{replacement} exports exactly one page')
        target, original = reprint[0], source[index]
        check(target.rect == original.rect, f'{replacement} preserves exact media box')
        check(target.get_text() == original.get_text(), f'{replacement} preserves the original marks and ID')
        check(target.get_image_info()[0]['bbox'] == original.get_image_info()[0]['bbox'],
              f'{replacement} preserves exact original artwork transform')
        for scale in (1, 2):
            matrix = fitz.Matrix(scale, scale)
            check(target.get_pixmap(matrix=matrix, alpha=False).samples ==
                  original.get_pixmap(matrix=matrix, alpha=False).samples,
                  f'{replacement} has identical artwork, overlap and clipping at {scale}x')
print(f'{checks} independently rendered PDF checks passed.')

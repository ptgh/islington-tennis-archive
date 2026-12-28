# Islington map data

Derived from OpenStreetMap contributors, retrieved 30 October 2026.

- Data source: https://api.openstreetmap.org/api/0.6/map
- Islington boundary: https://api.openstreetmap.org/api/0.6/relation/51821/full
- Source grid: sixteen extracts covering -0.152,51.516,-0.075,51.580.
- The overview also includes the adjoining York Bridge extract (-0.1553,51.5246,-0.152,51.5273) around the Regent’s Park courts. The rest of the western edge retains the original survey limit.
- Licence and attribution: https://www.openstreetmap.org/copyright (ODbL).

The source rectangle includes all of the stored borough boundary and context for the neighbouring clubs; its totals are not borough-only counts. Only rendering geometry/tags are retained. The cell database is distributed under the ODbL. Rendered heights, roofs, facade decoration, planting and street furniture may be illustrative.

`src/data/islington-geography.json` lists every cell and its content-addressed filename. Cells share the app's geographic projection and have no separate ground plates. `islington-overview.png` is baked from the same geometry for distant views; the app overlays source footprint geometry at street scale.

Regenerate with `scripts/import-islington-geography.py` followed by `scripts/bake-islington-overview.py`. Run the bake from the repository root with Pillow and Node supporting `--experimental-strip-types`. It uses `scripts/overview-planting.ts` to place the same illustrative gardens and avenue trees as the 3D scene. App builds use the saved images. Keep the source date and attribution visible when redistributing.

The bake keeps the PNG for local patches and exports two WebPs. Desktop loads `islington-overview.webp`, a lossless copy at full resolution. Viewports up to 760 CSS pixels wide load `islington-overview-phone.webp` at 2048 px wide. Keep the preload conditions in `index.html` aligned with `createIslington.ts` so each visit requests only one size.

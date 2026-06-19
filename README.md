# CasaMaestro Project Page

Static GitHub Pages site for:

**CasaMaestro: Multi-View Panoramas for House-Scale 3D Reconstruction**

## Local Preview

```bash
python3 -m http.server 8001
```

Open `http://localhost:8001`.

## Structure

- `index.html` - main project page
- `paper.pdf` - paper PDF linked from the hero section
- `static/css/site.css` - page styling
- `static/js/pointcloud-viewer.js` - WebGL point-cloud viewer
- `static/data/` - lightweight sampled point-cloud binaries and metadata
- `static/images/` - rendered and cropped paper figures
- `tools/sample_pointclouds.py` - regenerates sampled point-cloud assets from the local PLY files
- `tools/crop_figures.py` - trims white margins from rendered paper figures

## Point-Cloud Assets

The original PLY files are large, so the page uses sampled binary assets for fast loading on GitHub Pages. To regenerate them after changing the source point clouds:

```bash
python3 tools/sample_pointclouds.py
```

## Figure Assets

Paper figures are rendered from the local ECCV source PDFs and then cropped for cleaner web presentation. After re-rendering figures, run:

```bash
python3 tools/crop_figures.py
```

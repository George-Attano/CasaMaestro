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
- `static/js/pointcloud-viewer.js` - WebGL surfel mesh viewer
- `static/data/` - compact surfel mesh binaries and metadata
- `static/images/` - rendered and cropped paper figures
- `tools/build_surfel_meshes.py` - regenerates surfel mesh assets from the local downsampled PLY files
- `tools/sample_pointclouds.py` - legacy sampled point-cloud asset generator
- `tools/crop_figures.py` - trims white margins from rendered paper figures

## Surfel Mesh Assets

The source PLY files are already downsampled reconstruction point clouds. The page converts them into compact surfel mesh binaries for smoother browser playback. To regenerate them after changing the source point clouds:

```bash
python3 tools/build_surfel_meshes.py
```

## Figure Assets

Paper figures are rendered from the local ECCV source PDFs and then cropped for cleaner web presentation. After re-rendering figures, run:

```bash
python3 tools/crop_figures.py
```

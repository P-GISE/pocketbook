# Official character assets

The displayed characters are crops of actual official source images. No image generation, redrawing, recoloring, pose changes, face changes or resizing was used to prepare them. Only outside background/decorations were made transparent. Every retained RGBA pixel is checked against its original source crop.

- RIIZE: official frontal merchandise photographs, including Songyongdoli and Urakbam. These are real product photographs, not newly illustrated characters.
- NCT WISH: Kuri's official frontal basic design from SM's character acrylic keyring artwork; external display chain excluded from the silhouette.
- ENHYPEN: six ENCHIN characters from official introduction artwork, including Kishu.
- IVE, BTS and TREASURE: MINIVE, BT21 and TRUZ basic character introductions from LINE FRIENDS.
- Sports: basic mascot references published by all ten KBO clubs.

`sources.json` records each official page URL, original image URL, unmodified local original, crop coordinates, file hashes and retained-pixel audit. Source links are not added to the app UI. The old generated sprite atlases are no longer present or referenced.

Offline preparation is recorded in the local workspace's `.tools/prepare-official-mascots.py` and the corresponding input manifests. It uses deterministic cropping and alpha masks, without an AI model. No image-processing dependency is added to the app runtime.

# HEEZUS Lossless

Mornye metadata provider extension backed by the Internet Archive (`archive.org`) audio catalog.

## Supported Features
- **Metadata search** via Internet Archive `advancedsearch.php` (`mediatype:audio`).
- Honest quality reporting: `audio_quality` is only reported when verifiable codec, bit depth, and sample rate metadata are available.

## Installation in Mornye
1. Open **Mornye → Extensions → Link**.
2. Paste the direct `.sflx` release asset URL (`heezus-lossless.sflx`).

## Package Contents
- `manifest.json`
- `index.js`
- `LICENSE`

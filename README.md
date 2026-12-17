# AWZF Genome Explorer

The AWZF Genome Explorer lets you inspect the 128-bit measurement record behind DOCHLY ($AWZF), a Solana token whose name, ticker, and character were decoded from measurements on IQM Garnet. Explore the bits and base pairs, see how they map to the character, and follow the provenance of the Genesis record.

## Project links

- [AWZF community website](https://awzfcto.fun/)
- [Open the live Explorer](https://awzfcto.fun/explorer/entrance)
- [About the Explorer](https://awzfcto.fun/explorer/about)
- [AWZF on X / Twitter (@AWZF_Coin)](https://x.com/AWZF_Coin)
- Ticker **$AWZF** on Solana. [View DOCHLY on Pump.fun](https://pump.fun/coin/DqY1TBva4NTfWkH1gW7DtTVJwQHwksJfQsBU8dFtV1Xt).

## Run locally

This is the static production edition of the Explorer, including About, Settings, and eight section share cards. Run the following command from the repository root.

```sh
python -m http.server 8000 --directory site
```

Open [the local entrance](http://localhost:8000/explorer/entrance.html) or [jump to the Explorer](http://localhost:8000/explorer/). The Home and Evidence links open the live website. Share cards point to the production URLs.

## Repository layout

- `site/explorer/` contains the published Explorer, its bundled entrance, and the X share cards.
- `site/assets/` contains shared fonts and images.
- `licenses/` contains third-party license texts.

## Snapshot and third-party notices

[SHA256SUMS](SHA256SUMS) records the snapshot file hashes. See the [entrance bundle notices](site/explorer/entrance-lab/THIRD-PARTY-NOTICES.txt) and [font and Three.js licenses](licenses/) for third-party terms.

# Hornbæk: luftfoto + zonekort-værktøjer

Alt her er til admin-arbejdet (ikke appen). Rettelser gemmes i **osm_rettelser.json**, så de ikke skal laves forfra.

| Fil | Hvad |
|---|---|
| `data/hornbaek-osm.geojson` | OpenStreetMap-udtræk (© OpenStreetMap-bidragydere, ODbL) |
| `osm_rettelser.json` | Vores rettelser oven på OSM: `fjern` (OSM-id) og `tilfoej` (polygon, `godkendt`) |
| `data/hNN.json`, `hNN_extra.json` | Hullernes rammer (samme udsnit som appen) |
| `frame_n2.py N AAR` | Henter luftfoto (Datafordeler WMS, tiles+retry) til hul N. Nøgle læses fra fil (`DATAFORDELER_KEYFIL`), aldrig i repoet |
| `osm_out.py N AAR [--kladder]` | Luftfoto + OSM-zoner + rettelser tegnet på → til ChatGPT |
| `osm_z.py N [--kladder]` | Zonekort NNz.png / NNg.png fra OSM + rettelser |

`GS_UD=/en/mappe` styrer hvor filer skrives. `--kladder` tager også ikke-godkendte forslag med.

## Rettelser (nu)
- Hul 1: OSM-bunker `way/854589325` fjernet (er rough). Ny fairwaybunker tilføjet.
- Hul 18: fairway mangler i OSM. Kladde i `osm_rettelser.json` (`godkendt:false`).

## Banekort-editor (admin → Banekort)
Alle zoner kan rettes i admin → Banekort (luftfoto 2026 + polygoner). Rettelser gemmes i Supabase (tabel `banekort`, se `GolfStats-banekort.sql`).
Hent dem som .json i editoren og læg filen her som `tools/hornbaek/banekort.json` – så bruger `osm_out.py` og `osm_z.py` automatisk den (frem for OSM + osm_rettelser.json).
Luftfotoet (`hornbaek-samlet-2026.jpg`, lavet af `full_map.py`) ligger i den private bucket `banekort` (ikke i repoet).

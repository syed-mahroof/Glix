# Terrain: Night range

Date: 2026-12-18 · Branch: `feat/end-credits-editions`
Mockup: `docs/prototypes/2026-12-18-terrain-night-range.html` (live, all ten cards, all three looks, swipe and hold)

## Why

The user finds today's Terrain map "like some amoeba": thin lines round round bumps. They want a premium background in the
spirit of Spotify Wrapped (deep colour, glow, film grain, a calm dark middle) and "a feel best ever any end credits could get".
They compared three live directions and picked **B, Night range**, in its most refined form.

Success means:
- Terrain reads as mountains at night at first glance, on every card and in every look.
- The mountains are still the data: taller, wider and brighter always mean more.
- All text stays easy to read, and swiping, holding, sharing and closing work as they do now.

## Goals and non-goals

- Goals: a new background for all ten cards, three looks and the share image; mountains that move past each other while you swipe; the held peak lights up.
- Non-goals: other editions, card order, the backend, sounds, new dependencies, extra looks.
- Anti-goals: a chart whose peaks don't match its numbers; stutter or a hot phone; Spotify's own colours or shapes.

## Approaches considered

| | Idea | Trade-off |
|---|---|---|
| A · Strata glow | Colour bands, and a flame of light per show | Closest to Spotify's screens, least like land |
| **B · Night range (picked)** | Side-on mountains, lit along the crest | Most literally terrain; the hour ring has to become a skyline |
| C · Satin relief | The map from above as lit, folded cloth | Heaviest to draw; top shows still look like blobs |

How to draw B: one GPU shader (as today), pre-rendered pictures, or SVG paths. Pictures can't follow the user's data, and SVG can't
do the rock, glow and grain. So it stays one shader, in the library the app already uses.

## The picture

Six ranges, far to near, each a skyline with a lit crest, carved rock below it and mist at its foot. Behind them are a dark sky with a few slow
stars and a glow low in the sky. That glow grows card by card, so the year starts at night and the finale is a sunrise behind the ranges. Film grain covers everything.

| Look | Colours (dark to bright) | Its own detail |
|---|---|---|
| Contour | `#07070f #201c86 #2f74ff #2ccfae #e4fa1a #fbffe0` | fine map lines that follow the crest down |
| Heat | `#0c060c #4d0f57 #cf1f5b #ff6a2b #ffc83d #fff6d2` | embers in the gullies |
| Atlas | `#f3ead8 #bcd2c4 #5fa79a #22607c #b04127 #3d140d` | paper, with engraved strokes on the shaded side; no stars |

Colours are fixed per look. Today Contour takes its hue from the edition tint; that stops, so the palette is always the tuned one. The share image keeps its tint chip.

### Card by card

| Card | Mountains | What else changes |
|---|---|---|
| Opening | scenery | nothing |
| Your year | one skyline, 12 points exactly on the months' hours | the separate line chart goes: the mountain is the chart |
| Summit | one great mountain behind **the top show's poster** | nothing |
| Top five | one per show: summit on its label, wider and brighter with more hours | legend drops "each ring ≈ N h" |
| Films | one per film, up to six | up to six films: `5 films, one peak each.`; more than six: `24 films. Your top six.` (today's line promises 24 peaks but draws six); legend "taller cone" → "bigger peak" |
| Big screen | an eclipse over low ranges, with the visit count inside | legend: `The eclipse = your cinema visits · 8 films` |
| Taste | flat-topped plateaus, wider with a bigger share | legend: "Wider plateau = …" |
| Your day | the hour ring becomes a 24-hour skyline, midnight to 11 pm | labels 12 am, 6 am, 12 pm, 6 pm; legend `24 hours, left to right · taller = more watches` |
| You are | scenery, first light | nothing |
| Finale | a sunrise over the ranges, behind the year's numbers | nothing |

Chart heights start at zero and are in proportion to the numbers. With fewer shows or films, the spare ranges become quiet scenery at the back.
With no month or hour data, the card keeps today's fallback text over scenery and shows no legend for a chart that isn't there
(today Your day still says "24 bumps = 24 hours" then).

### Posters

- Summit: the top show's poster stands on the mountain all the time, as today. A show without a poster keeps today's fallback.
- Top five and films: the poster shows beside the numbers while a peak is held, as already built.

### Movement

- **Arriving:** the ranges rise once, over 1.8 s, when the edition opens.
- **Swiping:** near ranges move faster than far ones, so it feels like walking past them, while one card's skyline turns into the next.
- **At rest:** stars twinkle, mist drifts, and light moves slowly along the crests. The old heartbeat pulse goes.
- **Holding:** the existing marker and flag, plus the crest near the finger glows brighter. Your day picks hours left to right instead of round the ring.
- **Reduce Motion:** a still picture. No rise, drift or sliding ranges, and cards change as they do today.

## Safety and limits

- **Text:** labels keep their glass backing, slightly more solid (0.70 on the dark looks, 0.88 on Atlas; measured in the mockup at 5.2:1 or better); titles sit on sky and small print on mist. Every text must reach 4.5:1 (large text 3:1) against the brightest pixel behind it, in all looks; darken the picture, not the text, where it fails.
- **Speed:** draw at no more than 2 pixels per point and 30 pictures a second at rest (full speed while swiping). Pause when hidden or in the background, as today. While held, the drift stops and only the glow under the finger moves. Look the chart up once per pixel, not once per range.
- **If the shader can't start on a phone:** a plain gradient in the look's colours, with every number still there.
- **Short phones:** positions scale by `yScale`, as today.
- **Share image:** the finale picture, still, in the same look, with the words in the sky above the ridges.
- **Screen readers:** nothing changes; spoken labels already carry every number.

## Left to the builder

Noise constants, how the uniforms are packed (no arrays: the native bridge rejects them), and test layout. Files: `lib/terrain/{shader,fields}.ts` and
`components/endCredits/terrain/*`. Remove what this makes unused: the globe, ring and heartbeat code, `hoursPerRing`, and the SVG profile.

## Checks

- Tests: every chart point lands on its number; summits sit on their labels; wider means more; short lists, no data, worst-case data; Reduce Motion; hold on Your day; the gradient fallback.
- Browser: all ten cards in three looks at 360×640, 390×844 and 430×932; text contrast measured from the pixels; swipe and hold.
- **Only a phone can show** the real smoothness, heat and first-open time on iOS and Android.

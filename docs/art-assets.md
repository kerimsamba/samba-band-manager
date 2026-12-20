# Generated scenery assets

Created on 2026-09-27 using the built-in imagegen tool (no fallback API/CLI). These are original, static scenery illustrations derived from the approved Samba Social GUI concept style. All functional labels, controls, resources, musicians and crowd feedback belong to the application rather than the images.

| Runtime file | Pixels | Encoded bytes | Role |
| --- | --- | --- | --- |
| `public/art/band-hq.webp` | 1448 × 1086 (4:3) | 565,708 | Interactive HQ map behind real HTML building buttons |
| `public/art/gig-park.webp` | 1672 × 941 (approximately 16:9) | 484,052 | Empty park behind the game-rendered live stage and performers |

The original PNGs are preserved in the generator output folder. Runtime files were converted to WebP at their original pixel dimensions using Pillow's WebP encoder, quality 79 for HQ and quality 84 for the park, method 6. There was no cropping, resizing, compositing or scene editing outside imagegen. Both WebP files were decoded and visually inspected after encoding.

## Composition and integration

The HQ artwork contains four separate landmarks: rehearsal hall at approximately 50% x / 27% y, clubhouse at 24% x / 49% y, kit shed at 80% x / 53% y, and blank gig noticeboard at 75% x / 79% y. Positions describe visual building centers, not mandatory button anchors. Keep the 4:3 image geometry when aligning controls; cropping will shift these positions. The blank noticeboard papers intentionally contain no gig text, so the application can display the current game state.

The park has an open stone plaza through the center and lower half, with the skyline and vegetation behind it. It contains no people or stage equipment. Use the application stage, roster and crowd visualization over the image so the scene remains tied to the current gig.

These assets are decorative. Their text alternatives should not duplicate interactive building names or game status already presented in HTML. Do not use the illustrated van, decorative drums, skyline or building size as a game-state indicator.

## Provenance

Style references, viewed before generation and preserved:

- HQ concept: `/Users/kerimsangrar/.codex/generated_images/01a0e411-2c51-7bc3-87d2-fc66dc9a963e/exec-98800110-0986-4b2b-a1c8-da7b371a04c2.png`
- Live-gig concept: `/Users/kerimsangrar/.codex/generated_images/01a0e411-2c51-7bc3-87d2-fc66dc9a963e/exec-6f1f152c-ee8d-46d7-9def-616e555d0cba.png`

Generated originals, preserved:

- HQ: `/Users/kerimsangrar/.codex/generated_images/01a0e41d-3f81-7f10-a704-f8f35236f42d/exec-197d2be5-6c1f-4b8a-b26d-a820bb84eed0.png`
- Park: `/Users/kerimsangrar/.codex/generated_images/01a0e41d-3f81-7f10-a704-f8f35236f42d/exec-373e862f-36d0-4cc4-aacb-206ecc605d08.png`

These absolute paths document this generation session only. The application depends solely on the checked-in `public/art` files.

## Final HQ generation prompt

```text
Use case: stylized-concept
Asset type: production web-game scenery background, landscape 4:3, 1536x1152.
Create an original isometric miniature community samba band headquarters in Glasgow, Scotland. The image supplied is only a reference for painterly tactile materials, warm stone architecture, lush plants and welcoming mood. Strip away ALL of the reference user interface and typography. This is pure scenery.
Composition is a readable RTS game map viewed at a high isometric three-quarter angle. Four clear landmarks arranged with open cobbled paths separating them, each occupying its own region:
- Large sandstone rehearsal hall with charcoal slate roof and open forest-green double doors, centered horizontally at x50%, y27% of the image. Its facade shows a few samba drums inside.
- Smaller sandstone clubhouse with slate roof, cozy lit windows and wooden picnic table, centered x22%, y55%.
- Small wooden kit shed with wide open doors showing stored drums, centered x79%, y55%.
- Small freestanding dark wooden gig noticeboard containing plain pale paper sheets with NO writing or drawings, centered x73%, y83%.
A small plain cream-and-forest-green van sits at x20%,y83%. Empty central cobbled courtyard, grass edges, flower pots, mature trees around outer frame, modest green and golden bunting. Everything legible at mobile size, buildings distinct silhouettes. Landmark positions are important: leave clean space around them so separate HTML controls can be placed over the real image later.
Style: richly detailed original RTS storybook diorama, realistic miniature textures and painterly edges, warm late-afternoon golden sunlight, sandstone tan, charcoal slate, deep forest green, muted brass/gold accents. Whole map fills canvas edge-to-edge, no blank border. Consistent high isometric viewpoint with no horizon.
ABSOLUTE CONSTRAINTS: No people, no crowd, no animals. No text whatsoever, no signs with writing, no logos, no lettering, no numerals, no labels, no HUD, no controls, no buttons, no UI frames, no title, no icons, no selection rings. No copied interface. Do not show the reference UI. Only original background scenery. Opaque background.
```

## Final park generation prompt

```text
Use case: stylized-concept
Asset type: production web-game scenery backdrop, wide landscape 16:9, 1536x864.
Create an original empty Scottish park concert location. The supplied image is ONLY a style reference for warm painterly miniature textures, Glasgow architecture, rich trees and community celebration. Remove its entire interface, remove all people, remove the stage and all equipment; create this as purely empty scenery.
Composition: wide open setting seen at gently elevated three-quarter view. Distant Glasgow-like sandstone civic skyline and bridge, a glint of river, lush Scottish park trees and gardens across the TOP THIRD. Green-and-gold bunting strung high across trees. Soft warm sunset light. Outer edges framed by low flowering planters and greenery. Lower TWO THIRDS and middle of image are spacious and almost empty: simple gently textured level warm stone plaza blending into short grass, allowing a separate game-rendered stage with musicians to be overlaid there. The central area must remain visually quiet and open. Background buildings much smaller and far away. Park feels intimate, welcoming, beautifully cared for.
Style: richly illustrated tactile miniature RTS world with realistic stone, leaves and timber but painterly edges, consistent with the reference scene. Forest green, sandstone beige, mellow gold, brass-like warm light, subtle sky blue.
ABSOLUTE CONSTRAINTS: Scenery ONLY. No people anywhere, no musicians, no audience, no human silhouettes, no animals. No stage, no platform, no musical instruments, no microphones, no speakers, no cables, no screens, no tent, no equipment. No text of any kind, no labels, no letters, no numerals, no sign-writing, no logos, no HUD or interface, no icons, no buttons, no frames, no selection rings. Full edge-to-edge 16:9 scenery. Opaque background.
```

## Clubhouse poster · 20 December 2026

The built-in imagegen tool generated the original parade illustration. The runtime JPEG is `public/art/parade.jpg`, encoded by FFmpeg at the original dimensions. The title, venue, fee, actions and requests are HTML. On portrait screens the artwork sits above the listing.

### Prompt

A panoramic 2.4:1 wide illustration for a vintage Brazilian samba batucada gig poster. Full bleed artwork ONLY, no text, absolutely no lettering, no graphics overlays, no margins or border. Striking hand-cut linocut and distressed screen print on dark bottle green paper. Limited saturated spot inks of deep near-black forest green #07382f, sunny marigold yellow, vermilion-orange, sea green and warm ivory. Dramatic, joyous rhythmic diagonals, tactile grain, flat bold graphic shadows, expert stylised anatomy, beautiful cut-paper details. Compose for a web banner: the leftmost quarter should fade to solid dark bottle green with only scattered small dancing confetti and subtle dark leaves. Center to right, a large exuberant group of three distinct adult samba percussionists in motion, mid-shot at waist, playing drums in a street parade. Hero in center-right: a smiling Black woman with a large curly afro in a scarf headband, hoop earrings and a yellow sleeveless top, lifting a padded samba mallet over a large angled cylindrical strapped surdo bass drum visible in foreground. Alongside her a man with short beard in green shirt and a cream brimmed hat joyfully playing a snare, and another player with a tamborim. A huge flat yellow sun disc behind their heads, dark teal silhouettes of a Glasgow park skyline with gothic tower spires, dancing crowd, tropical foliage framing corners, festive small fluttering confetti shapes, dynamic marks. Keep heads inside frame with some breathing room above. Artisanal, iconic, high contrast like a collectible 1960s Brazilian record sleeve, not glossy, no gradients. No text.

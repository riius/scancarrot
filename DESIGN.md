# ScanCarrot design

Brand: ScanCarrot (scancarrot.com). Mascot and mark live in site/carrot.mjs: an original carrot whose eye is a QR finder pattern. The mark sits in the nav and favicon; the mascot appears beside the hero lede (idle sway, blink, hop on hover), in the footer and on the 404. Carrot orange #ff7a1a and leaf green #2bb365 are artwork colours only; the UI accent stays spot #ff4a1c.

## Brief
Subject: ScanCarrot, a QR generator for small businesses. Static codes free; dynamic codes sold once in packs (10 for $15, 50 for $49), never switched off.
Audience: owners of cafes, shops, agencies, realtors, event hosts. Not designers. On phones as often as laptops.
Job: get a code made in under a minute, then sell packs. Earn trust in "forever".
Scale of theatre: product landing page. No loader, no WebGL. Craft goes into type, layout, the proof sheet and one press moment.

## Concepts considered
| | Idea | Anchor | Signature | O/F/Fe/P |
|---|---|---|---|---|
| A. Material: the print proof | The site is a printer's proof sheet: every code sits on a trimmed sheet with crop marks, registration marks and a colour bar, ready to go to press once | QR codes exist to be printed; the finder "eye" is literally a registration-style target | the preview code is pressed onto the sheet by an ink roller sweep, and the colour bar reports its real inks | 4 / 5 / 5 / 2 |
| B. Formal: the module grid | Everything snaps to a QR module grid; headings are set on the grid | a QR is a grid of modules | sections assemble module by module | 3 / 4 / 3 / 3 |
| C. Name: "once" as a receipt | Pricing and promises read like a receipt that says recurring: $0.00 | the business model is pay once | the receipt prints on scroll | 3 / 4 / 4 / 3 |

Pick A: the most specific to what customers do with a code (print it), and it gives rules for layout (sheets, trim), motion (press), detail (crop marks, colour bar, plate numbers) and copy ("print once"). Steal from C for the pricing footnote: "Recurring charges: $0.00".

## Concept card
Idea:        Every code you make is a print proof, checked and ready to go to press once.
Metaphor:    a print shop's proof sheet: trim marks, registration targets, colour bars, plate labels.
Signature:   the press: the preview QR is inked onto its sheet by a roller sweep (clip-path + a spot-red roller line), and the colour bar under it lists the code's actual inks with hex values.
Emotion:     calm confidence, "this is ready for the printer".
Motion verb: press: elements arrive with a short downward press and settle; fills flood up like ink.
Screenshot:  the hero proof sheet: big code, crop marks at its corners, colour bar of its real inks, "Scans correctly" stamp.

## System
Palette
- ground  #f1f2f4  press-room grey, lets white sheets read as paper
- sheet   #ffffff  the paper
- ink     #111214  process black
- muted   #5d6169  secondary text, AA on ground and sheet
- line    #dfe1e5  hairlines, trim
- spot    #ff4a1c  spot red, the one accent: registration marks, roller, primary flood
- curtain #111214  dark bands (pricing best value, footer)

Type
- Schibsted Grotesk (Google, 400 to 800): a grotesk from a newspaper house; carries everything. Display 800, tracking -0.045em at 84px, -0.03em at 40px, leading 0.95.
- IBM Plex Mono (Google, 400/500): only for things a printer would read as data: short links, hex values, plate labels on sheets.
- Scale: 13 / 15 / 17 / 22 / clamp(30,3.4vw,44) / clamp(40,7vw,96).

Grid and rhythm: 12 columns, max 1280, gutter 20. Sections alternate: full-bleed hero sheet, statement type, illustrated sequence, index list, tags, two-column FAQ, dark footer.
Shape: sheets have 6px corners (paper is nearly square); controls and buttons are pills; nothing in between.
Motion: one ease cubic-bezier(.2,.7,.1,1); 180ms small, 420ms medium, 900ms the press. Stagger 40ms.

Interaction treatments (one per role)
- Primary buttons: ink flood, a fill rises from the bottom edge (::before translateY), text stays put.
- Nav links: a ruled line draws under the word.
- Sheets you can click (templates, industries): trim marks appear at the corners and the sheet presses 2px.
- Utility links: colour only.

Idle: the hero stays still on purpose (it is a working tool; motion there would distract while people type). The how-it-works plates keep a slow loop (scan line, destination swap). Decision recorded.

## Composition plan
```
HERO       [H1 two lines, 96px, left] [reg mark]           [promise list right, small]
           [controls sheet 7 col][ proof sheet 5 col: crop marks, code, colour bar, stamp, exports ]
STATEMENT  [ huge numerals: "$0 a month" | small comparison text ]  (type as image)
HOW        [ heading left / lede right ]  [ 4 plates in a press run strip, arrows between ]
INDEX      [ rows: industry name 40px | use | thumbnail sheet slides in on hover ]
PRICING    [ intro left ] [ two price tags + free row ], footnote "Recurring charges: $0.00"
FAQ        [ sticky heading left 4 col ] [ details list 8 col ]
PLEDGE     [ dark band: pledge headline + 3 commitments + link ]
FOOTER     [ giant wordmark "Print once." ] [ link columns: guides, company ]
```

## Genericness test
- A generic model lands on three equal feature cards: replaced by the statement numerals and the index list.
- Inter everywhere was the old default: replaced with Schibsted Grotesk + Plex Mono for data only.
- SaaS soft-shadow card kit: sheets now have crop marks, near-square corners and a paper shadow instead.

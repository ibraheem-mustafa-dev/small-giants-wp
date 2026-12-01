# Clone fault register: Mama's, Eye Care and Indus (1 December 2026)

This is my first reading, to be reconciled with Bean's own register (his is the main measure). Its fix order is not approved.

All three drafts have been cloned on local copies and compared with their drafts at desktop, tablet and phone widths. Indus is closest to its draft, Eye Care furthest. Almost every cause below was proven in the files, and the faults repeat across clients, so one fix usually mends several sites.

## What is broken for a visitor

| Client | What you would see |
|---|---|
| Indus | The trade application page says "This form isn't available right now" instead of the form |
| Indus | The statistic "1962" shows as "19620" |
| Indus | The About hero is plain navy (its graphic is missing); the history timeline is missing on tablet and phone |
| Indus | The blog page has no heading banner and no category filters; headings overprint on tablet |
| Eye Care | "Start with a shape" is six black squares in a column |
| Eye Care | Product cards lose the was-price and "Save" badge; product page loses picture colour swatches and "Add my prescription" |
| Eye Care | Step numbers are white on cream; the footer Instagram icon is a blank square |
| Mama's | "Build your Zookie" shows the old step-by-step flow; home FAQs are narrow centred pills; form fields have double borders |

## Fix order

Sizes are rough and assume no surprises.

| Step | What gets fixed | Clients | Size |
|---|---|---|---|
| 1 | **Missing or wrong content:** the dead trade form, "19620", the hero graphic, the old Zookie flow, the tablet header overlap | Indus, Eye Care, Mama's | 3 hours |
| 2 | **Layout that is wrong everywhere:** headings centred that should be left, lost spacing between sections, styles the cloner writes that never take effect | All three | 4 hours |
| 3 | **Wrapper settings the cloner cannot see** (gaps, padding, columns): stacked tiles, single-column footers and lists | Eye Care, Indus | 3 hours |
| 4 | **Block bugs that hit any site, cloned or not:** invisible numbers, blank Instagram icon, "Help" always looking selected, indented accordion answers | Any site | 2 hours |
| 5 | **Values read from or written to the wrong box:** FAQ pills, double borders, repeated cards coming out differently | All three | 3 hours |
| 6 | **Settings that exist but nothing fills, and shop styling read then thrown away:** product cards, product page, review widget, footer links | All three | 1 day |
| 7 | **Page types that drop sections:** the blog page, the Indus timeline's counter and bar, the form field layout | Indus | half a day |

Cloner reliability, done alongside step 1: two pages processed at once can break each other (stopped one Indus page), one Eye Care menu crashes the cloner because its button is a real link, and two of its "dropped value" lists report false losses.

## What the dropped-value lists showed

The cloner recorded 22,935 values it could not write. At most 2,292 of them would be visible (Indus 1,301, Eye Care 597, Mama's 394); the rest are false alarms or hover and animation detail. Most of the visible ones belong to steps 2, 3 and 6.

## Not faults

- Eye Care's missing star ratings and photo thumbnails: those products have no reviews or gallery photos.
- "Glasses SOON": removed on purpose (your ruling of 9 October).
- Logo placeholder boxes and the Sanam picture on Indus: the artwork does not exist.
- Indus brand logos wrapping onto two rows: my screenshots had animation switched off.
- The earlier "empty" Fatima section, blank product photos, Mama's missing headline photo: all my screenshot tool, now fixed.

## Detail behind each cause

In this folder: `diag-indus-faults.md` (ends with the table ranking all three clients), `diag-ec-faults.md`, `diag-visible-faults.md` (Mama's), `diag-dropped-rows.md`. All screenshots: `E:\sgs-tmp\tmp-review\pairs-ec\`, `pairs-in\` and `r5\`.

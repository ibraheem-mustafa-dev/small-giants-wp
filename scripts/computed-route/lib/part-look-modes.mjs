// The content and mode settings of a block that choose what a part shows (template-rework Task 4, product page and shop listing): whether a
// card draws option pickers, what its button says, whether the add button shows its price. They have no CSS property, so the look pairing
// cannot place them; `data/part-look-modes.json` bridges each to what the draft draws, as rules over the located parts:
//   whenFound / whenAbsent  a part (named in the block's locators) the draft draws, or does not draw, at any width (whenAbsent may
//                           list several parts, all of which must be absent)
//   neighbours              parts that must be found, so an absence is never read from a failed read
//   unsure                  with whenAbsent: looser parts that find an element of the same kind the strict locator cannot place (a
//                           view link drawn as a button, a quantity select); one found leaves the setting unwritten as a gap row
//   whenRepeats             the draft draws two or more copies of the part at the widest width that draws it (a line under more than one
//                           option card, where the block's default draws it under one)
//   whenBelow               { part, of, width }: at that width the first drawn copy of `part` sits beneath the first drawn copy of `of`
//                           (it starts where `of` ends); either undrawn, or any other place, writes nothing. With `stacked` { part, of } (a
//                           from.stackBelow pair), the width is the widest one under that pair's stacking width where both are drawn
//                           (a draft may fold the part away on a phone and show the card on a tablet); no stacking width keeps `width`
//   whenAbove               { part, of, width, without }: at that width every drawn copy of `part` sits above the first drawn `of`,
//                           and no copy of `without` is drawn (a folded bar in place of the card, not beside it)
//   whenSameBox             { part, of }: at every width that draws both, the first drawn copy of `part` is the very element the first drawn
//                           copy of `of` is (the delivery options in the address box)
//   whenStyle               { part, style, equals }: every copy of the part the draft draws reads `equals` for that page reading
//                           (`label:above`: the label's words sit above its field)
//   from.catalogueTerm      { part, pick }: the part's words name one term of the catalogue's attributes (`terms`: { taxonomy, slug, name }); `pick`
//                           is the key written (`taxonomy` or `slug`); two terms with those words, or none, is a gap
//   from.product            { part }: the id of the site product the part's words name (`products`: the site's products [ { id, title, type, purchasable,
//                           path } ] or a function that reads them, called only when a rule asks; lib/site-build-cart-content.mjs::
//                           nameFromWords and productFor, so the button "Add a Taster Trio · £5" names "Taster Trio"); the site's products
//                           unread, two products with the name, or none, is a gap
//   from.picture            { part }: the attachment of the file the located <img> draws (`pictures( src )` -> { hit: { id, url } } | { reason },
//                           lib/skeleton-carried.mjs::pictureOf) as a Source (lib/media/write.mjs::itemSource); a picture with no uploaded file,
//                           or a run with no resolver, is a gap
//   from.width              { part, in }: the part's drawn width per device ({ desktop, tablet, mobile } of lengths, a tier only where it differs from
//                           the tier above it), read at 1440, 768 and 375; undrawn at the widest width writes nothing. `in` names the row
//                           that holds it: a width that fills that row is written as its share of it (shareOfRow), else in px. A list of
//                           parts is tried in order at each width (the frame round two panels, else the box that holds the one drawn)
//   from.text.priceToken    with from.text: the amount in the words is put back as this token (an add button's "£5" as "{price}"), words with no
//                           amount kept as they are
//   whenSettingWritten      a setting (or several, any one) this rule table wrote earlier in the same run: the setting only has a meaning beside it
//                           (a button's label where the product it adds is known)
//   from.declared          { part, property }: the length the draft's own code states for the property on the part (`max-width:640px` on a
//                           form), as the desktop tier, plus a tier at a width only where the draft states another; a part that states
//                           none (or a viewport cap) at the widest width writes nothing
//   from.hoverScale         { part }: every copy of the part has a draft hover that scales it (`hovers`: hoverScalesOf( intake records )),
//                           all by the same factor: the factor as a percent (1.25 is 125); a copy with no such hover writes nothing
//   from.separator          with from.text: the mark between the words and the amount after them ("·" in "Add to basket · £21.50");
//                           words with none write nothing
//   from.text               the part's own words (all instances must agree), from.look the part's computed value of a property
//   from.differs            parts whose words differ from one copy to the next (a per-product badge, note or button), or that
//                           some cards draw and others do not (`from.cards`: the part every card has once): `value` is written
//                           when any of them does, nothing when every copy says the same
//   from.aspect             a part's width to height at the widest width, every copy agreeing (a picture's shape: `W / H`,
//                           a near-simple ratio as itself), written as the desktop tier of a tier object
//   from.sides              { top, bottom, left, right }, each { part, property }: a box setting whose sides the draft draws as the pixel
//                           length of one property of one part (the space above a rule drawn as the price row's bottom border is that
//                           row's bottom padding; the space beneath it is the next line's top margin); every copy of a part agreeing, a
//                           side with no value is left out, none readable writes nothing, and a copy that disagrees is a gap. A side may list several
//                           { part, property } sources to add up (a card's row gap and a row's own top margin); the first must read
//   from.axisOf             { part, row, label }: the catalogue's product attribute (`axes`: [ { taxonomy, label } ]) whose label is the
//                           words of the `label` part inside the same `row` part as `part` (the "Size" row holding the size-guide link);
//                           its taxonomy is written; none or two attributes with that label is a gap
//   from.opens              { part, kind }: the address `#<slug>` of the one surface of that kind (a modal) the page map's row of this
//                           surface says its controls open (`opens`), written while the draft draws `part`; two or none is a gap
//   from.pricePrefix        a price part whose words put a word before the amount on some copy ("from £9.50"): true, else false
//   from.minus              with from.text: a part inside it whose words are cut from the end (the count after a heading's words)
//   from.amount             with from.text: true takes only words holding an amount and writes the amount as `%s` ("Add %s more
//                           for free delivery"), false only words holding none; a part whose words do not fit is not written
//                           The side the read did not show is taken from the draft's own condition (`wordings`, lib/draft-wordings.mjs).
//   from.ratio              [ total part, share part ]: the whole number of shares the total is, within 2% (the number of payments
//                           an instalments line splits the subtotal into), from their amounts
//   from.prefix             a part whose every copy reads the same characters before a number ("MM-1031", "MM-1012"): those characters
//   from.words              { part, tokens }: the part's first words, each token part's words found in them as whole words put back
//                           as {token}, in the order the rule lists them
//                           ("Order MM-1031" with { order: "order-number" } is "Order {order}"); words still holding a number or an
//                           amount are a gap. With `needsToken`, words holding no token write nothing
//   siteOption              { option, key }: the value is the key of a site-wide option (the order number prefix), written to the site
//                           options Fill's run holds (lib/fill-part-look-modes.mjs::siteOptionsOf), never to a setting of the block
//   from.nameCase           { part, names }: 'lowercase' where the part's words hold every found name in lower case and the name's
//                           own part writes it with a capital
//   from.noMark             { part, mark }: no copy of the part carries that character in its words at any width (labels with no asterisk):
//                           `value`, else nothing
//   from.sameRow            parts that share a row (their tops within 2px) at the widest width: `value`, else nothing
//   from.line               a part marked by a line on one edge (an inset box-shadow offset on one axis): `value`, else nothing
//   from.ownMargins         { part }: the part the draft draws as a plain block (neither flex nor grid) at every width: its lines are spaced by
//                           margins of their own, so `value` (a zero gap) is written; a flex or grid part is read by the gap pairing instead
//   from.corner             { part, within }: the corner of the `within` box (`top-left`, `top-right`, `bottom-left`, `bottom-right`) the part's
//                           centre sits in, read at every width the part is drawn inside it; a centre not near a corner, or copies that
//                           disagree, is a gap
//   from.tilt, from.inset, from.shift, from.hoverStill, from.spaceAbove, from.ownPadding, from.stickyBelow, from.equalRow, from.stripAcross, from.columns
//                           the part's turn, its distance from an edge or from the part above, its move at rest or on hover, how far below a pinned header it
//                           pins, how many equal copies make its one row, and its grid's columns
//                           (lib/part-look-place-reads.mjs; `shifts`: hoverShiftsOf( intake records ))
//   from.fills              { part, against }: the part as wide (within 1px) as the widest of `against`: `value`, else nothing
//   from.sameLook           { part, other: { surface, part }, props }: the part shares those computed values with a part another surface
//                           of the same run read (`others`, the surface's reads), or with no `surface` another part of this one: `value`, else
//                           nothing; that surface unread is a gap
//   from.paint              { part, box, bare, borderOnly }: the part's own paint. A border on any side or a fill makes it a box (`box`), the
//                           bare word is `bare`; every copy must agree, an unreadable fill writes nothing (an underlined link with a
//                           border is a box). `borderOnly` counts a box only when a border draws it: a fill with no border writes nothing
//   from.arranged           { parts: [a, b], row, column }: where two parts sit at each width they are both drawn: side by side (their
//                           boxes share a row, no overlap across) is `row`, one below the other is `column`; boxes that cross, or a
//                           width that disagrees with another, write nothing
//   from.placed             { part, of: [parts], within, right, below }: where each copy of `part` sits against the first of `of` that is
//                           drawn, inside the same `within` box (the line): at the right of it on its own row is `right`, beneath it is
//                           `below` (a rule giving no `below` value writes nothing for it); a copy whose line draws none of `of` is no
//                           evidence; anything else writes nothing. `widest: true` reads only the widest width that draws the part (a
//                           link the draft sets at the right of a line at a desktop width and lets wrap beneath it on a phone is the right
//                           place: the narrow wrap is the block's to draw), where every width is read otherwise and one that disagrees
//                           is a gap
//                           `rightEnd` with `endOf` is the value where the copy, at the right of the reference, ends within 2px of the right edge
//                           of the `endOf` copies in the same `within` box (a link pushed to the far end of the button's row)
//   from.scrollRow          a part: the per-device 'wrap' / 'nowrap' of whether it is one flex row that scrolls sideways, each tier
//                           written only where it differs from the tier above; nothing where it never is
//   from.tiers              a part the draft draws at some widths and not at others (a description shown on desktop and tablet, hidden on a
//                           phone): the per-device { desktop, tablet, mobile } of 'on' and 'off', each tier written only where it differs
//                           from the tier above (the first always), each width read with the rule's neighbours found at that width; every
//                           width alike writes nothing (the plain show switch says it)
//   from.stackBelow         { part, of }: the narrowest viewport width at which the draft draws `part` beside `of`, read by resizing the
//                           draft (lib/part-look-run.mjs::stackWidth), written as a px length (the checkout's stacking width); a draft
//                           that never draws them side by side, or always does, writes nothing;
//                           a part it was not found to draw is reported
//   whenLargest             { part, over }: the number the first copy of `part` holds is larger than every number the copies of `over` hold
//                           (the "all" chip's count against the other chips'); no number on either side writes nothing
//   value                   the literal to write when the condition holds
//   reason                  a rule with no condition above writes `value` on every surface of the block; `reason` is its evidence
//                           (a clone never offers a feature its shop lacks)
// A rule whose setting the framework database does not hold for the block, whose instances disagree, or whose evidence is missing
// is a gap row with the draft's evidence, never a guess. Pure: reads and database rows in, writes and gaps out.
import { copiesWidth } from './per-width.mjs';
import { placeKindOf, placeRead } from './part-look-place-reads.mjs';
import { WIDTHS, primitive } from './fill-part-look.mjs';
import { slugify } from './catalogue-read.mjs';
import { parseColour } from './normalise.mjs';
import { nameFromWords, productFor } from './site-build-cart-content.mjs';
import { itemSource } from './media/write.mjs';
import { HOLE, siblingWordings } from './draft-wordings.mjs';

const AMOUNT = /\s*[·•|–-]?\s*[£$€]\s?\d[\d.,]*|\s*\d[\d.,]*\s?[£$€]/;
// Where `words` stand in `text` as whole words, so a token never cuts a longer one ("Jar" is not in "Jars").
const wordsIn = ( text, words ) => new RegExp( `(?<![\\p{L}\\p{N}])${ words.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }(?![\\p{L}\\p{N}])`, 'iu' ).exec( text );
const has = ( reads, part ) => WIDTHS.some( ( w ) => ( reads[ part ]?.[ w ] || [] ).length );
const AMOUNT_IN = /[£$€]\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?[£$€]/;
// Every amount of a text, its pence (two digits after a point or comma) captured whichever side the sign is on.
const AMOUNTS = /[£$€]\s?\d+(?:[,.]\d{3})*([.,]\d{2})?(?!\d)|\d+(?:[,.]\d{3})*([.,]\d{2})?\s?[£$€]/g;
const amountOf = ( text ) => {
	const m = AMOUNT_IN.exec( String( text || '' ) );
	return m ? parseFloat( m[ 0 ].replace( /[^\d.]/g, '' ) ) : null;
};
const instances = ( reads, part ) => reads[ part ]?.[ 1440 ] || WIDTHS.map( ( w ) => reads[ part ]?.[ w ] ).find( ( l ) => l?.length ) || [];

// Words without the glyphs that open or close them ("← All orders" is "All orders"), for matching words against the catalogue's.
export const bareOf = ( text ) => String( text ?? '' ).replace( /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '' );
const AMOUNT_ANY =/[£$€]\s?\d|\d\s?[£$€]/;
// Whether a computed box-shadow is one line on one edge: inset, no blur or spread, offset on one axis only.
export function isLine( shadow ) {
	const s = String( shadow || '' );
	if ( ! /\binset\b/.test( s ) || s.includes( '),' ) ) {
		return false;
	}
	const n = ( s.replace( /rgba?\([^)]*\)/g, '' ).match( /-?[\d.]+px/g ) || [] ).map( parseFloat );
	return n.length >= 2 && ( 0 === n[ 0 ] ) !== ( 0 === n[ 1 ] ) && ! n.slice( 2 ).some( ( v ) => v !== 0 );
}

const PREFIXED =/^[^£$€\d]*[A-Za-z][^£$€\d]*[£$€]\s?\d/;
const SIMPLE = [ [ 1, 1 ], [ 4, 3 ], [ 3, 4 ], [ 3, 2 ], [ 2, 3 ], [ 16, 9 ], [ 9, 16 ], [ 4, 5 ], [ 5, 4 ], [ 2, 1 ], [ 1, 2 ] ];
// The shape the copies of a part share (`W / H`), or null when they differ by more than 2% or have no size.
export function aspectOf( list ) {
	const rs = ( list || [] ).map( ( i ) => ( i.box?.w > 0 && i.box?.h > 0 ? i.box.w / i.box.h : null ) );
	if ( ! rs.length || rs.some( ( r ) => null === r ) || Math.max( ...rs ) / Math.min( ...rs ) > 1.02 ) {
		return null;
	}
	const r = rs[ 0 ];
	const near = SIMPLE.find( ( [ w, h ] ) => Math.abs( r / ( w / h ) - 1 ) <= 0.02 );
	return near ? `${ near[ 0 ] } / ${ near[ 1 ] }` : `${ Math.round( list[ 0 ].box.w ) } / ${ Math.round( list[ 0 ].box.h ) }`;
}

// Whether a read's styles draw a box (a visible border on any side, or a fill) or a bare word; null when the fill cannot be read.
// Whether any side of a box draws a border (a width above 0 and a style that is not none or hidden).
const bordered = ( styles ) => [ 'top', 'right', 'bottom', 'left' ].some( ( s ) => parseFloat( styles?.[ `border-${ s }-width` ] ) > 0 && ! /^(none|hidden)$/.test( String( styles?.[ `border-${ s }-style` ] ?? 'none' ) ) );

export function paintOf( styles ) {
	if ( bordered( styles ) ) {
		return 'box';
	}
	const fill = String( styles?.[ 'background-color' ] ?? '' ).trim();
	if ( ! fill || 'transparent' === fill ) {
		return fill ? 'bare' : null;
	}
	const c = parseColour( fill );
	return c ? ( c.a > 0 ? 'box' : 'bare' ) : null;
}

// The width of a part that fills its row, as a share of it: '100%' alone on its line, the row less the gaps in equal shares beside its
// copies (`calc((100% - 1px) / 2)`), null where the line it opens does not fill the row's content box.
export function shareOfRow( list, holder ) {
	if ( ! holder ) {
		return null;
	}
	const s = holder.styles || {};
	const inner = holder.box.w - [ 'padding-left', 'padding-right', 'border-left-width', 'border-right-width' ].reduce( ( sum, p ) => sum + ( parseFloat( s[ p ] ) || 0 ), 0 );
	const top = list[ 0 ].box;
	const line = list.filter( ( i ) => i.box.y < top.y + top.h && top.y < i.box.y + i.box.h ).sort( ( a, b ) => a.box.x - b.box.x );
	const gaps = line.slice( 1 ).map( ( i, n ) => i.box.x - line[ n ].box.x - line[ n ].box.w );
	const used = line.reduce( ( sum, i ) => sum + i.box.w, 0 ) + gaps.reduce( ( sum, g ) => sum + g, 0 );
	if ( Math.abs( used - inner ) > 1.5 || line.some( ( i ) => Math.abs( i.box.w - top.w ) > 1.5 ) ) {
		return null;
	}
	if ( 1 === line.length ) {
		return '100%';
	}
	const gap = Math.round( gaps.reduce( ( sum, g ) => sum + g, 0 ) * 10 ) / 10;
	return `calc(${ gap ? `(100% - ${ gap }px)` : '100%' } / ${ line.length })`;
}

// The boxes this reads place by: drawn (a size) and with a position (a read from before the position was kept has none).
const drawn = ( i ) => i?.box && i.box.w > 0 && i.box.h > 0 && Number.isFinite( i.box.x ) && Number.isFinite( i.box.y );
// Where box b sits against box a: 'right' or 'left' (they share a row, overlapping by half the smaller height or more, with b clear of a
// across), 'below' (b starts where a ends), or null (they cross, or b is above a).
export function placeOf( a, b ) {
	const overlap = Math.min( a.y + a.h, b.y + b.h ) - Math.max( a.y, b.y );
	if ( overlap >= Math.min( a.h, b.h ) / 2 ) {
		if ( b.x >= a.x + a.w - 1 ) {
			return 'right';
		}
		return a.x >= b.x + b.w - 1 ? 'left' : null;
	}
	return b.y >= a.y + a.h - 1 ? 'below' : null;
}

// The label of a button without the amount it carries ("Add to basket · £21.50" is "Add to basket").
export const labelOf = ( text ) => String( text ).replace( AMOUNT, '' ).replace( /[\s·•|—–-]+$/, '' ).trim();
// The mark a button draws between its words and the amount after them, or ''.
export const separatorOf = ( text ) => /\S\s*([·•|—–/-])\s*(?:[£$€]\s?\d|\d[\d.,]*\s?[£$€])/.exec( String( text ) )?.[ 1 ] ?? '';

// The terms of a catalogue's attribute facets as WooCommerce holds them (lib/site-build-catalogue-php.mjs makes the taxonomy `pa_` + the
// facet's slug and the term's slug from its name): [ { taxonomy, slug, name } ]. evaluateModes' `terms`.
export const attributeTerms = ( catalogue ) => ( catalogue?.facets || [] ).flatMap( ( f ) => ( f.terms || [] ).map( ( t ) => ( { taxonomy: `pa_${ f.slug }`, slug: slugify( t.name ), name: String( t.name ) } ) ) );

// The variation attributes of a catalogue's products as WooCommerce holds them (lib/site-build-catalogue-php.mjs makes the taxonomy
// `wc_attribute_taxonomy_name` of the attribute's slug, `pa_` + slug): [ { taxonomy, label } ], one per slug. evaluateModes' `axes`.
export const attributeAxes = ( catalogue ) => [ ...new Map( ( catalogue?.products || [] ).flatMap( ( p ) => p.attributes || [] ).filter( ( a ) => a?.slug && a?.label ).map( ( a ) => [ a.slug, { taxonomy: `pa_${ a.slug }`, label: String( a.label ) } ] ) ).values() ];

// The attribute a basket line's name carries after its product's name ("Zookies · 20 pack" carries the pack size 20):
// { taxonomy, format } with `format` the name's wording (`{name} · {value} pack`), or null where the name carries none, or
// carries two.
const escapeRegExp = ( s ) => String( s ).replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
export function attributeInName( products, name ) {
	const found = new Map();
	for ( const p of products || [] ) {
		const rest = p?.name && name.startsWith( p.name ) ? name.slice( p.name.length ) : '';
		const sep = /^(\s*[·•|–—-]\s*|,\s*|\s*\(\s*|\s+)/u.exec( rest )?.[ 0 ];
		if ( ! sep ) {
			continue;
		}
		for ( const a of p.attributes || [] ) {
			for ( const o of a.options || [] ) {
				const m = new RegExp( `^(.*?)(?<![\\p{L}\\p{N}])${ escapeRegExp( o.term ) }(?![\\p{L}\\p{N}])(.*)$`, 'iu' ).exec( rest.slice( sep.length ) );
				if ( m && a.slug ) {
					const hit = { taxonomy: `pa_${ a.slug }`, format: `{name}${ sep }${ m[ 1 ] }{value}${ m[ 2 ] }` };
					found.set( `${ hit.taxonomy }|${ hit.format }`, hit );
				}
			}
		}
	}
	return 1 === found.size ? [ ...found.values() ][ 0 ] : null;
}

// The grow a draft element has on hover: its css-transition records that move `transform` to `scale(n)` on hover, as a map
// `<component>|<template number>` -> n (a record naming several template elements counts for each). evaluateModes' `hovers`.
export function hoverScalesOf( records ) {
	const out = new Map();
	for ( const r of records || [] ) {
		if ( 'css-transition' !== r.mechanism || 'hover' !== r.trigger?.type ) {
			continue;
		}
		const to = ( r.properties || [] ).find( ( p ) => 'transform' === p.property )?.to;
		const scale = /^scale\(\s*(\d*\.?\d+)\s*\)$/.exec( String( to ?? '' ) )?.[ 1 ];
		for ( const tpl of [ r.element?.template_tpl_id ].flat().filter( ( v ) => null !== v && undefined !== v ) ) {
			scale && out.set( `${ r.element.dc }|${ tpl }`, Number( scale ) );
		}
	}
	return out;
}

export function evaluateModes( { block, rules, rows, reads, others = null, written = null, stacks = null, terms = null, hovers = null, axes = null, opens = null, products = null, pictures = null, shifts = null, wordings = [], catalogueProducts = null } ) {
	const out = { writes: [], gaps: [], settings: {} };
	const known = new Set( rows.map( ( r ) => r.attr_name ) );
	for ( const rule of rules || [] ) {
		const gap = ( what, evidence ) => out.gaps.push( { block, setting: rule.setting, what, evidence } );
		// A rule with a `siteOption` sets one key of a site-wide option, so it needs no setting of the block.
		if ( ! rule.siteOption && ! known.has( rule.setting ) ) {
			gap( 'the framework database holds no such setting for this block', rule.note || null );
			continue;
		}
		if ( rule.gap ) {
			if ( rule.whenFound && ! has( reads, rule.whenFound ) ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			const list = instances( reads, rule.evidencePart || rule.whenFound || '' ).map( ( i ) => i.text );
			gap( rule.gap, list.length ? `the draft's ${ rule.evidencePart || rule.whenFound } texts: ${ JSON.stringify( list ) }` : 'the draft draws no such part' );
			continue;
		}
		const neighbours = rule.neighbours || [];
		if ( neighbours.some( ( n ) => ! has( reads, n ) ) ) {
			out.settings[ rule.setting ] = { code: 'neighboursNotFound' };
			continue;
		}
		if ( rule.whenLargest ) {
			const numberOf = ( i ) => {
				const m = /\d+/.exec( String( i?.text || '' ) );
				return m ? Number( m[ 0 ] ) : null;
			};
			const mine = numberOf( instances( reads, rule.whenLargest.part )[ 0 ] );
			const theirs = instances( reads, rule.whenLargest.over ).map( numberOf ).filter( ( n ) => null !== n );
			if ( null === mine || ! theirs.length || theirs.some( ( n ) => n >= mine ) ) {
				out.settings[ rule.setting ] = { code: 'notLargest' };
				continue;
			}
		}
		if ( rule.whenFound && ! has( reads, rule.whenFound ) ) {
			out.settings[ rule.setting ] = { code: 'notDrawn' };
			continue;
		}
		// A part the draft shows at every width (a summary heading WooCommerce hides on a small basket).
		if ( rule.whenDrawnEverywhere && ! WIDTHS.every( ( w ) => ( reads[ rule.whenDrawnEverywhere ]?.[ w ] || [] ).some( drawn ) ) ) {
			out.settings[ rule.setting ] = { code: has( reads, rule.whenDrawnEverywhere ) ? 'notEveryWidth' : 'notDrawn' };
			continue;
		}
		if ( rule.whenRepeats && instances( reads, rule.whenRepeats ).filter( drawn ).length < 2 ) {
			out.settings[ rule.setting ] = { code: has( reads, rule.whenRepeats ) ? 'notRepeated' : 'notDrawn' };
			continue;
		}
		let penceEvidence = '';
		// Sums that print a whole amount with its pence ("£5.00", never "£5"): the pennies a shop may drop from product prices.
		if ( rule.whenPence ) {
			const whole = [].concat( rule.whenPence ).flatMap( ( part ) => instances( reads, part ) ).flatMap( ( i ) => [ ...String( i.text || '' ).matchAll( AMOUNTS ) ] )
				.map( ( m ) => ( { words: m[ 0 ], pence: m[ 1 ] ?? m[ 2 ] ?? '' } ) ).filter( ( a ) => '' === a.pence || /^[.,]00$/.test( a.pence ) );
			if ( ! whole.length || whole.some( ( a ) => ! a.pence ) ) {
				out.settings[ rule.setting ] = { code: whole.length ? 'noPence' : 'noWholeAmount' };
				continue;
			}
			penceEvidence = `the draft's sums print a whole amount with its pence ${ JSON.stringify( whole[ 0 ].words ) }`;
		}
		// A part the draft draws beneath another at one width (the order summary under the Place order button on a phone): the first
		// drawn copy of each at that width, set against each other by their boxes. Either undrawn or any other place writes nothing.
		let belowEvidence = '';
		if ( rule.whenBelow ) {
			const { part, of, width, stacked } = rule.whenBelow;
			const under = stacked ? stacks?.[ `${ stacked.part }|${ stacked.of }` ] : null;
			const widths = under ? [ ...WIDTHS ].sort( ( a, b ) => b - a ).filter( ( w ) => w < under ) : [ width ];
			const first = ( name, w ) => ( reads[ name ]?.[ w ] || [] ).find( drawn );
			const at = widths.find( ( w ) => first( part, w ) && first( of, w ) );
			const mine = at && first( part, at );
			const ref = at && first( of, at );
			if ( ! mine || ! ref ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( 'below' !== placeOf( ref.box, mine.box ) ) {
				out.settings[ rule.setting ] = { code: 'notBelow' };
				continue;
			}
			belowEvidence = `at ${ at }px the draft's ${ part } sits beneath its ${ of }`;
		}
		// A part the draft draws only above another at one width (the folded order summary over the checkout's first step on a phone).
		let aboveEvidence = '';
		if ( rule.whenAbove ) {
			const { part, of, width, without } = rule.whenAbove;
			const mine = ( reads[ part ]?.[ width ] || [] ).filter( drawn );
			const ref = ( reads[ of ]?.[ width ] || [] ).find( drawn );
			if ( ! mine.length || ! ref ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( mine.some( ( m ) => 'below' !== placeOf( m.box, ref.box ) ) ) {
				out.settings[ rule.setting ] = { code: 'notAbove' };
				continue;
			}
			if ( without && ( reads[ without ]?.[ width ] || [] ).some( drawn ) ) {
				out.settings[ rule.setting ] = { code: 'bothDrawn' };
				continue;
			}
			aboveEvidence = `at ${ width }px the draft's ${ part } sits only above its ${ of }`;
		}
		// Two parts the draft draws as one box (the delivery options inside the address box): the same element at every width.
		let sameEvidence = '';
		if ( rule.whenSameBox ) {
			const { part, of } = rule.whenSameBox;
			const first = ( name, w ) => ( reads[ name ]?.[ w ] || [] ).find( drawn );
			const pairs = WIDTHS.map( ( w ) => [ first( part, w ), first( of, w ) ] ).filter( ( [ a, b ] ) => a && b );
			if ( ! pairs.length || pairs.some( ( [ a, b ] ) => String( a.key ) !== String( b.key ) ) ) {
				out.settings[ rule.setting ] = { code: pairs.length ? 'twoBoxes' : 'notDrawn' };
				continue;
			}
			sameEvidence = `the draft's ${ part } and ${ of } are one box`;
		}
		// A switch that makes other settings paint (the chips' sgsChipPaintButtons for WooCommerce's chip colours) is on where the
		// look pairing writes one of them (`written`: the attribute names the pairing wrote).
		if ( rule.whenWritten && ! [].concat( rule.whenWritten ).some( ( a ) => written?.has( a ) ) ) {
			out.settings[ rule.setting ] = { code: 'notWritten' };
			continue;
		}
		if ( rule.whenSettingWritten && ! [].concat( rule.whenSettingWritten ).some( ( a ) => out.writes.some( ( w ) => w.attr === a ) ) ) {
			out.settings[ rule.setting ] = { code: 'notWritten' };
			continue;
		}
		// Two parts the draft draws side by side at one width (the first and last name boxes on a phone).
		let besideEvidence = '';
		if ( rule.whenBeside ) {
			const { part, of, width } = rule.whenBeside;
			const mine = ( reads[ part ]?.[ width ] || [] ).find( drawn );
			const ref = ( reads[ of ]?.[ width ] || [] ).find( drawn );
			if ( ! mine || ! ref ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( 'right' !== placeOf( ref.box, mine.box ) ) {
				out.settings[ rule.setting ] = { code: 'notBeside' };
				continue;
			}
			besideEvidence = `at ${ width }px the draft's ${ part } sits beside its ${ of }`;
		}
		if ( rule.whenStyle ) {
			const vals = WIDTHS.flatMap( ( w ) => ( reads[ rule.whenStyle.part ]?.[ w ] || [] ).map( ( i ) => String( i.styles?.[ rule.whenStyle.style ] ?? '' ) ) );
			if ( ! vals.length || vals.some( ( v ) => v !== rule.whenStyle.equals ) ) {
				// Two rules may offer one setting two values: the one that does not hold leaves the other's answer standing.
				'written' !== out.settings[ rule.setting ]?.code && ( out.settings[ rule.setting ] = { code: vals.length ? 'styleDiffers' : 'notDrawn' } );
				continue;
			}
		}
		if ( rule.whenAbsent && [].concat( rule.whenAbsent ).some( ( part ) => has( reads, part ) ) ) {
			out.settings[ rule.setting ] = { code: 'drawn' };
			continue;
		}
		const unsure = rule.whenAbsent ? [].concat( rule.unsure || [] ).filter( ( part ) => has( reads, part ) ) : [];
		if ( unsure.length ) {
			const list = unsure.flatMap( ( part ) => instances( reads, part ).map( ( i ) => `${ part } ${ JSON.stringify( i.text ?? '' ) }` ) );
			gap( `the draft draws no ${ [].concat( rule.whenAbsent ).join( ' or ' ) } the locator places, but it draws an element of that kind, so the switch is left unwritten`, list.join( '; ' ) );
			out.settings[ rule.setting ] = { code: 'unsure' };
			continue;
		}
		let value = rule.value;
		let evidence = rule.whenPence ? penceEvidence : rule.whenBelow ? belowEvidence : rule.whenBeside ? besideEvidence : rule.whenAbove ? aboveEvidence : rule.whenSameBox ? sameEvidence : rule.whenStyle ? `every ${ rule.whenStyle.part } of the draft reads ${ rule.whenStyle.style } ${ rule.whenStyle.equals }` : rule.whenAbsent ? `the draft draws no ${ [].concat( rule.whenAbsent ).join( ' or ' ) } at any width` : rule.whenDrawnEverywhere ? `the draft draws ${ rule.whenDrawnEverywhere } at every width` : rule.whenRepeats ? `the draft draws ${ rule.whenRepeats } more than once` : ( rule.whenFound ? `the draft draws ${ rule.whenFound }` : ( rule.reason || '' ) );
		if ( rule.from?.text ) {
			const cut = ( t ) => {
				const tail = rule.from.minus ? instances( reads, rule.from.minus ).map( ( i ) => String( i.text || '' ) ).find( ( x ) => x && String( t ).endsWith( x ) ) : null;
				return tail ? String( t ).slice( 0, -tail.length ).trim() : t;
			};
			let texts = [ ...new Set( instances( reads, rule.from.text ).map( ( i ) => cut( rule.from.separator ? separatorOf( i.text ) : rule.from.label ? labelOf( i.text ) : i.text ) ) ) ];
			rule.from.priceToken && ( texts = texts.map( ( t ) => t.replace( AMOUNT_IN, rule.from.priceToken ) ) );
			let unshown = false;
			if ( undefined !== rule.from.amount ) {
				const fits = ( t ) => ( AMOUNT_IN.test( t ) || t.includes( HOLE ) ) === rule.from.amount;
				// The read saw one side of the draft's choice; the other is read from the condition that makes it (lib/draft-wordings.mjs).
				if ( texts.length && ! texts.some( fits ) ) {
					const others = [ ...new Set( texts.flatMap( ( t ) => siblingWordings( wordings, t ) ).map( ( t ) => t.replace( /[£$€]\s?(?=%s)/g, '' ) ) ) ].filter( fits );
					unshown = others.length > 0;
					unshown && ( texts = others );
				}
				texts = texts.filter( fits ).map( ( t ) => ( rule.from.amount ? t.replace( AMOUNT_IN, HOLE ) : t ) );
				if ( ! texts.length ) {
					out.settings[ rule.setting ] = { code: rule.from.amount ? 'noAmount' : 'amount' };
					continue;
				}
			}
			// A button that draws no mark before its amount prints none, which is the setting's default.
			if ( rule.from.separator && texts.every( ( t ) => '' === t ) ) {
				continue;
			}
			if ( 1 !== texts.length ) {
				gap( 'the instances of the part say different things and the block holds one value for all of them', `${ rule.from.text }: ${ JSON.stringify( texts ) }` );
				continue;
			}
			[ value ] = texts;
			evidence = unshown ? `the draft's code says ${ JSON.stringify( value ) } on the other side of what its ${ rule.from.text } shows` : `the draft's ${ rule.from.text } says ${ JSON.stringify( value ) }`;
			if ( '' === value ) {
				gap( 'the draft part has no words to write', evidence );
				continue;
			}
		} else if ( rule.from?.nameCarries ) {
			const { part, give } = rule.from.nameCarries;
			const carried = instances( reads, part ).map( ( i ) => String( i.text || '' ).replace( /\s+/g, ' ' ).trim() )
				.map( ( text ) => ( { text, hit: attributeInName( catalogueProducts, text ) } ) ).filter( ( c ) => c.hit );
			// The attribute and its wording are written together or not at all.
			const values = [ ...new Set( carried.map( ( c ) => `${ c.hit.taxonomy }|${ c.hit.format }` ) ) ];
			if ( ! values.length ) {
				out.settings[ rule.setting ] = { code: 'noAttribute' };
				continue;
			}
			if ( 1 !== values.length ) {
				gap( 'the draft\'s line names carry attributes in different ways and the shop holds one for all of them', `${ part }: ${ JSON.stringify( carried.map( ( c ) => c.text ) ) }` );
				continue;
			}
			value = carried[ 0 ].hit[ give ];
			evidence = `the draft's line name ${ JSON.stringify( carried[ 0 ].text ) } carries a chosen attribute of its product`;
		} else if ( rule.from?.catalogueTerm ) {
			// A part's words that name one term of the catalogue's attributes: the setting takes that term's taxonomy or its slug.
			const { part, pick } = rule.from.catalogueTerm;
			const words = [ ...new Set( instances( reads, part ).map( ( i ) => bareOf( i.text ).toLowerCase() ).filter( Boolean ) ) ];
			if ( 1 !== words.length ) {
				gap( 'the instances of the part say different things, or no words, and the block names one term for all of them', `${ part }: ${ JSON.stringify( words ) }` );
				continue;
			}
			const hits = ( terms || [] ).filter( ( t ) => bareOf( t.name ).toLowerCase() === words[ 0 ] );
			if ( 1 !== hits.length ) {
				gap( hits.length ? 'two or more catalogue terms carry the part\'s words, so none is chosen' : 'no catalogue attribute term carries the part\'s words', `${ part } ${ JSON.stringify( words[ 0 ] ) }: ${ JSON.stringify( hits.map( ( t ) => `${ t.taxonomy }/${ t.slug }` ) ) }` );
				continue;
			}
			value = hits[ 0 ][ pick ];
			evidence = `the draft's ${ part } says ${ JSON.stringify( words[ 0 ] ) }, the catalogue's term ${ hits[ 0 ].taxonomy }/${ hits[ 0 ].slug }`;
		} else if ( rule.from?.product ) {
			// The site product the part's words name (an empty-basket button that adds one product in a tap).
			const { part } = rule.from.product;
			const words = String( instances( reads, part )[ 0 ]?.text ?? '' );
			const name = nameFromWords( words );
			const list = name ? ( 'function' === typeof products ? products() : products ) : null;
			if ( ! name || ! Array.isArray( list ) ) {
				gap( name ? 'the site\'s products were not read in this run, so the product the part adds is not named' : 'the part\'s words name no product', `${ part } ${ JSON.stringify( words ) }` );
				continue;
			}
			const found = productFor( list, name );
			if ( ! found.id ) {
				gap( `${ found.why }, so the part names none (it may add no product: point it in the editor)`, `${ part } ${ JSON.stringify( words ) }` );
				continue;
			}
			value = found.id;
			evidence = `the draft's ${ part } says ${ JSON.stringify( words ) }, the site's product ${ found.id } is titled ${ JSON.stringify( name ) }`;
		} else if ( rule.from?.picture ) {
			// The uploaded file of the picture the draft draws: every copy at every width draws the same file.
			const { part } = rule.from.picture;
			const srcs = [ ...new Set( WIDTHS.flatMap( ( w ) => ( reads[ part ]?.[ w ] || [] ).map( ( i ) => String( i.src ?? '' ) ) ) ) ];
			if ( 1 !== srcs.length || ! srcs[ 0 ] ) {
				gap( srcs.length > 1 ? 'the picture is a different file at different widths and the block holds one Source' : 'the draft picture states no file address', `${ part } ${ JSON.stringify( srcs ) }` );
				continue;
			}
			if ( 'function' !== typeof pictures ) {
				gap( 'no uploaded files were matched to the draft\'s pictures in this run, so the Source is not written', `${ part } ${ JSON.stringify( srcs[ 0 ] ) }` );
				continue;
			}
			const got = pictures( srcs[ 0 ] );
			if ( ! got?.hit?.id || ! got.hit.url ) {
				gap( got?.reason || 'the uploaded file has no attachment id or address', `${ part } ${ JSON.stringify( srcs[ 0 ] ) }` );
				continue;
			}
			value = itemSource( got.hit );
			evidence = `the draft's ${ part } draws ${ srcs[ 0 ] }, the media map's attachment ${ got.hit.id }`;
		} else if ( rule.from?.width ) {
			// The drawn width of the part at each device, each tier written only where it differs from the one above. With `in` (the
			// part that is the row holding it), a part that fills its row, alone or beside its copies, is written as that share.
			const { part, in: row } = rule.from.width;
			const rows = [ row ?? [] ].flat();
			const px = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ].map( ( [ tier, w ] ) => {
				const first = ( reads[ part ]?.[ w ] || [] ).find( drawn );
				const held = rows.find( ( r ) => ( reads[ r ]?.[ w ] || [] ).some( drawn ) );
				return [ tier, first?.box.w ?? null, first && held ? shareOfRow( reads[ part ][ w ].filter( drawn ), reads[ held ][ w ].find( drawn ) ) : null, held ];
			} );
			if ( null === px[ 0 ][ 1 ] ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			value = {};
			let above = null;
			for ( const [ tier, w, share ] of px ) {
				const to = null === w ? null : share ?? `${ Math.round( w * 100 ) / 100 }px`;
				if ( null !== to && to !== above ) {
					value[ tier ] = to;
					above = to;
				}
			}
			evidence = `the draft's ${ part } is drawn ${ px.map( ( [ tier, w, share, held ] ) => `${ null === w ? 'not at' : `${ Math.round( w * 100 ) / 100 }px${ share ? ` (${ share } of ${ held })` : '' } at` } ${ tier }` ).join( ', ' ) }`;
		} else if ( rule.from?.declared ) {
			const { part, property } = rule.from.declared;
			const stated = ( w ) => {
				const v = ( reads[ part ]?.[ w ] || [] ).find( drawn )?.styles?.[ `decl:${ property }` ] ?? '';
				return /^[\d.]+px$/.test( String( v ).trim() ) ? String( v ).trim() : null;
			};
			if ( null === stated( copiesWidth( reads[ part ] ) ) ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			value = {};
			let above = null;
			for ( const [ tier, w ] of [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ] ) {
				const v = stated( w );
				if ( null !== v && v !== above ) {
					value[ tier ] = v;
					above = v;
				}
			}
			evidence = `the draft's ${ part } states ${ property } ${ JSON.stringify( value ) }`;
		} else if ( rule.from?.scrollRow ) {
			// Per device, whether the part is one row that scrolls sideways; written only where it is at some device.
			const part = rule.from.scrollRow;
			const said = ( w ) => {
				const s = ( reads[ part ]?.[ w ] || [] ).find( drawn )?.styles;
				return s ? ( 'nowrap' === s[ 'flex-wrap' ] && /flex/.test( s.display ?? '' ) && /^(auto|scroll)$/.test( s[ 'overflow-x' ] ?? '' ) ? 'nowrap' : 'wrap' ) : null;
			};
			value = {};
			let above = null;
			for ( const [ tier, w ] of [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ] ) {
				const v = said( w );
				if ( null !== v && v !== above ) {
					value[ tier ] = v;
					above = v;
				}
			}
			if ( ! Object.values( value ).includes( 'nowrap' ) ) {
				out.settings[ rule.setting ] = { code: Object.keys( value ).length ? 'same' : 'notDrawn' };
				continue;
			}
			evidence = `the draft's ${ part } is one sideways-scrolling row: ${ JSON.stringify( value ) }`;
		} else if ( rule.from?.hoverScale ) {
			// How far the part grows when pointed at: every copy's draft hover scales it by the same factor, written as a percent.
			const scales = instances( reads, rule.from.hoverScale.part ).map( ( i ) => hovers?.get( `${ i.host }|${ i.tpl }` ) ?? null );
			if ( ! scales.length || scales.some( ( v ) => null === v ) ) {
				out.settings[ rule.setting ] = { code: 'noHover' };
				continue;
			}
			if ( scales.some( ( v ) => v !== scales[ 0 ] ) ) {
				gap( 'the copies of the part grow by different amounts and the block holds one value for all of them', `${ rule.from.hoverScale.part }: ${ JSON.stringify( [ ...new Set( scales ) ] ) }` );
				continue;
			}
			value = Math.round( scales[ 0 ] * 100 );
			evidence = `the draft's ${ rule.from.hoverScale.part } scales by ${ scales[ 0 ] } when pointed at`;
		} else if ( rule.from?.hasAmount ) {
			value = instances( reads, rule.from.hasAmount ).every( ( i ) => /[£$€]\s?\d|\d\s?[£$€]/.test( i.text ) );
			evidence = `the draft's ${ rule.from.hasAmount } ${ value ? 'carries' : 'carries no' } amount`;
		} else if ( rule.from?.look ) {
			const vals = instances( reads, rule.from.look.part ).map( ( i ) => primitive( rule.from.look.property, i.styles, { css_property: rule.from.look.property } ) );
			if ( vals.some( ( v ) => undefined === v ) || ! vals.length ) {
				gap( 'the draft value could not be read', rule.from.look.part );
				continue;
			}
			value = vals.every( ( v ) => null !== v );
			if ( ! vals.every( ( v ) => ( null !== v ) === value ) ) {
				gap( 'the instances differ', `${ rule.from.look.part } ${ rule.from.look.property }: ${ JSON.stringify( vals ) }` );
				continue;
			}
			evidence = `the draft's ${ rule.from.look.part } ${ value ? 'has' : 'has no' } ${ rule.from.look.property }`;
		}
		if ( rule.from?.differs ) {
			// A part some cards draw and others do not (one badged card) differs too: `from.cards` names the part each card has once.
			const cards = rule.from.cards ? instances( reads, rule.from.cards ).length : 0;
			const varied = rule.from.differs.map( ( part ) => {
				const said = instances( reads, part ).map( ( i ) => labelOf( i.text ) ).filter( Boolean );
				return { part, texts: [ ...new Set( said ) ], some: said.length > 0 && said.length < cards };
			} ).filter( ( x ) => x.texts.length > 1 || x.some );
			if ( ! varied.length ) {
				out.settings[ rule.setting ] = { code: 'same' };
				continue;
			}
			evidence = `the draft's cards differ per copy: ${ varied.map( ( x ) => `${ x.part } ${ JSON.stringify( x.texts.slice( 0, 4 ) ) }${ x.some ? ` on ${ x.texts.length ? 'some' : 'no' } of ${ cards } cards` : '' }` ).join( '; ' ) }`;
		} else if ( rule.from?.aspect ) {
			const ratio = aspectOf( instances( reads, rule.from.aspect ) );
			if ( ! ratio ) {
				gap( 'the copies of the part differ in shape or have no size', rule.from.aspect );
				continue;
			}
			value = { desktop: ratio };
			evidence = `the draft's ${ rule.from.aspect } is ${ ratio } (width to height at the widest width)`;
		} else if ( rule.from?.ratio ) {
			const [ total, share ] = rule.from.ratio.map( ( part ) => amountOf( instances( reads, part )[ 0 ]?.text ) );
			const n = total && share ? Math.round( total / share ) : 0;
			if ( ! n || Math.abs( ( n * share ) / total - 1 ) > 0.02 ) {
				gap( 'the total is no whole number of the share', `${ rule.from.ratio.join( ' / ' ) }: ${ total } / ${ share }` );
				continue;
			}
			value = n;
			evidence = `the draft's ${ rule.from.ratio[ 0 ] } ${ total } is ${ n } times its ${ rule.from.ratio[ 1 ] } ${ share }`;
		} else if ( rule.from?.prefix ) {
			const texts = instances( reads, rule.from.prefix ).map( ( i ) => String( i.text || '' ).trim() );
			const heads = [ ...new Set( texts.map( ( t ) => /^(\D*?)\d+$/.exec( t )?.[ 1 ] ?? null ) ) ];
			if ( ! texts.length || 1 !== heads.length || null === heads[ 0 ] ) {
				gap( 'the copies of the part do not all read one prefix followed by a number', `${ rule.from.prefix }: ${ JSON.stringify( texts ) }` );
				continue;
			}
			if ( '' === heads[ 0 ] ) {
				out.settings[ rule.setting ] = { code: 'noPrefix' };
				continue;
			}
			[ value ] = heads;
			evidence = `the draft's ${ rule.from.prefix } reads ${ JSON.stringify( texts.slice( 0, 3 ) ) }`;
		} else if ( rule.from?.words ) {
			const { part, tokens = {} } = rule.from.words;
			let text = String( instances( reads, part )[ 0 ]?.text ?? '' ).replace( /\s+/g, ' ' ).trim();
			for ( const [ token, from ] of Object.entries( tokens ) ) {
				const hit = instances( reads, from ).map( ( i ) => String( i.text || '' ).trim() ).filter( Boolean ).map( ( t ) => wordsIn( text, t ) ).find( Boolean );
				hit && ( text = `${ text.slice( 0, hit.index ) }{${ token }}${ text.slice( hit.index + hit[ 0 ].length ) }` );
			}
			if ( rule.from.words.needsToken && ! /\{[a-z]+\}/.test( text ) ) {
				out.settings[ rule.setting ] = { code: 'noToken' };
				continue;
			}
			if ( AMOUNT_ANY.test( text ) || /\d/.test( text.replace( /\{[a-z]+\}/g, '' ) ) ) {
				gap( 'the draft\'s words carry a live value (a number or an amount) no token of the setting holds', `${ part }: ${ JSON.stringify( text ) }` );
				continue;
			}
			value = text;
			evidence = `the draft's ${ part } says ${ JSON.stringify( text ) }`;
		} else if ( rule.from?.nameCase ) {
			// A draft that prints a chosen option's name in lower case inside its sentence, where the option's own label is not.
			const { part, names } = rule.from.nameCase;
			const said = String( instances( reads, part )[ 0 ]?.text ?? '' );
			const printed = instances( reads, names ).map( ( i ) => String( i.text || '' ).trim() ).filter( ( n ) => n && n !== n.toLowerCase() ).flatMap( ( n ) => {
				const at = said.toLowerCase().indexOf( n.toLowerCase() );
				return at < 0 ? [] : [ [ said.slice( at, at + n.length ), n ] ];
			} );
			if ( ! printed.length || ! printed.every( ( [ written, label ] ) => written === label.toLowerCase() ) ) {
				out.settings[ rule.setting ] = { code: 'asWritten' };
				continue;
			}
			value = 'lowercase';
			evidence = `the draft's ${ part } writes ${ JSON.stringify( printed[ 0 ][ 1 ] ) } as ${ JSON.stringify( printed[ 0 ][ 0 ] ) }`;
		} else if ( rule.from?.noMark ) {
			const { part, mark } = rule.from.noMark;
			const marked = WIDTHS.flatMap( ( w ) => ( reads[ part ]?.[ w ] || [] ).map( ( i ) => String( i.text ?? '' ) ) ).filter( ( t ) => t.includes( mark ) );
			if ( marked.length ) {
				out.settings[ rule.setting ] = { code: 'drawn' };
				continue;
			}
			evidence = `no ${ part } of the draft carries ${ JSON.stringify( mark ) }`;
		} else if ( rule.from?.sameRow ) {
			const tops = rule.from.sameRow.map( ( part ) => instances( reads, part )[ 0 ]?.box?.y );
			if ( tops.some( ( t ) => undefined === t ) ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( Math.max( ...tops ) - Math.min( ...tops ) > 2 ) {
				out.settings[ rule.setting ] = { code: 'notSameRow' };
				continue;
			}
			evidence = `the draft's ${ rule.from.sameRow.join( ' and ' ) } share a row at the widest width`;
		} else if ( rule.from?.line ) {
			const shadow = String( instances( reads, rule.from.line )[ 0 ]?.styles?.[ 'box-shadow' ] ?? '' );
			if ( ! isLine( shadow ) ) {
				out.settings[ rule.setting ] = { code: 'noLine' };
				continue;
			}
			evidence = `the draft's ${ rule.from.line } is marked by a line on one edge (${ shadow })`;
		} else if ( rule.from?.ownMargins ) {
			const { part } = rule.from.ownMargins;
			const seen = WIDTHS.flatMap( ( w ) => ( reads[ part ]?.[ w ] || [] ).filter( drawn ) );
			if ( ! seen.length ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( seen.some( ( i ) => ! i.styles?.display || /flex|grid/.test( i.styles.display ) ) ) {
				out.settings[ rule.setting ] = { code: 'notBlock' };
				continue;
			}
			evidence = `the draft's ${ part } is a plain block (display ${ [ ...new Set( seen.map( ( i ) => i.styles.display ) ) ].join( ', ' ) }), so its lines space themselves by margins of their own`;
		} else if ( rule.from?.corner ) {
			// The corner of the `within` box a part sits on, from where the part's centre falls in it at the widest width that draws it
			// (`top-left` ... `bottom-right`); a part whose centre is not in one quarter of the box, or whose copies disagree, is a gap.
			const { part, within } = rule.from.corner;
			const seen = WIDTHS.map( ( w ) => ( reads[ part ]?.[ w ] || [] ).filter( drawn ).map( ( i ) => ( { i, frame: ( reads[ within ]?.[ w ] || [] ).filter( drawn ).find( ( f ) => String( i.key ).startsWith( `${ f.key }>` ) ) } ) ).filter( ( c ) => c.frame ) ).flat();
			if ( ! seen.length ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			const corners = seen.map( ( { i, frame } ) => {
				const dx = ( i.box.x + i.box.w / 2 - frame.box.x ) / frame.box.w;
				const dy = ( i.box.y + i.box.h / 2 - frame.box.y ) / frame.box.h;
				return dx < 0.4 || dx > 0.6 ? ( dy < 0.4 || dy > 0.6 ? `${ dy < 0.5 ? 'top' : 'bottom' }-${ dx < 0.5 ? 'left' : 'right' }` : null ) : null;
			} );
			if ( corners.includes( null ) || corners.some( ( c ) => c !== corners[ 0 ] ) ) {
				gap( 'the part is not in one corner of its box at every width', `${ part } in ${ within }: ${ JSON.stringify( [ ...new Set( corners ) ] ) }` );
				continue;
			}
			value = corners[ 0 ];
			evidence = `the draft's ${ part } sits in the ${ value } corner of its ${ within } (${ seen.length } read)`;
		} else if ( placeKindOf( rule.from ) ) {
			const got = placeRead( rule.from, { reads, shifts } );
			if ( got.gap ) {
				gap( got.gap, got.evidence );
				continue;
			}
			if ( got.code ) {
				out.settings[ rule.setting ] = { code: got.code };
				continue;
			}
			value = got.value ?? value;
			// A setting saved per device takes one length as its widest tier.
			if ( 'string' === typeof value && 'tier_object' === rows.find( ( r ) => r.attr_name === rule.setting )?.tier_shape ) {
				value = { desktop: value };
			}
			evidence = got.evidence;
		} else if ( rule.from?.fills ) {
			const own = instances( reads, rule.from.fills.part )[ 0 ]?.box?.w;
			const widths = instances( reads, rule.from.fills.against ).map( ( i ) => i.box?.w ).filter( ( w ) => w > 0 );
			if ( ! ( own > 0 ) || ! widths.length || Math.abs( own - Math.max( ...widths ) ) > 1 ) {
				out.settings[ rule.setting ] = { code: 'notFull' };
				continue;
			}
			evidence = `the draft's ${ rule.from.fills.part } is as wide as its ${ rule.from.fills.against } (${ Math.round( own ) }px)`;
		} else if ( rule.from?.sameLook ) {
			const { part, other, props } = rule.from.sameLook;
			const theirs = other.surface ? others?.[ other.surface ] : reads;
			if ( ! theirs ) {
				gap( `the ${ other.surface } surface was not read in this run, so the look the two buttons share is unknown`, null );
				continue;
			}
			const a = instances( reads, part )[ 0 ]?.styles;
			const b = instances( theirs, other.part )[ 0 ]?.styles;
			if ( ! a || ! b ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			const differ = props.filter( ( p ) => String( a[ p ] ?? '' ) !== String( b[ p ] ?? '' ) );
			if ( differ.length ) {
				out.settings[ rule.setting ] = { code: 'lookDiffers' };
				continue;
			}
			evidence = `the draft's ${ part } shares the ${ other.surface ? `${ other.surface } ` : '' }${ other.part }'s ${ props.join( ', ' ) }`;
		} else if ( rule.from?.paint ) {
			const { part, box, bare, borderOnly } = rule.from.paint;
			// `borderOnly`: a box counts only when it is drawn by a border, so a fill with no border (a look the setting has a value of its
			// own for, which a border read cannot tell) is unreadable and writes nothing.
			const seen = WIDTHS.flatMap( ( w ) => ( reads[ part ]?.[ w ] || [] ).filter( drawn ).map( ( i ) => {
				const paint = paintOf( i.styles );
				return borderOnly && 'box' === paint && ! bordered( i.styles ) ? null : paint;
			} ) );
			if ( ! seen.length || seen.includes( null ) ) {
				out.settings[ rule.setting ] = { code: seen.length ? 'unreadable' : 'notDrawn' };
				continue;
			}
			if ( new Set( seen ).size > 1 ) {
				gap( 'the copies of the part are painted differently and the block holds one value for all of them', `${ part }: ${ JSON.stringify( [ ...new Set( seen ) ] ) }` );
				continue;
			}
			value = 'box' === seen[ 0 ] ? box : bare;
			evidence = `the draft's ${ part } is ${ 'box' === seen[ 0 ] ? 'drawn as a box (a border or a fill)' : 'a bare word (no border, no fill)' }`;
		} else if ( rule.from?.arranged ) {
			const { parts: [ a, b ], row, column } = rule.from.arranged;
			const at = WIDTHS.map( ( w ) => [ w, ( reads[ a ]?.[ w ] || [] ).find( drawn ), ( reads[ b ]?.[ w ] || [] ).find( drawn ) ] ).filter( ( [ , x, y ] ) => x && y );
			if ( ! at.length ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			const kinds = at.map( ( [ w, x, y ] ) => {
				const p = placeOf( x.box, y.box );
				return [ w, 'right' === p || 'left' === p ? row : ( 'below' === p || 'below' === placeOf( y.box, x.box ) ? column : null ) ];
			} );
			if ( kinds.some( ( [ , k ] ) => null === k ) ) {
				out.settings[ rule.setting ] = { code: 'notPlaced' };
				continue;
			}
			if ( new Set( kinds.map( ( [ , k ] ) => k ) ).size > 1 ) {
				gap( 'the two parts sit differently at different widths and the block holds one value for all of them', `${ a } and ${ b }: ${ JSON.stringify( Object.fromEntries( kinds ) ) }` );
				continue;
			}
			[ [ , value ] ] = kinds;
			// A place the rule gives no value for (only a stack is a setting) writes nothing.
			if ( value === undefined ) {
				out.settings[ rule.setting ] = { code: 'notPlaced' };
				continue;
			}
			evidence = `the draft's ${ a } and ${ b } sit ${ value === row ? 'side by side' : 'one below the other' } at ${ kinds.map( ( [ w ] ) => w ).join( ', ' ) }`;
		} else if ( rule.from?.placed ) {
			const { part, of, within, right, rightEnd, endOf, below, widest } = rule.from.placed;
			const lines = ( p ) => WIDTHS.map( ( w ) => [ w, ( reads[ p ]?.[ w ] || [] ).filter( drawn ) ] ).filter( ( [ , l ] ) => l.length );
			const refPart = [].concat( of ).find( ( p ) => lines( p ).length );
			const own = widest ? lines( part ).slice( 0, 1 ) : lines( part );
			if ( ! refPart || ! own.length || ! lines( within ).length ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			// Each copy is set against the reference inside the same line (the innermost `within` box holding it), by the elements' paths.
			const inside = ( outer, el ) => String( el.key ).startsWith( `${ outer.key }>` );
			const kinds = own.flatMap( ( [ w, list ] ) => list.map( ( i ) => {
				const box = ( reads[ within ]?.[ w ] || [] ).filter( ( l ) => inside( l, i ) ).sort( ( x, y ) => String( y.key ).length - String( x.key ).length )[ 0 ];
				const ref = box && ( reads[ refPart ]?.[ w ] || [] ).filter( drawn ).find( ( r ) => inside( box, r ) );
				if ( ! ref ) {
					return undefined;
				}
				const place = placeOf( ref.box, i.box );
				const ends = rightEnd && 'right' === place ? ( reads[ endOf ]?.[ w ] || [] ).filter( drawn ).filter( ( e ) => inside( box, e ) ).map( ( e ) => e.box.x + e.box.w ) : [];
				return ends.length && Math.abs( Math.max( ...ends ) - ( i.box.x + i.box.w ) ) <= 2 ? 'rightEnd' : place;
			} ) ).filter( ( k ) => undefined !== k );
			if ( ! kinds.length ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( kinds.some( ( k ) => k !== kinds[ 0 ] ) ) {
				gap( 'the copies of the part sit differently and the block holds one value for all of them', `${ part } against ${ refPart }: ${ JSON.stringify( [ ...new Set( kinds ) ] ) }` );
				continue;
			}
			value = { right, rightEnd, below }[ kinds[ 0 ] ];
			// A place the rule gives no value for (left of it, above it, crossing it, or a link under the line when only its place at the
			// right is a setting) writes nothing.
			if ( undefined === value ) {
				out.settings[ rule.setting ] = { code: 'notPlaced' };
				continue;
			}
			evidence = `the draft's ${ part } sits ${ { right: 'at the right of', rightEnd: 'at the far end of the row of', below: 'beneath' }[ kinds[ 0 ] ] } its line's ${ refPart } on every line (${ kinds.length } read)`;
		} else if ( rule.from?.tiers ) {
			const tiers = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
			const states = tiers.map( ( [ , w ] ) => ( neighbours.every( ( n ) => ( reads[ n ]?.[ w ] || [] ).length ) ? ( ( reads[ rule.from.tiers ]?.[ w ] || [] ).length ? 'on' : 'off' ) : null ) );
			if ( states.includes( null ) ) {
				out.settings[ rule.setting ] = { code: 'neighboursNotFound' };
				continue;
			}
			if ( states.every( ( st ) => st === states[ 0 ] ) ) {
				out.settings[ rule.setting ] = { code: 'same' };
				continue;
			}
			value = {};
			states.forEach( ( st, i ) => ( 0 === i || st !== states[ i - 1 ] ) && ( value[ tiers[ i ][ 0 ] ] = rule.values?.[ st ] ?? st ) );
			evidence = `the draft draws ${ rule.from.tiers } ${ tiers.map( ( [ name ], i ) => `${ states[ i ] } at ${ name }` ).join( ', ' ) }`;
		} else if ( rule.from?.stackBelow ) {
			const { part, of } = rule.from.stackBelow;
			const width = stacks?.[ `${ part }|${ of }` ];
			if ( ! width ) {
				// A draft read without one of the two parts is reported; a draft that never stacks them needs no word.
				const unfound = Object.keys( reads ).length ? [ part, of ].filter( ( p ) => ! has( reads, p ) ) : [];
				unfound.length && gap( `no stacking width: the draft's ${ unfound.join( ' and ' ) } ${ 1 === unfound.length ? 'was' : 'were' } not found`, null );
				out.settings[ rule.setting ] = { code: 'notStacked' };
				continue;
			}
			value = `${ width }px`;
			evidence = `the draft draws its ${ part } beside its ${ of } from ${ width }px and beneath it below that`;
		} else if ( rule.from?.sides ) {
			// Each side is one property of one part, read as pixels; the copies of a part must agree to the pixel.
			const read = ( { part, property } ) => instances( reads, part ).map( ( i ) => ( /^-?\d*\.?\d+px$/.test( String( i.styles?.[ property ] ?? '' ).trim() ) ? parseFloat( i.styles[ property ] ) : null ) );
			// A side listing several sources adds them: the first decides whether the side is read, each later one adds its first copy's length.
			const sides = Object.entries( rule.from.sides ).map( ( [ side, spec ] ) => {
				const [ from, ...more ] = [].concat( spec );
				const extra = more.reduce( ( sum, m ) => sum + ( read( m )[ 0 ] ?? 0 ), 0 );
				return [ side, from, read( from ).map( ( v ) => ( null === v ? null : v + extra ) ) ];
			} );
			const unread = sides.filter( ( [ , , vals ] ) => ! vals.length || vals.includes( null ) );
			const split = sides.filter( ( [ , , vals ] ) => vals.length && ! vals.includes( null ) && vals.some( ( v ) => Math.abs( v - vals[ 0 ] ) > 1 ) );
			if ( unread.length === sides.length ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( split.length ) {
				gap( 'the copies of the part are spaced differently and the block holds one value for all of them', split.map( ( [ side, from, vals ] ) => `${ side }: ${ from.part } ${ from.property } ${ JSON.stringify( vals ) }` ).join( '; ' ) );
				continue;
			}
			const held = sides.filter( ( [ , , vals ] ) => vals.length && ! vals.includes( null ) );
			value = Object.fromEntries( held.map( ( [ side, , vals ] ) => [ side, `${ Math.round( vals[ 0 ] * 100 ) / 100 }px` ] ) );
			// A setting saved per device takes the box as its widest tier.
			if ( 'tier_object' === rows.find( ( r ) => r.attr_name === rule.setting )?.tier_shape ) {
				value = { desktop: value };
			}
			evidence = `the draft's ${ held.map( ( [ side, from, vals ] ) => `${ side } is ${ from.part } ${ from.property } ${ vals[ 0 ] }px` ).join( ', ' ) }`;
			// These sides are the setting's now: no later writer states them again (lib/part-look-item-spacing.mjs::unusedLooks).
			( out.taken ??= [] ).push( ...held.flatMap( ( [ side ] ) => [].concat( rule.from.sides[ side ] ) ).map( ( from ) => ( { part: from.part, property: from.property } ) ) );
		} else if ( rule.from?.axisOf ) {
			// The label words of the row the part sits in name one product attribute of the catalogue: its taxonomy.
			const { part, row, label } = rule.from.axisOf;
			const holds = ( outer, el ) => String( el.key ).startsWith( `${ outer.key }>` );
			const link = instances( reads, part )[ 0 ];
			const deepest = ( best, r ) => ( ! best || String( r.key ).length > String( best.key ).length ? r : best );
			const holder = link && instances( reads, row ).filter( ( r ) => holds( r, link ) ).reduce( deepest, null );
			const named = holder && instances( reads, label ).find( ( l ) => holds( holder, l ) );
			const words = bareOf( named?.text ).toLowerCase();
			if ( ! words ) {
				gap( 'the part sits in no row whose label has words, so no product attribute is named', `${ part } in ${ row }` );
				continue;
			}
			const hits = [ ...new Map( ( axes || [] ).filter( ( a ) => bareOf( a.label ).toLowerCase() === words ).map( ( a ) => [ a.taxonomy, a ] ) ).values() ];
			if ( hits.length !== 1 ) {
				gap( hits.length ? 'two or more product attributes carry the row\'s label, so none is chosen' : 'no product attribute of the catalogue carries the row\'s label', `${ part } in the row labelled ${ JSON.stringify( words ) }: ${ JSON.stringify( hits.map( ( a ) => a.taxonomy ) ) }` );
				continue;
			}
			value = hits[ 0 ].taxonomy;
			evidence = `the draft's ${ part } sits in the row labelled ${ JSON.stringify( words ) }, the catalogue's product attribute ${ value }`;
		} else if ( rule.from?.opens ) {
			const { part, kind } = rule.from.opens;
			const targets = ( opens || [] ).filter( ( o ) => o.kind === kind );
			if ( ! has( reads, part ) ) {
				out.settings[ rule.setting ] = { code: 'notDrawn' };
				continue;
			}
			if ( 1 !== targets.length ) {
				gap( targets.length ? `the page map says the page's controls open ${ targets.length } ${ kind } surfaces, so which one the part opens is not named` : `the page map names no ${ kind } the page's controls open`, `${ part }: ${ JSON.stringify( targets.map( ( o ) => o.slug ) ) }` );
				continue;
			}
			value = `#${ targets[ 0 ].slug }`;
			evidence = `the page map's row for this page opens one ${ kind }, ${ targets[ 0 ].slug }, and the draft draws ${ part }`;
		} else if ( rule.from?.pricePrefix ) {
			const texts = instances( reads, rule.from.pricePrefix ).map( ( i ) => String( i.text || '' ) );
			value = texts.some( ( t ) => PREFIXED.test( t ) );
			evidence = value ? `the draft's ${ rule.from.pricePrefix } reads ${ JSON.stringify( texts.find( ( t ) => PREFIXED.test( t ) ) ) }` : `no copy of the draft's ${ rule.from.pricePrefix } puts a word before its amount`;
		}
		out.writes.push( { attr: rule.setting, value, part: rule.part || null, property: '(content)', mode: true, evidence, draft: { 1440: value }, ...( rule.siteOption ? { siteOption: rule.siteOption } : {} ) } );
		out.settings[ rule.setting ] = { code: 'written' };
	}
	return out;
}

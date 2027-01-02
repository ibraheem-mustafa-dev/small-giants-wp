// The in-page finder of the shop look settings (template-rework Task 4). It runs inside a served draft page: given the
// locator spec (data/part-locators.json) it finds each part's element by structure (input type, role, autocomplete token,
// tag, position, repeated siblings, the kind of text an element holds, what it contains and where it sits), never by
// wording, and returns each located element with the computed styles asked for. `findPartsInPage` is passed to
// `page.evaluate`, so it closes over nothing: every helper lives inside it.
//
// A locator is { from, match, smallest, pick, rel, minCount } or { sameAs }:
//   from      'page' (default) or the name of an anchor; descendants of the anchor's elements are searched
//   match     the matcher an element must satisfy (keys below, all ANDed)
//   smallest  keep only matches that hold no other match
//   largest   keep only matches that no other match holds
//   stackGap  (a part) read the row gap of the stack or grid its copies sit in, as `stack:gap` (the space between line cards or checkout
//             steps a setting paints as each copy's bottom margin); every other part reads ''
//             The value 'alone' reads it for a part drawn once among other parts (the payment step), where another part follows it. The value 'row' also reads the stack round the row a copy shares (a postcode beside its button): a form's fields. The value 'group' reads it for a part that closes a group of its own (the divider under the wallet buttons): the gap of the column holding the group. A part read
//             this way is spaced from the outside, so the gap a label keeps inside itself is never its space below (`stack:read`)
//   holdsField (a part) the label is read as the whole row of its field: the space between its words and its field is inside it, so it is
//             never its space below (`stack:read`)
//   stackGapBefore  (a part) read the row gap of the column or grid it sits in below an earlier sibling, as `stack:gap-before` (the space
//             above a box that stands alone under the basket's lines, which a setting paints as its top margin); every other part reads ''.
//             The value 'own' reads it only where the part also has a top margin of its own: the live row above keeps the column's gap
//             as a bottom margin that collapses with this one (the summary's Total row), so the gap alone needs no setting
//   rowAbove (a part) the bottom margin in px the live checkout's row above the part already brings (WooCommerce puts 16px under every row of a
//             step), read as `row:above`: a smaller top margin is saved as the difference, a negative one, since the two margins collapse to the
//             larger
//   padInMargin (a part) the live element is a line holding an inline control, whose padding above and below takes no room on the page: the
//             padding the draft element has there is added to its margin
//   stackGapBelow  (a part) read the row gap of the column or grid it sits in above a later sibling, as `stack:gap-below` (the space a form's
//             column puts under a heading WooCommerce draws outside the form, so it adds to the heading's own bottom margin, EC-185);
//             every other part reads ''
//   noneWhenFolded  (a part) the part the block still draws while that part is folded: where it is read only after a press and
//             holds no such element, the part's margin and padding there are 0 (lib/fill-part-look.mjs::emptiedWhereFolded).
//   cutsBorder (a part) a heading the draft draws cut out of its box's top border (a fieldset's legend, with the box's line running behind
//             it): read as `border:cut`, how far above the box's own content start it sits (the heading's top less the line's top, the
//             border and the top padding), which the live heading's box takes as its negative top margin; `cut:below`, the space the box keeps
//             between a legend and its content (its top padding: the live box spends its own above the line), which the live heading's box
//             takes as its bottom margin; and `cut:ground`, the colour behind the box, which the live title takes as its fill where the
//             draft's heading states none (a browser leaves a legend's stretch of the line out; the live box draws the line right across).
//             A box in a stack (stackGap) whose own legend cuts its line adds the legend's rise above the line to the gap
//   cutGround (a part) the title such a heading's words are drawn in: reads `cut:ground` (above)
//   byCentre  (a part) an absolutely placed mark the live block places by its centre: its `top` and `right` are read as where the draft
//             mark's centre sits (`centre:top`, `centre:right`)
//   spaceBelow (a part) the name of an anchor: read as `margin-bottom` the space drawn between that anchor's elements inside the part and
//             whatever follows them (the space under a delivery step's option cards)
//   rowsMiddle (a part) read `align-self: center` where it stands halfway down a taller neighbour beside it (a delivery option's price
//             beside its name and description)
//   markInPadding (a part) a choice tile whose live block draws its own mark (WooCommerce's radio dot) inside the tile's left padding: where the
//             draft draws the mark in flow before the words, the padding's left side is where the words start (`mark:text-left`). A part
//             whose live block draws the mark as an element of its own (an order step's bar beside its words) does not list it
//   linePitch (a part) lines the draft draws as elements of their own, which the live part holds as one text with line breaks (an address): its
//             line height is the space from one line to the next, so a gap between the draft's elements is kept
//   iconMark  (a part) a text link or button the draft draws with a small drawing beside its words (an arrow before "All orders") that the live
//             block draws no mark for: read as `icon:mark`, the drawing's side, box and markup (lib/fill-part-css.mjs draws it with a mask)
//   only      (a locator branch) the only CSS properties read from the matched element: the rest of its look is another part's to draw
//   keepInitial (a part) the properties on which the live block's own stylesheet paints something other than the CSS initial (a text link's
//             24px tap floor, its underline): the draft's value there is written even when it is the initial (`keep:initial`)
//             A part the draft draws as a heading (h1 to h6) lists `letter-spacing` without saying so, since a heading takes the site's own spacing
//             A `line-height` there also reads a draft's `normal` as `normal:ratio`, one line box of the element's font over its size (as does any part whose words are in another font than the page's)
//   wordsFrom (a part) a matcher for the element inside it whose type the part's words take, where the live element holds that one alone
//             (a lost-password line WooCommerce wraps round the link): size, line height, spacing, family, weight and capitals are read there
//   stickyBelow (a part) the draft pins the element (position sticky) under a pinned header: read as `sticky:below`, its own `top` less the
//             header's pinned bottom edge (stickyBelowHeader), the distance the live block's stickyOffset adds to the header's published height
//   keepChosen (a part) the properties on which the live block paints its chosen element (a part with `checkedFrom`) differently from the
//             resting look, so the chosen element's value is written even when the draft draws it the same as at rest (lib/fill-part-look.mjs::buildLook)
//   varies    (a part) the properties the live block's own stylesheet paints differently from copy to copy (WooCommerce puts 12px above every
//             field of a step but the first), so the block has no one default there: the draft's value is always written (`keep:varies`)
//             Also for a default stated relative to the part's own text size (a flex layout's 0.5em gap).
//   glyphCross  (a part) the Lucide icon the live block draws its cross with, where the draft may type the cross as a character: the read
//             also takes the thickness of the typed glyph's strokes, and size and line are fitted together (lib/fill-part-look.mjs).
//   glyphInk  (a part) the share of its box that the live block's own glyph fills with ink (a number from 0 to 1: the x of the drawer's close
//             button, 14 of its 24 units): where the draft draws the part as a short text glyph (a x sign in a button, no drawing), its ink box
//             is measured at the node's own font (`glyph:w`, `glyph:h`) and the share (`glyph:share`) turns it into the size of the live glyph
//   glyphDrawn (a part, true) the live block draws the glyph as a shape whose size is its own ink, edge to edge (the arrow of a filter group's
//             heading): the ink is read off the one svg the draft's part is (`glyph:w`, `glyph:h`: its shapes' extent and their line), share 1
//   glyphStroke (a part) the width, in user units, of the viewBox the live block's own glyph is drawn on (24 for the filter drawer's close):
//             where the draft draws the part as an svg with a stroked line, the line's width in that box (`glyph:stroke`) is the draft's
//             stroke scaled by the live box over the draft svg's viewBox, so the live glyph, drawn at the draft glyph's size, paints the
//             same width on screen. The part's line setting is in those units, so a typed cross's line is written in them too (`glyph:grid`)
//   heldSpace (a part) sits on the live block inside another part that draws the space below it (a checkout step heading inside its
//             heading box, which WooCommerce gives a 16px bottom margin): the part's own bottom margin reads 0 (`space:held`), and the
//             holder's locator takes the draft element's margin, so the space is written once
//   spread    (a part) a label in a row that lays its children apart (a button drawn with its words at one end and the price at the other):
//             the live label holds both, so it is as wide as the row (`spread:width`, 100%); '' in any other row
//   pick      'all' (default), 'first', 'last', 'allButLast', 'allButFirst' or { index } (counted after any perRoot grouping), or a list of
//             these applied in turn (['allButLast', 'allButFirst'] the rows between the first and the last)
//   self      search the anchor's own elements instead of their descendants (with a rel: a field's label)
//   placeholder  with rel 'label': a field that shows no label but holds placeholder words stands for its label, read as its
//             ::placeholder (the words a floating label shows inside an empty field); a shown label always wins
//   pseudo    '::placeholder': a field that shows its label and holds example words, read as those words alone: the colour
//             the draft states for them, else nothing (the browser's own is left to the site)
//   bare      with `pseudo`: read whether or not the box shows a label (the block draws the words as hint words either way)
//   perRoot   apply smallest and pick to each search root's matches on their own (one result per basket line, say)
//   any       a list of locators: the first that finds something answers (a branch with `fallback: true` stands in for a part the draft does
//             not draw: its elements carry `fallback`, so a visibility switch still reads the part as absent)
//   rel       what to return for each match: 'self' (default), 'label', 'wrapper', 'parent', { childIndex, deepest },
//             { child: matcher, deepest }, { ancestor: matcher }, { climb: matcher } (the outermost ancestor that satisfies the matcher
//             through an unbroken chain of parents each holding the element below it alone: a picture's tile), { sibling: -1 or 1, deepest },
//             { rowUp: anchor } (climbs from the match while its parent is a flex row, never to or past the anchor's elements),
//             or a list of these applied in turn
//   minCount  fewer matches than this and the part is not found
//   fromPart  like from, a part's elements (a part found from another part: a derived locator, lib/part-derive-live.mjs)
//   expect    each search root must hold exactly this many matches (before pick), else that root gives none: a derived locator's
//             order holds only where the draft draws as many of the kind as the block does
//   holderOf  { part, of: 'all' | 'each', holds }: the smallest element strictly holding every element of the part ('all', only
//             where the part has `holds` elements when given), or for each of them the largest element holding it and no other
//             ('each': a field's row)
//   besidePart { part, side: -1 | 1 } with match: for each of the part's elements, its nearest earlier (-1) or later (1) sibling
//             that satisfies match (a form's heading just before it)
//   insideOf  (a part, read by lib/fill-part-look.mjs::buildLook, not by the page) the part whose live element holds this part's: where the
//             draft draws both as one element, the holder's settings carry the box paint (padding, border, background, radius, shadow)
//   checkedFrom  (a part, read by lib/fill-part-look.mjs::buildLook, not by the page) the part whose located elements are this part's in
//             the checked state (the chosen delivery card for the delivery cards): the part's checked-state settings are read from them, and
//             its rest settings from the copies that are not among them
//   css       elements matching a CSS selector (the block's own markup on a live page; never used on a draft)
// Matcher keys: tag, inputType ('' is an input with no type), role, autocomplete (tokens, or true for any real token), inputMode (the
// input's inputmode attribute: a card field drawn with `inputmode="numeric"` and no autocomplete token),
// position (the element's own computed position), tilted (true or false: its own transform turns it), cut (true or false: a polygon clip
// path cuts it to a shape), paint ('image'), text ('currency', 'count', 'words', 'none', or 'any' for a glyph), ownText,
// square, repeats (a sibling shares its tag and the tags of its children), minChildren, childText (the kinds of text of the
// direct children, in order: 'words', 'currency', 'count', 'none', 'any'), mentions (a word its text or its placeholder holds, in any
// case), maxChildren, type (the type attribute of a
// button or input), has, hasAll, hasMany ({ match, atLeast }), lacks, inside, notInside, inAnchor, notInAnchor,
// parentOfAnchor, notAnchor (the match is not itself one of that anchor's elements), holdsAnchor (an anchor's elements: the match is inside, outside, the parent of, or holds one; holdsAnchor may name
// several anchors, and the match holds one element of each),
// spansAnchor (inside an anchor's element and as wide as its inside: a bar across a panel, never a row its padding insets),
// followsAnchor (the match comes after an anchor's element in the same row or parent), lacksAnchor (holds none of an anchor's elements),
// sumsUpAnchor (the words hold a number, and hold the words of a picked control of an anchor's element the match follows in the same
// row or parent: the line under a row of options that counts and names the shopper's picks),
// labelFor (an anchor name: the element's `for` names one of that anchor's elements by id: a label beside its field),
// ariaExpanded (has an aria-expanded attribute: a disclosure's button), ariaOn (aria-pressed, aria-checked or aria-selected is true),
// oddPaint (at least two siblings share its tag, they all have one background and border colour, and it differs: the chosen
// option of a draft that marks the choice by paint alone),
// not (a matcher the element must fail, or a list of them: it must fail every one), anyOf (a list of matchers the element must pass one of), hasPercent (its text holds a number and a percent sign), struck (true or false: its words are drawn with a line through them,
// by it or an element holding it: a recommended price beside the price), boxed (a background colour of its own or a drawn border: a badge, not a wordmark
// on a scrim), firstSibling (the first element of its parent), overAnchor (its middle lies inside an anchor element's box and it takes at most 60% of its area: a label drawn over it, inside
// it or beside it), besideAnchor (it sits in the same row as an anchor element: they share a parent, or the anchor is one wrapper down),
// ariaCurrent (carries aria-current, other than "false": a menu's current item), pill (a fill of its own with corners rounded to at
// least 40% of its height: a status chip),
// echoesAnchor (an anchor name: the element's words are the words, aria-label or title of one of that anchor's elements, so a chosen
// value drawn beside a picker's label, "Gold" after "Colour", is found and a hint, "Up to 3", is not),
// shopPart (an element the client's shop parts record locates for that part id: `spec.shopParts` maps an id to { dc, tpl } template
// keys, and `spec.rootName` is the served page's own component), shopPartWhenRecorded (shopPart where the record names any element
// for these ids, any match where it names none: a client whose record lacks the part keeps the structural read), onlyChild (the only element in its parent), hasAmount (its text holds an
// amount, whole or inside a sentence), leadingWords (words come before its amount), hasDate (a leaf inside it holds a date: a day beside a month, or a numeric date), minSiblings
// (at least this many siblings share its tag and the tags of its children: a progress row's steps, never a pair of columns),
// precedesAnchor (the match comes before an anchor's element in the same row or the same parent: the column labels above a
// loop of lines), allChildren (a matcher every direct child satisfies), rule (a line the draft draws: an hr, an empty strip
// under 4px tall, or an element with a top or bottom border but not a border on every side, so a boxed card is not a rule),
// vrule (a vertical line: an empty strip at most 3px wide and over 16px tall, an element with a left or right border but not a border
// on every side, or an element whose ::before or ::after draws one as an absolutely placed line),
// linksTo (a link whose file is the page named for that role, or any of several roles, in `pages`; or an element whose own click handler
// in the draft's template takes the visitor to that role's page, `spec.routeHandlers` mapping a role to { dc, handler }), control (a button, link, input, select or
// textarea), scope ('page' outside the header, footer and any fixed panel, 'overlay' inside a fixed panel or dialog, 'any'),
// modal (a dialog: role dialog or alertdialog, aria-modal="true" or a <dialog>), upper (true or false: its computed text-transform is
// uppercase), square (true or false), alongFoot (fixed to the foot of the screen and more than twice as wide as it is tall: a bar, never a drawer),
// stripBesidePhoto ({ photo, thumb }: the match, at least `thumb` px wide, sits in a strip next to a square
// box at least `photo` px wide and twice its own width: a gallery's thumbnails, whatever they draw), noAnchor (an anchor located nothing: the basket drawer's empty state is read where it holds no
// lines), notPrecedesAnchor (the negation of precedesAnchor), beforeAnchor / afterAnchor (the match comes before / after an anchor's
// element in the document: words in a box of their own beside a bar), firstChild (a matcher its first element child satisfies: a step
// drawn as a section whose first child is its heading), clickable (a control, or an element the draft's template gives a click
// handler, an onclick, role button or a pointer cursor: a quantity or save control drawn as a span), notShopPart (none of the shop parts record's elements for these ids),
// countOf (an anchor name: the first whole number in its text is how many elements that anchor locates, and it sits outside them: a
// listing's "5 treats to choose from").
// `spec.pins` maps an anchor to { tpl, host }: the anchor is the shown element the draft stamps with that template number in that
// component (a second read of the same page in another state takes the drawer the first read found). Each located element is
// returned with its own { tpl, host } stamp.
export function findPartsInPage( { spec, names, props, pages, derive = null, pxTol, keyOf = null, lines = null, idle = null } ) {
	const AMOUNT = /[£$€]\s?\d|\d\s?[£$€]/;
	// Words before an amount ("From £9.50"), the same test lib/part-look-modes.mjs makes for a `pricePrefix` rule.
	const LEADING = /^([^£$€\d]*[A-Za-z][^£$€\d]*)[£$€]\s?\d/;
	// The case the leading words are typed in, as the transform a part printing its own words needs to match them (`wordCase`):
	// the element's own transform where it has one.
	const wordCase = ( el, s ) => {
		const words = LEADING.exec( textOf( el ) )?.[ 1 ] ?? '';
		if ( 'none' !== s.textTransform || words === words.toUpperCase() && words === words.toLowerCase() ) {
			return s.textTransform;
		}
		return words === words.toLowerCase() ? 'lowercase' : words === words.toUpperCase() ? 'uppercase' : 'none';
	};
	// A date on its own or in a line ("12 October 2026", "Sat 7 Nov", "Nov 7", "07/11/2026", "2026-11-07"): a day beside a month, or
	// a numeric date.
	const DATE = /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/i;
	// An amount on its own ("£21.50", "-£3", "12,50€"); a sentence that mentions one is words.
	// A percentage on its own or in a line ("-20%", "20% off").
	const PERCENT = /\d\s?%/;
	const CURRENCY = /^[-−+]?\s?([£$€]\s?\d[\d.,]*|\d[\d.,]*\s?[£$€])$/;
	const norm = ( s ) => String( s || '' ).replace( /\s+/g, ' ' ).trim();
	const cache = new Map();
	const styleOf = ( el ) => {
		if ( ! cache.has( el ) ) {
			cache.set( el, getComputedStyle( el ) );
		}
		return cache.get( el );
	};
	// Fields read through their placeholder (a locator's `placeholder`): their look is the placeholder's, their words its text.
	const standIns = new Set();
	// An element picked as the first of its group -> the group's copies of it: the same template element, drawn once per item.
	const copiesOf = new Map();
	const box = ( el ) => el.getBoundingClientRect();
	const shown = ( el ) => {
		const r = box( el );
		return r.width > 0 && r.height > 0 && 'none' !== styleOf( el ).display;
	};
	const textOf = ( el ) => norm( el.textContent );
	// Whether the line holds, as whole words in any case, words a picked control of the row shows (`sumsUpAnchor`): each of its text
	// nodes with two letters or more, so a tick or a count beside the name is not a name.
	const PICKED = '[aria-pressed="true"], [aria-checked="true"], [aria-selected="true"]';
	const namesPicked = ( line, row ) => [ ...row.querySelectorAll( PICKED ) ].some( ( picked ) => {
		const walker = document.createTreeWalker( picked, NodeFilter.SHOW_TEXT );
		for ( let node = walker.nextNode(); node; node = walker.nextNode() ) {
			const word = norm( node.textContent );
			if ( /\p{L}{2}/u.test( word ) && new RegExp( `(^|[^\\p{L}])${ word.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }($|[^\\p{L}])`, 'iu' ).test( line ) ) {
				return true;
			}
		}
		return false;
	} );
	const kindOf = ( el ) => {
		const t = textOf( el );
		if ( ! t ) {
			return 'none';
		}
		if ( CURRENCY.test( t ) ) {
			return 'currency';
		}
		if ( /^\d+$/.test( t ) ) {
			return 'count';
		}
		return /[A-Za-z]/.test( t ) ? 'words' : 'any';
	};
	const ownText = ( el ) => [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && norm( n.textContent ) );
	// The bare span the draft runtime puts around every `{{ value }}` (support.js, `sc-interp`) is no element of the draft. Where it is all its
	// holder holds, a part located on it is the holder, which carries the looks the draft states for those words (a number's `min-width`).
	const isHole = ( el ) => 'sc-interp' === el.getAttribute?.( 'class' ) && ! el.hasAttribute( 'data-dc-tpl' );
	const lift = ( el ) => ( isHole( el ) && 1 === el.parentElement.children.length ? el.parentElement : el );
	// Turned by at least half a degree: the angle of the element's own transform matrix.
	const isTilted = ( el ) => {
		const [ a, b ] = ( /^matrix\(([^)]+)\)/.exec( styleOf( el ).transform )?.[ 1 ] || '1,0' ).split( ',' ).map( Number );
		return Math.abs( Math.atan2( b, a ) * 180 / Math.PI ) >= 0.5;
	};
	// The box a tilted element holds in its layout, about the same middle: its drawn bounds (`box`) reach out to its turned corners.
	const flatOf = ( el, r ) => {
		const [ w, h ] = [ el.offsetWidth, el.offsetHeight ];
		return { w, h, x: Math.round( r.left + window.scrollX + ( r.width - w ) / 2 ), y: Math.round( r.top + window.scrollY + ( r.height - h ) / 2 ) };
	};
	// Whether the element's words are drawn struck through: a line-through on it or on an element holding it, since a text decoration
	// draws across every in-flow descendant (the runtime wraps a struck price's words in a span of their own).
	const isStruck = ( el ) => {
		for ( let at = el; at && at !== document.body; at = at.parentElement ) {
			if ( /\bline-through\b/.test( getComputedStyle( at ).textDecorationLine ) ) {
				return true;
			}
		}
		return false;
	};
	const roleOf = ( el ) => {
		const explicit = el.getAttribute( 'role' );
		if ( explicit ) {
			return explicit;
		}
		const tag = el.tagName.toLowerCase();
		const type = ( el.getAttribute( 'type' ) || '' ).toLowerCase();
		if ( 'a' === tag ) {
			return el.hasAttribute( 'href' ) ? 'link' : '';
		}
		if ( 'input' === tag ) {
			return { checkbox: 'checkbox', radio: 'radio', range: 'slider', submit: 'button', button: 'button' }[ type ] || 'textbox';
		}
		return { button: 'button', select: 'combobox', textarea: 'textbox', fieldset: 'group', aside: 'complementary', nav: 'navigation', ul: 'list', li: 'listitem', form: 'form', dialog: 'dialog', img: 'img', h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading', legend: 'legend', label: 'label' }[ tag ] || '';
	};
	const hasImage = ( el ) => 'img' === el.tagName.toLowerCase() || 'svg' === el.tagName.toLowerCase() || ( styleOf( el ).backgroundImage && 'none' !== styleOf( el ).backgroundImage );
	const isControl = ( el ) => {
		const tag = el.tagName.toLowerCase();
		return 'button' === tag || 'input' === tag || 'select' === tag || 'textarea' === tag || ( 'a' === tag && el.hasAttribute( 'href' ) ) || 'button' === el.getAttribute( 'role' );
	};
	const drawn = ( el, side ) => parseFloat( styleOf( el )[ `border${ side }Width` ] ) > 0 && ! [ 'none', 'hidden' ].includes( styleOf( el )[ `border${ side }Style` ] );
	const isRule = ( el ) => {
		if ( 'hr' === el.tagName.toLowerCase() ) {
			return true;
		}
		const r = box( el );
		if ( ! textOf( el ) && ! el.children.length && r.height <= 3 && r.width > 40 ) {
			return true;
		}
		return ( drawn( el, 'Top' ) || drawn( el, 'Bottom' ) ) && ! ( drawn( el, 'Top' ) && drawn( el, 'Right' ) && drawn( el, 'Bottom' ) && drawn( el, 'Left' ) );
	};
	// A vertical line the draft draws (the line joining a form's numbered steps): an empty strip at most 3px wide and over 16px tall, an
	// element with a left or right border but not a border on every side, or one whose ::before or ::after draws either of those as an
	// absolutely placed line.
	const isVRule = ( el ) => {
		const r = box( el );
		if ( ! textOf( el ) && ! el.children.length && r.width <= 3 && r.height > 16 ) {
			return true;
		}
		if ( ( drawn( el, 'Left' ) || drawn( el, 'Right' ) ) && ! ( drawn( el, 'Top' ) && drawn( el, 'Right' ) && drawn( el, 'Bottom' ) && drawn( el, 'Left' ) ) && r.height > 16 ) {
			return true;
		}
		return [ '::before', '::after' ].some( ( which ) => {
			const p = getComputedStyle( el, which );
			if ( 'none' === p.content || 'normal' === p.content || 'absolute' !== p.position ) {
				return false;
			}
			const side = ( n ) => parseFloat( p[ `border${ n }Width` ] ) > 0 && ! [ 'none', 'hidden' ].includes( p[ `border${ n }Style` ] );
			const strip = parseFloat( p.width ) <= 3 && parseFloat( p.height ) > 16;
			const edge = ( side( 'Left' ) || side( 'Right' ) ) && ! ( side( 'Top' ) && side( 'Bottom' ) ) && parseFloat( p.height ) > 16;
			return strip || edge;
		} );
	};
	// A pill: a fill of its own (a background colour that is not transparent) with corners rounded to at least 40% of its height.
	const paintOf = ( el ) => {
		const style = getComputedStyle( el );
		return style.backgroundColor + '|' + style.borderTopColor;
	};
	const paintsOdd = ( el ) => {
		const others = [ ...( el.parentElement?.children ?? [] ) ].filter( ( s ) => s !== el && s.tagName === el.tagName );
		return others.length > 1 && others.every( ( s ) => paintOf( s ) === paintOf( others[ 0 ] ) ) && paintOf( el ) !== paintOf( others[ 0 ] );
	};
	const isPill = ( el ) => {
		const s = styleOf( el );
		const bg = s.backgroundColor;
		if ( ! bg || 'transparent' === bg || /^rgba\([^)]*,\s*0\)$/.test( bg ) ) {
			return false;
		}
		const h = box( el ).height;
		return h > 0 && parseFloat( s.borderTopLeftRadius ) >= 0.4 * h;
	};
	// A box: a background colour of its own (not transparent) or a border drawn on any side. A gradient or picture alone is not a fill, so a
	// wordmark laid over a photo on a fading scrim is not a box, and a badge with a fill or an outline is.
	const isBoxed = ( el ) => {
		const bg = styleOf( el ).backgroundColor;
		const filled = !! bg && 'transparent' !== bg && ! /^rgba\([^)]*,\s*0\)$/.test( bg );
		return filled || [ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => drawn( el, side ) );
	};
	// Whether the middle of an element lies inside an anchor element's box and the element takes no more than 60% of its area, so it is a
	// label drawn over it (a heart on a photo, whether the heart is inside the photo's link or beside it), never a layer covering it
	// (a "photo to come" panel).
	const sitsOver = ( el, a ) => {
		const r = box( el );
		const b = box( a );
		const x = r.left + r.width / 2;
		const y = r.top + r.height / 2;
		return r.width > 0 && r.height > 0 && r.width * r.height <= 0.6 * b.width * b.height && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
	};
	// Whether an element sits in the same row as an anchor element: they share a parent, or the anchor sits one wrapper down (a title
	// inside its link), and neither holds the other.
	const isBeside = ( el, a ) => a !== el && ! a.contains( el ) && ! el.contains( a ) && ( a.parentElement === el.parentElement || a.parentElement?.parentElement === el.parentElement );
	const signature = ( el ) => `${ el.tagName }|${ [ ...el.children ].map( ( c ) => c.tagName ).join( ',' ) }`;
	const repeats = ( el ) => !! el.parentElement && [ ...el.parentElement.children ].some( ( s ) => s !== el && signature( s ) === signature( el ) );
	// The last path segment of a link's target, without its query or fragment ("Checkout.dc.html" for "../Checkout.dc.html?x=1").
	const fileOf = ( href ) => {
		try {
			return decodeURIComponent( String( href ).split( '#' )[ 0 ].split( '?' )[ 0 ].split( '/' ).pop() );
		} catch ( e ) {
			return '';
		}
	};
	// The click handler the draft's own template gives an element ({ dc, handler }, from `sc-camel-on-click="{{ name }}"` on the template
	// element its data-dc-tpl stamps), or null. The page bridge window.__dcAnnotatedTemplate serves each component's stamped template.
	const tplDocs = new Map();
	const handlers = new Map();
	const handlerOfEl = ( el ) => {
		if ( handlers.has( el ) ) {
			return handlers.get( el );
		}
		let found = null;
		const n = el.getAttribute( 'data-dc-tpl' );
		if ( n && 'function' === typeof window.__dcAnnotatedTemplate ) {
			const host = el.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' );
			const comp = ! host || 'Root' === host ? ( 'function' === typeof window.__dcRootName ? window.__dcRootName() : spec.rootName ) : host;
			if ( comp && ! tplDocs.has( comp ) ) {
				const t = document.createElement( 'template' );
				t.innerHTML = window.__dcAnnotatedTemplate( comp ) || '';
				tplDocs.set( comp, t.content );
			}
			const src = comp ? tplDocs.get( comp ).querySelector( `[data-dc-tpl="${ CSS.escape( n ) }"]` ) : null;
			const name = /^\s*\{\{\s*([^}\s]+)\s*\}\}\s*$/.exec( src?.getAttribute( 'sc-camel-on-click' ) || '' )?.[ 1 ];
			found = name ? { dc: comp, handler: name } : null;
		}
		handlers.set( el, found );
		return found;
	};
	const ancestors = ( el ) => {
		const out = [];
		for ( let p = el.parentElement; p; p = p.parentElement ) {
			out.push( p );
		}
		return out;
	};
	const isModal = ( el ) => [ 'dialog', 'alertdialog' ].includes( el.getAttribute( 'role' ) ) || 'true' === el.getAttribute( 'aria-modal' ) || 'dialog' === el.tagName.toLowerCase();
	const isPanel = ( el ) => 'fixed' === styleOf( el ).position || 'dialog' === el.getAttribute( 'role' ) || 'true' === el.getAttribute( 'aria-modal' ) || 'dialog' === el.tagName.toLowerCase();
	const scopes = new Map();
	const scopeOf = ( el ) => {
		if ( ! scopes.has( el ) ) {
			scopes.set( el, scopeUncached( el ) );
		}
		return scopes.get( el );
	};
	const scopeUncached = ( el ) => {
		const up = [ el, ...ancestors( el ) ];
		if ( up.some( isPanel ) ) {
			return 'overlay';
		}
		return up.some( ( a ) => [ 'HEADER', 'FOOTER' ].includes( a.tagName ) ) ? 'chrome' : 'page';
	};
	const descendants = ( root ) => [ ...root.querySelectorAll( '*' ) ];
	// What an element holds that sits in its own scope: a page element never counts the header, footer or fixed panel inside it.
	const held = ( el ) => {
		const scope = scopeOf( el );
		return descendants( el ).filter( ( d ) => scopeOf( d ) === scope );
	};
	const stampOf = ( el ) => ( { tpl: el.getAttribute( 'data-dc-tpl' ), host: el.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' ) ?? null } );
	// The instance key of the draft element this element is (`keyOf`, the source of scripts/parity/lib/collect.mjs::tplKeyOf, the key the inventory gives it).
	// Words the draft's logic fills in are drawn in an element the template does not name: the element around it that holds the same words and nothing else is the one it names.
	const draftKeyOf = keyOf ? new Function( `return ( ${ keyOf } )` )() : null;
	// The source of scripts/parity/lib/paint.mjs::idleCentring: a centring that moves nothing on a draft element is not read, so not written.
	const idleCentring = idle ? new Function( `return ( ${ idle } )` )() : null;
	const painted = ( el, styles ) => {
		if ( idleCentring && /center$/.test( styles[ 'text-align' ] || '' ) && idleCentring( el ) ) {
			delete styles[ 'text-align' ];
		}
		return styles;
	};
	const namedOf = ( el ) => {
		const of = el.closest( '[data-dc-tpl]' );
		const inHost = of?.parentElement?.closest( '.sc-host' );
		return draftKeyOf && inHost && ( of === el || norm( of.textContent ) === norm( el.textContent ) ) ? draftKeyOf( of ) : null;
	};
	const pinned = ( pin ) => [ ...document.querySelectorAll( `[data-dc-tpl="${ CSS.escape( String( pin.tpl ) ) }"]` ) ].filter( ( el ) => stampOf( el ).host === ( pin.host ?? null ) && shown( el ) );
	const anchorEls = ( name ) => ( spec.pins?.[ name ] ? pinned( spec.pins[ name ] ) : locate( spec.anchors[ name ], `a:${ name }` ) );
	const memo = new Map();
	// Where an element sits against an anchor's element `a` in the document: -1 before it, 1 after it (the locator's `from` scope keeps
	// the comparison within one box, and `pick` takes the nearest).
	const sideOf = ( el, a ) => ( el.compareDocumentPosition( a ) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1 );
	// Whether the shop parts record locates the element for one of these part ids (its template key in its own component).
	const stampedAs = ( el, ids ) => {
		const keys = [ ...[].concat( ids ).flatMap( ( id ) => spec.shopParts?.[ id ] || [] ) ];
		const tpl = el.getAttribute( 'data-dc-tpl' );
		const host = el.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' );
		return !! tpl && keys.some( ( k ) => String( k.tpl ) === tpl && ( k.dc === spec.rootName ? [ 'Root', spec.rootName ].includes( host ) : k.dc === host ) );
	};

	// Whether the record names any element for one of these part ids.
	const recordedFor = ( ids ) => [].concat( ids ).some( ( id ) => ( spec.shopParts?.[ id ] || [] ).length );

	function test( el, m ) {
		if ( ! m ) {
			return true;
		}
		const tag = el.tagName.toLowerCase();
		if ( m.tag && ! m.tag.includes( tag ) ) {
			return false;
		}
		if ( m.inputType ) {
			if ( 'input' !== tag || ! m.inputType.includes( ( el.getAttribute( 'type' ) || '' ).toLowerCase() ) ) {
				return false;
			}
		}
		if ( m.role && ! m.role.includes( roleOf( el ) ) ) {
			return false;
		}
		if ( m.autocomplete ) {
			const tokens = norm( el.getAttribute( 'autocomplete' ) || el.getAttribute( 'sc-camel-auto-complete' ) ).split( ' ' ).filter( Boolean );
			const ok = true === m.autocomplete ? tokens.some( ( t ) => ! [ 'off', 'on' ].includes( t ) ) : tokens.some( ( t ) => m.autocomplete.includes( t ) );
			if ( ! ok ) {
				return false;
			}
		}
		if ( m.inputMode && ! m.inputMode.includes( norm( el.getAttribute( 'inputmode' ) ) ) ) {
			return false;
		}
		// A control the page paints itself (`appearance: none`), whose box is what it draws; a browser's own control is not one.
		if ( undefined !== m.restyled && ( 'none' === styleOf( el ).appearance ) !== m.restyled ) {
			return false;
		}
		if ( m.position && ! m.position.includes( styleOf( el ).position ) ) {
			return false;
		}
		if ( undefined !== m.tilted && isTilted( el ) !== m.tilted ) {
			return false;
		}
		if ( undefined !== m.cut && /^polygon\(/.test( styleOf( el ).clipPath ) !== m.cut ) {
			return false;
		}
		if ( 'image' === m.paint && ! hasImage( el ) ) {
			return false;
		}
		if ( m.text && kindOf( el ) !== m.text ) {
			return false;
		}
		// A star rating: a row of star glyphs (its words may follow), or an element its label names as a rating.
		if ( undefined !== m.rating && ( /^[\u2605\u2606\u2B50\u2729\u272D]{3,}/.test( textOf( el ) ) || /\bout of 5\b|\bstars?\b|\brat(?:ed|ing)\b/i.test( el.getAttribute( 'aria-label' ) || '' ) ) !== m.rating ) {
			return false;
		}
		if ( undefined !== m.ownText && ownText( el ) !== m.ownText ) {
			return false;
		}
		if ( m.mentions && ! `${ textOf( el ) } ${ el.getAttribute( 'placeholder' ) || '' }`.toLowerCase().includes( m.mentions.toLowerCase() ) ) {
			return false;
		}
		if ( undefined !== m.square ) {
			const r = box( el );
			if ( ( !! r.width && r.width / r.height >= 0.8 && r.width / r.height <= 1.25 ) !== !! m.square ) {
				return false;
			}
		}
		if ( undefined !== m.modal && isModal( el ) !== m.modal ) {
			return false;
		}
		if ( undefined !== m.upper && ( 'uppercase' === styleOf( el ).textTransform ) !== m.upper ) {
			return false;
		}
		if ( m.noAnchor && anchorEls( m.noAnchor ).length ) {
			return false;
		}
		if ( m.alongFoot && ! ( 'fixed' === styleOf( el ).position && '0px' === styleOf( el ).bottom && box( el ).width > 2 * box( el ).height ) ) {
			return false;
		}
		if ( m.stripBesidePhoto ) {
			const strip = el.parentElement;
			const { photo, thumb } = m.stripBesidePhoto;
			if ( box( el ).width < thumb || ! [ ...( strip?.parentElement?.children || [] ) ].some( ( s ) => s !== strip && test( s, { square: true } ) && box( s ).width >= Math.max( photo, 2 * box( el ).width ) ) ) {
				return false;
			}
		}
		if ( undefined !== m.repeats && repeats( el ) !== m.repeats ) {
			return false;
		}
		if ( m.minSiblings && ( ! el.parentElement || [ ...el.parentElement.children ].filter( ( s ) => s !== el && signature( s ) === signature( el ) ).length < m.minSiblings ) ) {
			return false;
		}
		if ( m.minChildren && el.children.length < m.minChildren ) {
			return false;
		}
		if ( undefined !== m.maxChildren && el.children.length > m.maxChildren ) {
			return false;
		}
		if ( m.type && ! m.type.includes( ( el.getAttribute( 'type' ) || '' ).toLowerCase() ) ) {
			return false;
		}
		if ( m.shopPart && ! stampedAs( el, m.shopPart ) ) {
			return false;
		}
		if ( m.shopPartWhenRecorded && recordedFor( m.shopPartWhenRecorded ) && ! stampedAs( el, m.shopPartWhenRecorded ) ) {
			return false;
		}
		if ( m.notShopPart && stampedAs( el, m.notShopPart ) ) {
			return false;
		}
		if ( undefined !== m.onlyChild && ( 1 === el.parentElement?.children.length ) !== m.onlyChild ) {
			return false;
		}
		if ( undefined !== m.hasDate && [ ...el.querySelectorAll( '*' ) ].some( ( d ) => ! d.children.length && DATE.test( textOf( d ) ) ) !== m.hasDate ) {
			return false;
		}
		if ( undefined !== m.leadingWords && LEADING.test( textOf( el ) ) !== m.leadingWords ) {
			return false;
		}
		if ( undefined !== m.hasAmount && AMOUNT.test( textOf( el ) ) !== m.hasAmount ) {
			return false;
		}
		if ( undefined !== m.hasPercent && PERCENT.test( textOf( el ) ) !== m.hasPercent ) {
			return false;
		}
		if ( undefined !== m.struck && isStruck( el ) !== m.struck ) {
			return false;
		}
		if ( m.not && [].concat( m.not ).some( ( n ) => test( el, n ) ) ) {
			return false;
		}
		if ( m.anyOf && ! m.anyOf.some( ( n ) => test( el, n ) ) ) {
			return false;
		}
		if ( undefined !== m.boxed && isBoxed( el ) !== m.boxed ) {
			return false;
		}
		if ( undefined !== m.firstSibling && ( null === el.previousElementSibling ) !== m.firstSibling ) {
			return false;
		}
		if ( m.overAnchor && ! anchorEls( m.overAnchor ).some( ( a ) => a !== el && sitsOver( el, a ) ) ) {
			return false;
		}
		if ( m.besideAnchor && ! anchorEls( m.besideAnchor ).some( ( a ) => isBeside( el, a ) ) ) {
			return false;
		}
		if ( m.precedesAnchor && ! anchorEls( m.precedesAnchor ).some( ( a ) => a !== el && ( a.parentElement === el.parentElement || a.parentElement?.parentElement === el.parentElement?.parentElement ) && ( el.compareDocumentPosition( a ) & Node.DOCUMENT_POSITION_FOLLOWING ) && ! el.contains( a ) ) ) {
			return false;
		}
		if ( m.notPrecedesAnchor && anchorEls( m.notPrecedesAnchor ).some( ( a ) => a !== el && ( a.parentElement === el.parentElement || a.parentElement?.parentElement === el.parentElement?.parentElement ) && ( el.compareDocumentPosition( a ) & Node.DOCUMENT_POSITION_FOLLOWING ) && ! el.contains( a ) ) ) {
			return false;
		}
		if ( m.beforeAnchor && ! anchorEls( m.beforeAnchor ).some( ( a ) => sideOf( el, a ) < 0 ) ) {
			return false;
		}
		if ( m.afterAnchor && ! anchorEls( m.afterAnchor ).some( ( a ) => sideOf( el, a ) > 0 ) ) {
			return false;
		}
		if ( m.followsAnchor && ! anchorEls( m.followsAnchor ).some( ( a ) => a !== el && ( a.parentElement === el.parentElement || a.parentElement?.parentElement === el.parentElement ) && ( el.compareDocumentPosition( a ) & Node.DOCUMENT_POSITION_PRECEDING ) && ! a.contains( el ) ) ) {
			return false;
		}
		if ( m.sumsUpAnchor && ! ( /\d/.test( textOf( el ) ) && anchorEls( m.sumsUpAnchor ).some( ( a ) => a !== el && ( a.parentElement === el.parentElement || a.parentElement?.parentElement === el.parentElement ) && ( el.compareDocumentPosition( a ) & Node.DOCUMENT_POSITION_PRECEDING ) && ! a.contains( el ) && namesPicked( textOf( el ), a ) ) ) ) {
			return false;
		}
		if ( m.lacksAnchor && anchorEls( m.lacksAnchor ).some( ( a ) => el.contains( a ) ) ) {
			return false;
		}
		if ( m.echoesAnchor && ! ( textOf( el ) && anchorEls( m.echoesAnchor ).some( ( a ) => a !== el && ! a.contains( el ) && [ textOf( a ), norm( a.getAttribute( 'aria-label' ) ), norm( a.getAttribute( 'title' ) ) ].some( ( t ) => t && t.toLowerCase() === textOf( el ).toLowerCase() ) ) ) ) {
			return false;
		}
		if ( undefined !== m.ariaExpanded && el.hasAttribute( 'aria-expanded' ) !== m.ariaExpanded ) {
			return false;
		}
		if ( undefined !== m.ariaOn && [ 'aria-pressed', 'aria-checked', 'aria-selected' ].some( ( a ) => 'true' === el.getAttribute( a ) ) !== m.ariaOn ) {
			return false;
		}
		if ( undefined !== m.oddPaint && paintsOdd( el ) !== m.oddPaint ) {
			return false;
		}
		if ( undefined !== m.ariaCurrent && ( el.hasAttribute( 'aria-current' ) && 'false' !== el.getAttribute( 'aria-current' ) ) !== m.ariaCurrent ) {
			return false;
		}
		if ( undefined !== m.pill && isPill( el ) !== m.pill ) {
			return false;
		}
		if ( m.firstChild && ! ( el.firstElementChild && test( el.firstElementChild, m.firstChild ) ) ) {
			return false;
		}
		if ( m.allChildren && ! [ ...el.children ].every( ( k ) => test( k, m.allChildren ) ) ) {
			return false;
		}
		if ( undefined !== m.rule && isRule( el ) !== m.rule ) {
			return false;
		}
		if ( undefined !== m.vrule && isVRule( el ) !== m.vrule ) {
			return false;
		}
		if ( m.inAnchor && ! anchorEls( m.inAnchor ).some( ( a ) => a.contains( el ) ) ) {
			return false;
		}
		if ( m.notInAnchor && [].concat( m.notInAnchor ).flatMap( anchorEls ).some( ( a ) => a.contains( el ) ) ) {
			return false;
		}
		if ( m.notAnchor && anchorEls( m.notAnchor ).includes( el ) ) {
			return false;
		}
		if ( m.parentOfAnchor && ! anchorEls( m.parentOfAnchor ).some( ( a ) => a.parentElement === el ) ) {
			return false;
		}
		if ( m.holdsAnchor && ! [].concat( m.holdsAnchor ).every( ( name ) => anchorEls( name ).some( ( a ) => el !== a && el.contains( a ) ) ) ) {
			return false;
		}
		if ( m.spansAnchor && ! anchorEls( m.spansAnchor ).some( ( a ) => el !== a && a.contains( el ) && el.getBoundingClientRect().width >= a.clientWidth - 1 ) ) {
			return false;
		}
		if ( m.labelFor && ! ( el.getAttribute( 'for' ) && anchorEls( m.labelFor ).some( ( a ) => a.id === el.getAttribute( 'for' ) ) ) ) {
			return false;
		}
		if ( m.childText ) {
			const kids = [ ...el.children ];
			if ( kids.length !== m.childText.length || ! kids.every( ( k, i ) => 'any' === m.childText[ i ] || kindOf( k ) === m.childText[ i ] ) ) {
				return false;
			}
		}
		if ( undefined !== m.clickable && ( isControl( el ) || !! handlerOfEl( el ) || el.hasAttribute( 'onclick' ) || 'pointer' === styleOf( el ).cursor ) !== m.clickable ) {
			return false;
		}
		if ( undefined !== m.control && isControl( el ) !== m.control ) {
			return false;
		}
		// The count of a listing: the first whole number in its text equals how many elements an anchor locates (the shop's
		// cards), and it is not inside one of them.
		if ( m.countOf ) {
			const many = anchorEls( m.countOf );
			const n = /\d+/.exec( textOf( el ) );
			if ( ! many.length || ! n || Number( n[ 0 ] ) !== many.length || many.some( ( a ) => a.contains( el ) ) ) {
				return false;
			}
		}
		if ( m.linksTo ) {
			const roles = [].concat( m.linksTo );
			const want = roles.map( ( role ) => pages[ role ] ).filter( Boolean );
			const routed = roles.flatMap( ( role ) => spec.routeHandlers?.[ role ] || [] );
			const near = [ el, ...held( el ) ];
			const byFile = want.length && near.some( ( a ) => 'a' === a.tagName.toLowerCase() && a.hasAttribute( 'href' ) && want.includes( fileOf( a.getAttribute( 'href' ) ) ) );
			const byHandler = ! byFile && routed.length && near.some( ( a ) => {
				const h = handlerOfEl( a );
				return h && routed.some( ( r ) => r.dc === h.dc && r.handler === h.handler );
			} );
			if ( ! byFile && ! byHandler ) {
				return false;
			}
		}
		if ( m.hasMany && held( el ).filter( ( d ) => test( d, m.hasMany.match ) ).length < m.hasMany.atLeast ) {
			return false;
		}
		if ( m.has && ! held( el ).some( ( d ) => test( d, m.has ) ) ) {
			return false;
		}
		if ( m.hasAll && ! m.hasAll.every( ( h ) => held( el ).some( ( d ) => test( d, h ) ) ) ) {
			return false;
		}
		if ( m.lacks && held( el ).some( ( d ) => test( d, m.lacks ) ) ) {
			return false;
		}
		if ( m.inside && ! ancestors( el ).some( ( a ) => test( a, m.inside ) ) ) {
			return false;
		}
		if ( m.notInside && ancestors( el ).some( ( a ) => test( a, m.notInside ) ) ) {
			return false;
		}
		return true;
	}

	function related( el, rel ) {
		if ( Array.isArray( rel ) ) {
			return rel.reduce( ( cur, step ) => ( cur ? related( cur, step ) : null ), el );
		}
		if ( ! rel || 'self' === rel ) {
			return el;
		}
		if ( 'parent' === rel ) {
			return lift( el ).parentElement;
		}
		const deepen = ( e, on ) => {
			let cur = e;
			while ( on && cur && 1 === cur.children.length && ! ownText( cur ) ) {
				cur = cur.children[ 0 ];
			}
			return cur;
		};
		if ( 'label' === rel ) {
			const id = el.getAttribute( 'id' );
			const byFor = id ? document.querySelector( `label[for="${ CSS.escape( id ) }"]` ) : null;
			if ( byFor ) {
				return byFor;
			}
			const wrapped = el.closest( 'label' );
			if ( wrapped ) {
				return wrapped;
			}
			const ref = el.getAttribute( 'aria-labelledby' );
			return ref ? document.getElementById( ref.split( ' ' )[ 0 ] ) : null;
		}
		if ( 'wrapper' === rel ) {
			let cur = el;
			const holdsOne = ( e ) => [ ...e.querySelectorAll( 'input:not([type=hidden]), select, textarea, button' ) ].length <= 1;
			while ( cur.parentElement && 'BODY' !== cur.parentElement.tagName && holdsOne( cur.parentElement ) ) {
				cur = cur.parentElement;
			}
			return cur;
		}
		if ( undefined !== rel.sibling ) {
			const sib = rel.sibling < 0 ? el.previousElementSibling : el.nextElementSibling;
			return sib ? deepen( sib, rel.deepest ) : null;
		}
		if ( undefined !== rel.childIndex ) {
			const kids = [ ...el.children ];
			return deepen( kids.at( rel.childIndex ), rel.deepest ) || null;
		}
		if ( rel.child ) {
			const hit = held( el ).find( ( d ) => test( d, rel.child ) );
			return hit ? deepen( hit, rel.deepest ) : null;
		}
		if ( rel.ancestor ) {
			return ancestors( el ).find( ( a ) => test( a, rel.ancestor ) ) || null;
		}
		if ( rel.climb ) {
			let cur = el;
			while ( cur.parentElement && 'BODY' !== cur.parentElement.tagName && 1 === [ ...cur.parentElement.children ].filter( shown ).length && test( cur.parentElement, rel.climb ) ) {
				cur = cur.parentElement;
			}
			return cur;
		}
		if ( rel.rowUp ) {
			const stop = anchorEls( rel.rowUp );
			const isRow = ( e ) => /flex/.test( styleOf( e ).display ) && ! /^column/.test( styleOf( e ).flexDirection );
			let cur = el;
			while ( cur.parentElement && 'BODY' !== cur.parentElement.tagName && ! stop.includes( cur ) && ! stop.includes( cur.parentElement ) && isRow( cur.parentElement ) ) {
				cur = cur.parentElement;
			}
			return cur;
		}
		return null;
	}

	// The elements holding a part's elements (a locator's holderOf): `all` the smallest element strictly holding every one of them,
	// `each` for each the largest element holding it and none of the others (none where its parent already holds another).
	function holdersOf( els, of ) {
		if ( ! els.length ) {
			return [];
		}
		if ( 'all' === of ) {
			let a = els[ 0 ].parentElement;
			while ( a && a !== document.body && ! els.every( ( e ) => a.contains( e ) ) ) {
				a = a.parentElement;
			}
			return a && a !== document.body ? [ a ] : [];
		}
		const out = [];
		for ( const e of els ) {
			let a = e;
			while ( a.parentElement && a.parentElement !== document.body && ! els.some( ( o ) => o !== e && a.parentElement.contains( o ) ) ) {
				a = a.parentElement;
			}
			a !== e && shown( a ) && ! out.includes( a ) && out.push( a );
		}
		return out;
	}

	function narrowed( hits, loc ) {
		let out = hits;
		if ( loc.smallest ) {
			// Words the draft's logic fills in sit in an element the template does not name (a bare span): where the template's element round it
			// holds the same words and matches too, that one is the smallest (a count's disc, never the digit inside it).
			out = out.filter( ( el ) => {
				const of = el.hasAttribute( 'data-dc-tpl' ) ? null : el.closest( '[data-dc-tpl]' );
				return ! ( of && out.includes( of ) && norm( of.textContent ) === norm( el.textContent ) );
			} );
			out = out.filter( ( a ) => ! out.some( ( b ) => b !== a && a.contains( b ) ) );
		}
		if ( loc.largest ) {
			out = out.filter( ( a ) => ! out.some( ( b ) => b !== a && b.contains( a ) ) );
		}
		return out;
	}

	// The text elements that start a line of their own. One drawn in line with the words round it (an emphasised word, an inline quantity, an
	// item of a flex row) is part of that run; one that draws as a box of its own (a note set to display:block in the same label) is the next line.
	function inLine( el ) {
		const box = el.parentElement && getComputedStyle( el.parentElement );
		return /^(inline|contents)/.test( getComputedStyle( el ).display ) || ( /flex$/.test( box?.display ?? '' ) && box.flexDirection.startsWith( 'row' ) );
	}

	function ownLines( hits ) {
		return hits.filter( ( a ) => {
			for ( let el = a; el.parentElement && inLine( el ); ) {
				el = el.parentElement;
				if ( hits.includes( el ) ) {
					return false;
				}
			}
			return true;
		} );
	}

	function pickFrom( hits, loc ) {
		let out = narrowed( hits, loc );
		const group = out;
		for ( const pick of Array.isArray( loc.pick ) ? loc.pick : [ loc.pick ] ) {
			if ( 'first' === pick ) {
				out = out.slice( 0, 1 );
			} else if ( 'last' === pick ) {
				out = out.slice( -1 );
			} else if ( 'allButLast' === pick ) {
				out = out.slice( 0, -1 );
			} else if ( 'allButFirst' === pick ) {
				out = out.slice( 1 );
			} else if ( pick && undefined !== pick.index ) {
				// A position among text elements counts lines of words, not the elements inside one.
				out = ( true === loc.match?.ownText ? ownLines( out ) : out ).slice( pick.index, pick.index + 1 );
			}
		}
		const tpl = 'first' === loc.pick && out[ 0 ]?.getAttribute( 'data-dc-tpl' );
		tpl && copiesOf.set( out[ 0 ], group.filter( ( el ) => tpl === el.getAttribute( 'data-dc-tpl' ) && shown( el ) ) );
		return out;
	}

	function locate( loc, key ) {
		if ( memo.has( key ) ) {
			return memo.get( key );
		}
		// A locator that reaches itself through fromPart or holderOf finds nothing rather than looping.
		memo.set( key, [] );
		let done;
		if ( loc.css ) {
			try {
				done = [ ...document.querySelectorAll( loc.css ) ].filter( shown );
			} catch ( e ) {
				done = [];
			}
		} else if ( loc.holderOf ) {
			const held = locate( spec.parts[ loc.holderOf.part ] || {}, `p:${ loc.holderOf.part }` );
			done = undefined === loc.holderOf.holds || held.length === loc.holderOf.holds ? holdersOf( held, loc.holderOf.of ) : [];
		} else if ( loc.besidePart ) {
			done = [];
			for ( const e of locate( spec.parts[ loc.besidePart.part ] || {}, `p:${ loc.besidePart.part }` ) ) {
				let x = loc.besidePart.side < 0 ? e.previousElementSibling : e.nextElementSibling;
				while ( x && ! ( shown( x ) && test( x, loc.match ) ) ) {
					x = loc.besidePart.side < 0 ? x.previousElementSibling : x.nextElementSibling;
				}
				x && ! done.includes( x ) && done.push( x );
			}
		} else if ( loc.sameAs ) {
			done = spec.anchors[ loc.sameAs ] || spec.pins?.[ loc.sameAs ] ? anchorEls( loc.sameAs ) : locate( spec.parts[ loc.sameAs ], `p:${ loc.sameAs }` );
			// `when`: the part is that element only where it passes the matcher (the words before a price, which the block prints as a
			// part of its own, are drawn only where the draft's price has some).
			loc.when && ( done = done.filter( ( el ) => test( el, loc.when ) ) );
		} else if ( loc.any ) {
			done = [];
			for ( const [ i, alt ] of loc.any.entries() ) {
				done = locate( alt, `${ key }#${ i }` );
				if ( done.length ) {
					// A branch marked `fallback` stands in for a part the draft does not draw (the line itself where no rule divides the lines):
					// its elements are read for their look, and each carries `fallback`, so nothing treats the part as drawn.
					alt.fallback && ( done = Object.assign( [ ...done ], { fallback: true } ) );
					alt.only && ( done = Object.assign( [ ...done ], { only: alt.only }, done.fallback ? { fallback: true } : {} ) );
					// A branch marked `borrowed` reads an element that is not the part's own box (lib/fill-part-look.mjs: space only).
					alt.borrowed && ( done = Object.assign( [ ...done ], done, { borrowed: true } ) );
					break;
				}
			}
		} else {
			const from = loc.fromPart ? locate( spec.parts[ loc.fromPart ] || {}, `p:${ loc.fromPart }` ) : loc.from && 'page' !== loc.from ? anchorEls( loc.from ) : [ document.body ];
			const scope = loc.match?.scope || ( ! loc.fromPart && 'page' === ( loc.from || 'page' ) ? 'page' : 'any' );
			const matched = from.map( ( root ) => ( loc.self ? [ root ] : descendants( root ) ).filter( ( el ) => {
				if ( [ 'SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'NOSCRIPT' ].includes( el.tagName ) || 'x-dc' === el.tagName.toLowerCase() || ! shown( el ) ) {
					return false;
				}
				return ( 'any' === scope || scopeOf( el ) === scope ) && test( el, loc.match );
			} ) );
			const grouped = undefined === loc.expect ? matched : matched.map( ( g ) => ( g.length === loc.expect ? g : [] ) );
			let hits = [];
			if ( loc.perRoot ) {
				hits = grouped.flatMap( ( g ) => pickFrom( g, loc ) );
			} else {
				hits = pickFrom( [ ...new Set( grouped.flat() ) ], loc );
			}
			const out = [];
			for ( const el of hits ) {
				const rel = related( el, loc.rel );
				if ( rel && ! out.includes( rel ) && 'BODY' !== rel.tagName && shown( rel ) ) {
					out.push( rel );
					rel !== el && copiesOf.has( el ) && copiesOf.set( rel, copiesOf.get( el ).map( ( c ) => related( c, loc.rel ) ).filter( Boolean ) );
				} else if ( loc.placeholder && 'label' === loc.rel && norm( el.getAttribute( 'placeholder' ) ) && shown( el ) && ! out.includes( el ) ) {
					// A field the draft draws with words inside it and no label shown: the placeholder stands for the label.
					standIns.add( el );
					out.push( el );
				}
			}
			done = out.length >= ( loc.minCount || 1 ) ? out : [];
		}
		memo.set( key, done );
		return done;
	}

	// What the draft's own code states for a size property on the element (its inline style, else a stylesheet rule that matches it, else an svg's size attribute);
	// '' when the draft states none, so the computed size is the layout's and not the draft's look.
	const declared = ( el, prop ) => {
		const inline = el.style.getPropertyValue( prop );
		if ( inline ) {
			return inline;
		}
		for ( const sheet of document.styleSheets ) {
			let rules;
			try {
				rules = sheet.cssRules;
			} catch ( e ) {
				continue;
			}
			for ( const r of rules ) {
				if ( r.style && r.selectorText && r.style.getPropertyValue( prop ) && el.matches( r.selectorText ) ) {
					return r.style.getPropertyValue( prop );
				}
			}
		}
		// An svg's presentation attribute of the property's name (`<svg width="18">`), in px or a plain number. An image's width and
		// height attributes are its file's pixel size, not a size the draft states.
		const attr = 'svg' === el.localName ? /^(\d+(?:\.\d+)?)(?:px)?$/.exec( ( el.getAttribute( prop ) || '' ).trim() ) : null;
		return attr ? `${ attr[ 1 ] }px` : '';
	};
	// Every asked property's computed value, a line width that is a fraction of a px read as the draft states it.
	// eslint-disable-next-line no-new-func
	const lineStyles = lines ? new Function( `return ( ${ lines.styles } )` )() : null;
	// The properties whose value on this element fewer than half of its copies share: a value of the item (a flavour's own colour), not a look of
	// the part. Two copies alone say nothing about which of them is the odd one.
	const copiesDiffer = ( el ) => {
		const styles = ( copiesOf.get( el ) || [] ).map( ( c ) => getComputedStyle( c ) );
		const mine = getComputedStyle( el );
		return styles.length < 3 ? '' : props.filter( ( p ) => 2 * styles.filter( ( s ) => s.getPropertyValue( p ) === mine.getPropertyValue( p ) ).length < styles.length ).join( ' ' );
	};
	const ownStyles = ( el, s ) => {
		const styles = Object.fromEntries( props.map( ( p ) => [ p, s.getPropertyValue( p ) ] ) );
		return lineStyles ? lineStyles( el, styles, lines.line ) : styles;
	};
	// The longhands whose declared text is read: the sizes, and every length a fluid value can be declared for (a clamp() padding, margin,
	// type size or gap), so the resolver is given the draft's own clamp() and not the rendered px of one width (lib/part-look-resolve.mjs).
	const SIZES = [ 'width', 'height', 'min-width', 'min-height', 'max-width', 'flex-basis', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'font-size', 'line-height', 'letter-spacing', 'row-gap', 'column-gap' ];
	// A form control does not inherit its font: with no font family the draft's code states for it (inline, a matching rule, or
	// `font: inherit`), its computed family is the browser's own control font, not the draft's look. '1' then, else ''.
	// The ratio of one line box at `line-height: normal` to the font size, in the element's own font: what a draft's `normal` is as a number
	// (read only where the locator lists line-height under keepInitial, because the live block paints another line height of its own).
	const normalRatio = ( el ) => {
		const cs = getComputedStyle( el );
		const size = parseFloat( cs.fontSize );
		if ( 'normal' !== cs.lineHeight || ! ( size > 0 ) ) {
			return '';
		}
		const probe = document.createElement( 'div' );
		probe.style.cssText = 'position:absolute;visibility:hidden;left:-99999px;top:0;margin:0;padding:0;border:0;white-space:nowrap;line-height:normal';
		for ( const p of [ 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant', 'font-feature-settings', 'font-variation-settings', 'font-optical-sizing' ] ) {
			probe.style.setProperty( p, cs.getPropertyValue( p ) );
		}
		probe.textContent = 'Hg';
		document.body.appendChild( probe );
		const h = probe.getBoundingClientRect().height;
		probe.remove();
		return h > 0 ? String( Math.round( ( h / size ) * 1000 ) / 1000 ) : '';
	};
	// Whether an element holds words of its own in another font than the page's: the page's line height is one line box of the page's font, which
	// the live element inherits, so a `normal` in another font (a heading font's taller line) is a look of its own.
	const faceOf = ( el ) => getComputedStyle( el ).fontFamily.split( ',' )[ 0 ].replace( /["']/g, '' ).trim().toLowerCase();
	const otherFace = ( el ) => [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && n.textContent.trim() ) && faceOf( el ) !== faceOf( document.body );
	// The type of the words of a part whose live element holds only an element the draft stands among others (`wordsFrom`): the first one
	// inside it that passes the matcher, so a size the part's own box carries and no word wears is not read.
	const wordsFrom = ( el, loc ) => {
		const inner = [ ...el.querySelectorAll( '*' ) ].find( ( x ) => test( x, loc.wordsFrom ) );
		if ( ! inner ) {
			return {};
		}
		const own = painted( inner, ownStyles( inner, styleOf( inner ) ) );
		return {
			...Object.fromEntries( [ 'font-size', 'line-height', 'letter-spacing', 'font-family', 'font-weight', 'font-style', 'text-transform' ].filter( ( p ) => p in own ).map( ( p ) => [ p, own[ p ] ] ) ),
			...Object.fromEntries( [ 'font-size', 'line-height', 'letter-spacing' ].map( ( p ) => [ `decl:${ p }`, declared( inner, p ) ] ) ),
			'ua:font': uaFont( inner ),
			'normal:ratio': ( loc.keepInitial || [] ).includes( 'line-height' ) || otherFace( inner ) ? normalRatio( inner ) : '',
		};
	};
	// The bottom edge the draft's pinned header holds at the top of the viewport: the first sticky or fixed element in the document (0 where there is none) that
	// spans the viewport, holds no part, and is pinned to the top (a computed `top` of 0 or less), its `top` plus its height. This is the
	// number the live block's `--sgs-header-height` publishes for its own header (src/header-behaviours/view.js), so what a sticky part sits
	// below it is the offset the block adds to it (a draft that pins no header has the edge at 0, as the block publishes 0px then).
	const pinnedHeaderEdge = ( el ) => {
		const wide = innerWidth * 0.9;
		for ( const h of document.body.querySelectorAll( '*' ) ) {
			const s = getComputedStyle( h );
			const top = parseFloat( s.top );
			if ( h !== el && ! h.contains( el ) && /^(sticky|fixed)$/.test( s.position ) && Number.isFinite( top ) && top <= 0 && h.getBoundingClientRect().width >= wide && h.getBoundingClientRect().height > 0 ) {
				return top + h.getBoundingClientRect().height;
			}
		}
		return 0;
	};
	// An element the draft pins (sticky) at a px `top`: how far below the pinned header's bottom edge that is, else ''.
	const stickyBelowHeader = ( el ) => {
		const s = getComputedStyle( el );
		const top = parseFloat( s.top );
		return 'sticky' === s.position && Number.isFinite( top ) ? String( Math.round( ( top - pinnedHeaderEdge( el ) ) * 100 ) / 100 ) : '';
	};
	// The ink box of a short text glyph (a x sign drawn as the text of a button) at its own computed font, measured on a canvas 16 times
	// the size so the box is not rounded to whole pixels: '' where the node holds a drawing, an image or more than two characters.
	const glyphInk = ( el ) => {
		const text = textOf( el );
		if ( ! text || [ ...text ].length > 2 || el.querySelector( 'svg, img, canvas, picture' ) ) {
			return { w: '', h: '', line: '' };
		}
		const st = styleOf( el );
		const SCALE = 16;
		const ctx = document.createElement( 'canvas' ).getContext( '2d' );
		ctx.font = `${ st.fontStyle } ${ st.fontWeight } ${ parseFloat( st.fontSize ) * SCALE }px ${ st.fontFamily }`;
		const m = ctx.measureText( text );
		const w = ( m.actualBoundingBoxLeft + m.actualBoundingBoxRight ) / SCALE;
		const h = ( m.actualBoundingBoxAscent + m.actualBoundingBoxDescent ) / SCALE;
		// The thickness of a cross's strokes, as lib/apply-read.mjs::factsOf measures it: a row a quarter of the way down the drawn glyph
		// crosses each arm once, and an arm's thickness is that run times the sine of the arm's slope. '' where the row crosses no two runs
		// of like length.
		const font = ctx.font;
		ctx.canvas.width = Math.ceil( w * SCALE ) + 4;
		ctx.canvas.height = Math.ceil( h * SCALE ) + 4;
		ctx.font = font;
		ctx.fillText( text, m.actualBoundingBoxLeft + 2, m.actualBoundingBoxAscent + 2 );
		const row = w > 0 && h > 0 ? ctx.getImageData( 0, Math.round( 2 + ( h * SCALE ) / 4 ), ctx.canvas.width, 1 ).data : [];
		const runs = [];
		for ( let x = 0, inside = false; x < row.length / 4; x++ ) {
			const on = row[ 4 * x + 3 ] > 127;
			on && ( inside ? runs[ runs.length - 1 ]++ : runs.push( 1 ) );
			inside = on;
		}
		const crosses = 2 === runs.length && Math.min( ...runs ) >= 0.7 * Math.max( ...runs );
		return { w: String( w ), h: String( h ), line: crosses ? String( ( ( runs[ 0 ] + runs[ 1 ] ) / 2 / SCALE ) * Math.sin( Math.atan2( h, w ) ) ) : '' };
	};
	// The drawn extent of an svg on the page: the box round its shapes, with the thickness of their line. '' for any other node.
	const drawnInk = ( el ) => {
		const shapes = 'svg' === el.tagName.toLowerCase() ? [ ...el.querySelectorAll( 'path, circle, ellipse, rect, line, polyline, polygon' ) ] : [];
		if ( ! shapes.length || ! ( el.viewBox?.baseVal?.width > 0 ) ) {
			return { w: '', h: '', line: '' };
		}
		const scale = parseFloat( styleOf( el ).width ) / el.viewBox.baseVal.width;
		const at = shapes.map( ( o ) => ( { box: o.getBBox(), line: 'none' === styleOf( o ).stroke ? 0 : parseFloat( styleOf( o ).strokeWidth ) || 0 } ) );
		const extent = ( start, size ) => ( Math.max( ...at.map( ( { box, line } ) => box[ start ] + box[ size ] + line / 2 ) ) - Math.min( ...at.map( ( { box, line } ) => box[ start ] - line / 2 ) ) ) * scale;
		return { w: String( extent( 'x', 'width' ) ), h: String( extent( 'y', 'height' ) ), line: '' };
	};
	// The width of the line of the one svg a node is or holds, in the units of a viewBox `box` wide (a draft's stroke-width 1.8 on a 16-unit
	// viewBox is 2.7 on a 24-unit one): '' where the node holds no one svg, no stroked drawing element or no viewBox. A non-scaling stroke is
	// already in px, so it is taken as drawn on the svg's rendered width.
	const glyphStroke = ( el, box ) => {
		const svgs = 'svg' === el.tagName.toLowerCase() ? [ el ] : [ ...el.querySelectorAll( 'svg' ) ];
		if ( 1 !== svgs.length || ! ( box > 0 ) ) {
			return '';
		}
		const vb = svgs[ 0 ].viewBox?.baseVal;
		const line = [ svgs[ 0 ], ...svgs[ 0 ].querySelectorAll( '*' ) ].find( ( o ) => /^(?:path|circle|ellipse|rect|line|polyline|polygon)$/.test( o.localName ) && 'none' !== styleOf( o ).stroke && parseFloat( styleOf( o ).strokeWidth ) > 0 );
		const drawn = svgs[ 0 ].getBoundingClientRect().width;
		if ( ! line || ! vb || ! ( vb.width > 0 ) || ! ( drawn > 0 ) ) {
			return '';
		}
		const per = 'non-scaling-stroke' === styleOf( line ).vectorEffect ? drawn : vb.width;
		return String( Math.round( parseFloat( styleOf( line ).strokeWidth ) * box / per * 100 ) / 100 );
	};
	// The one drawing an element carries beside its words (an arrow before "All orders"), as JSON text { side, w, h, svg } for a live block that
	// draws none of its own: `side` is `before` or `after` its words, `w` and `h` the drawing's box, `svg` its markup with every paint taken from
	// the computed styles (the ink colour as #000, for a mask) and nothing but geometry and paint kept. '' where the element holds no such
	// drawing, holds two, has words inside it, has no viewBox, uses an element a mask cannot draw, or paints a colour other than its own text colour.
	// The space from one line of a part to the next, where the draft draws its lines as elements of their own with a gap between them: the live text
	// is one element with line breaks, whose line height is that whole space. '' where the line stands alone or runs on to a second line.
	const linePitch = ( el, els ) => {
		const tops = els.filter( ( e ) => e !== el && e.parentElement === el.parentElement && Math.abs( box( e ).left - box( el ).left ) < 1 ).map( ( e ) => Math.abs( box( e ).top - box( el ).top ) ).filter( ( d ) => d > 0 );
		const pitch = tops.length ? Math.min( ...tops ) : 0;
		const line = parseFloat( getComputedStyle( el ).lineHeight );
		return pitch > 0 && box( el ).height < 1.5 * ( line || 1.5 * parseFloat( getComputedStyle( el ).fontSize ) ) ? `${ Math.round( pitch * 100 ) / 100 }px` : '';
	};
	const iconMark = ( el ) => {
		const nodes = [ ...el.childNodes ].filter( ( n ) => 3 !== n.nodeType || norm( n.textContent ) );
		const svg = [ nodes[ 0 ], nodes.at( -1 ) ].find( ( n ) => 1 === n?.nodeType && 'svg' === n.localName );
		if ( ! svg || 1 !== el.querySelectorAll( 'svg' ).length || textOf( svg ) || ! textOf( el ) || ! svg.getAttribute( 'viewBox' ) ) {
			return '';
		}
		const r = box( svg );
		const ink = styleOf( svg ).color;
		let ok = r.width > 0 && r.height > 0;
		const clean = ( v ) => String( v ).replace( /[<>&"]/g, '' );
		const draw = ( n ) => {
			if ( ! /^(?:g|path|circle|ellipse|rect|line|polyline|polygon)$/.test( n.localName ) ) {
				ok = false;
				return '';
			}
			const g = styleOf( n );
			const paint = [ 'fill', 'stroke' ].map( ( p ) => {
				'none' !== g[ p ] && g[ p ] !== ink && ( ok = false );
				return `${ p }="${ 'none' === g[ p ] ? 'none' : '#000' }"`;
			} );
			const geometry = [ 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points', 'transform' ].filter( ( a ) => n.hasAttribute( a ) ).map( ( a ) => `${ a }="${ clean( n.getAttribute( a ) ) }"` );
			const line = 'none' === g.stroke ? [] : [ `stroke-width="${ parseFloat( g.strokeWidth ) }"`, `stroke-linecap="${ g.strokeLinecap }"`, `stroke-linejoin="${ g.strokeLinejoin }"` ];
			return `<${ n.localName } ${ [ ...geometry, ...paint, ...line ].join( ' ' ) }>${ [ ...n.children ].map( draw ).join( '' ) }</${ n.localName }>`;
		};
		const inner = [ ...svg.children ].map( draw ).join( '' );
		if ( ! ok || ! inner ) {
			return '';
		}
		const round = ( n ) => Math.round( n * 100 ) / 100;
		return JSON.stringify( { side: svg === nodes[ 0 ] ? 'before' : 'after', w: round( r.width ), h: round( r.height ), svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ clean( svg.getAttribute( 'viewBox' ) ) }">${ inner }</svg>` } );
	};
	const uaFont = ( el ) => ( [ 'select', 'input', 'textarea', 'button' ].includes( el.tagName.toLowerCase() ) && ! declared( el, 'font-family' ) ? '1' : '' );
	// The width a two-column grid's track gives an element at this width, '' where the track states none: the side column of a grid
	// the draft splits by unequal fractions (`1.35fr 1fr`), the smaller fraction's track by the ratio; or the column a grid fixes in px
	// beside one fluid column (`96px 1fr`), the px track the element fills. '' for anything else: one column, equal fractions
	// (`1fr 1fr`), the larger fraction's column, the fluid column beside a fixed one, or an element spanning both tracks.
	const columnTrack = ( el ) => {
		const none = { width: '', share: '' };
		const p = el.parentElement;
		if ( ! p || ! /grid/.test( styleOf( p ).display ) ) {
			return none;
		}
		// Each track is one token, a function's arguments included; `minmax(0, 1.65fr)` is its 1.65fr track.
		const declaredTracks = declared( p, 'grid-template-columns' ).match( /(?:[^\s()]|\((?:[^()]|\([^()]*\))*\))+/g ) || [];
		const fr = declaredTracks.map( ( t ) => /^(?:minmax\(\s*(?:[^,()]|\([^()]*\))+,\s*)?(\d*\.?\d+)fr\s*\)?$/.exec( t )?.[ 1 ] );
		const live = styleOf( p ).gridTemplateColumns.split( /\s+/ ).filter( ( t ) => /^[\d.]+px$/.test( t ) );
		let side;
		let part = 0;
		if ( 2 === declaredTracks.length && 1 === declaredTracks.filter( ( t ) => /^[\d.]+px$/.test( t ) ).length && 1 === fr.filter( ( n ) => undefined !== n ).length ) {
			side = declaredTracks.findIndex( ( t ) => /^[\d.]+px$/.test( t ) );
		} else if ( 2 !== fr.length || fr.some( ( n ) => undefined === n ) || parseFloat( fr[ 0 ] ) === parseFloat( fr[ 1 ] ) ) {
			return none;
		} else {
			side = parseFloat( fr[ 0 ] ) < parseFloat( fr[ 1 ] ) ? 0 : 1;
			part = parseFloat( fr[ side ] ) / ( parseFloat( fr[ 0 ] ) + parseFloat( fr[ 1 ] ) );
		}
		const own = Math.abs( parseFloat( live[ side ] ) - box( el ).width ) < 1 ? live[ side ] : null;
		if ( ! own ) {
			return none;
		}
		// A fraction track is its share of the row less the gap, at every row width; a px track is that length.
		const gap = Math.round( ( parseFloat( styleOf( p ).columnGap ) || 0 ) * 10 ) / 10;
		const row = gap ? `(100% - ${ gap }px)` : '100%';
		return { width: `${ Math.round( parseFloat( own ) * 10 ) / 10 }px`, share: part ? `calc(${ row } * ${ Math.round( part * 10000 ) / 10000 })` : '' };
	};
	const trackWidth = ( el ) => columnTrack( el ).width;
	// The gap a stack puts between its copies: the parent's row gap, when the parent lays its children out in a column (a flex column) or
	// a grid (its rows are that gap apart) and a sibling repeats this element's shape or is another copy of the part (every copy reads
	// it, the last one too). '' otherwise.
	// The row gap of a parent that lays its children out in a column (a flex column) or a grid; '' for any other parent.
	const columnGap = ( p ) => {
		const ps = styleOf( p );
		const column = ( /flex/.test( ps.display ) && /^column/.test( ps.flexDirection ) ) || /grid/.test( ps.display );
		return column && parseFloat( ps.rowGap ) > 0 ? ps.rowGap : '';
	};
	const stackGap = ( el, copies, alone = false ) => {
		const p = el.parentElement;
		if ( ! p || ( alone && ! el.nextElementSibling ) || ! ( alone || repeats( el ) || copies.some( ( c ) => c !== el && c.parentElement === p ) ) ) {
			return '';
		}
		// The gap runs to a fieldset's own box, which starts at its legend's top: its line, where the live box starts, is lower. Under a
		// part read alone, the box that drops is the one after it (a payment step followed by a note has no legend's rise below it).
		const gap = columnGap( p );
		const drop = gap ? lineDrop( alone ? el.nextElementSibling : el ) : 0;
		return drop ? `${ Math.round( ( parseFloat( gap ) + drop ) * 100 ) / 100 }px` : gap;
	};
	// The same for a copy that shares a row with something else in the stack (a postcode beside its button, two fields side by side): the
	// gap of the nearest column holding this copy's row and another copy, looked for no further than the fieldset, section or form it is in.
	const rowStackGap = ( el, copies ) => {
		const own = stackGap( el, copies );
		for ( let at = el, p = el.parentElement; ! own && p; at = p, p = p.parentElement ) {
			const gap = columnGap( p );
			if ( gap && copies.some( ( c ) => ! at.contains( c ) && p.contains( c ) ) ) {
				return gap;
			}
			if ( [ 'fieldset', 'section', 'article', 'form' ].includes( p.tagName.toLowerCase() ) ) {
				break;
			}
		}
		return own;
	};
	// The same for a part that closes a group of its own (the divider under the wallet buttons): the space below it is the space below the
	// group, the gap of the column holding the outermost box this part ends.
	const groupStackGap = ( el ) => {
		let at = el;
		while ( at.parentElement && ! at.nextElementSibling && ! columnGap( at.parentElement ) ) {
			at = at.parentElement;
		}
		return stackGap( at, [], true );
	};
	// The gap a column or grid puts above an element that follows a sibling in it (the basket's gift box under its order lines): the
	// parent's row gap. '' for the first element of its parent, or a parent laying its children out in a row.
	const gapBefore = ( el ) => {
		const p = el.parentElement;
		return p && el.previousElementSibling ? columnGap( p ) : '';
	};
	// How far an element's start edge sits inside its parent's: a search icon's distance into its box, however the draft places it.
	const startInset = ( el ) => {
		const p = el.parentElement;
		const [ b, r ] = [ p.getBoundingClientRect(), el.getBoundingClientRect() ];
		const inset = 'rtl' === styleOf( p ).direction ? b.right - r.right : r.left - b.left;
		return `${ Math.round( inset * 10 ) / 10 }px`;
	};
	// The space an element's next sibling adds below it with its own top margin, and that sibling's key: the margin itself where the two
	// margins do not collapse (a flex or grid parent, or either box inline-level), else only what it has over the element's bottom margin.
	const nextSpace = ( el ) => {
		const next = el.nextElementSibling;
		const p = el.parentElement;
		const top = next && shown( next ) ? parseFloat( styleOf( next ).marginTop ) || 0 : 0;
		if ( ! top ) {
			return { space: '', key: '' };
		}
		const apart = /flex|grid/.test( styleOf( p ).display ) || [ el, next ].some( ( x ) => /^inline/.test( styleOf( x ).display ) );
		const space = apart ? top : Math.max( 0, top - ( parseFloat( styleOf( el ).marginBottom ) || 0 ) );
		return { space: space ? `${ Math.round( space * 100 ) / 100 }px` : '', key: pathOf( next ) };
	};
	// The width of a label that shares a row laid apart with something else (`justify-content: space-between`): the whole row.
	const spreadWidth = ( el ) => {
		const p = el.parentElement;
		const ps = p && styleOf( p );
		return p && 1 < [ ...p.children ].filter( shown ).length && /flex/.test( ps.display ) && ! /^column/.test( ps.flexDirection ) && 'space-between' === ps.justifyContent ? '100%' : '';
	};
	// The space drawn between an anchor's elements inside `el` and what follows them there: from their lowest edge to the first
	// shown thing after them inside `el`. '' when they end `el`: the space to what comes after is then `el`'s own, held by
	// the settings for every such element. Null when `el` holds none of them.
	const spaceBelow = ( el, anchor ) => {
		const held = anchorEls( anchor ).filter( ( a ) => el !== a && el.contains( a ) && shown( a ) );
		if ( ! held.length ) {
			return null;
		}
		const low = held.reduce( ( a, b ) => ( box( b ).bottom > box( a ).bottom ? b : a ) );
		const bottom = box( low ).bottom;
		for ( let at = low; at !== el; at = at.parentElement ) {
			for ( let next = at.nextElementSibling; next; next = next.nextElementSibling ) {
				if ( shown( next ) && ! /absolute|fixed/.test( styleOf( next ).position ) && box( next ).height && box( next ).top >= bottom - 1 ) {
					return `${ Math.max( 0, Math.round( ( box( next ).top - bottom ) * 100 ) / 100 ) }px`;
				}
			}
		}
		return '';
	};
	// The gap a column or grid puts below an element that a later sibling follows: the parent's row gap. '' for the last element of its
	// parent, or a parent laying its children out in a row.
	const gapBelow = ( el ) => {
		const p = el.parentElement;
		return p && el.nextElementSibling ? columnGap( p ) : '';
	};
	// The legend a browser draws into a fieldset's top border: its first legend child, in flow. Null for any other box.
	const drawnLegend = ( box ) => {
		const legend = 'fieldset' === box.tagName.toLowerCase() ? [ ...box.children ].find( ( c ) => 'legend' === c.tagName.toLowerCase() ) : null;
		return legend && shown( legend ) && 'none' === styleOf( legend ).cssFloat && ! /absolute|fixed/.test( styleOf( legend ).position ) ? legend : null;
	};
	// How far below a fieldset's own box the browser draws its top line: the line runs through the middle of the legend, so a legend
	// taller than the line pushes it down by half the difference. 0 for any box with no drawn legend.
	const lineDrop = ( el ) => {
		const legend = drawnLegend( el );
		const bw = parseFloat( styleOf( el ).borderTopWidth ) || 0;
		return legend && bw ? Math.max( 0, ( box( legend ).height - bw ) / 2 ) : 0;
	};
	// How far a heading drawn cut out of its box's top border sits above where its box's own content would start: a heading (a
	// fieldset's legend, a section's first child pulled up) whose box crosses the top border line of its parent, so the line runs behind
	// it. The offset, in px, is the heading's top less the line's top, the border and the parent's top padding: negative
	// where the heading rides up into the border. '' where the heading starts inside the border (an ordinary heading in the box).
	const borderCut = ( el ) => {
		const p = el.parentElement;
		if ( ! p ) {
			return '';
		}
		const ps = styleOf( p );
		const bw = parseFloat( ps.borderTopWidth ) || 0;
		if ( ! bw || /none|hidden/.test( ps.borderTopStyle ) ) {
			return '';
		}
		// The route's px tolerance arrives as `pxTol` (lib/css-equivalence/tolerance.mjs PX_TOL; every route call passes it, which
		// tests/fix-R166.test.mjs checks): without it no cut border is read.
		if ( ! Number.isFinite( pxTol ) ) {
			return '';
		}
		const e = box( el );
		const c = box( p );
		if ( e.top > c.top + bw - pxTol || e.bottom < c.top + bw ) {
			return '';
		}
		return `${ Math.round( ( e.top - c.top - lineDrop( p ) - bw - ( parseFloat( ps.paddingTop ) || 0 ) ) * 100 ) / 100 }px`;
	};
	// The space between a legend that cuts its box's line and the box's content: the box's top padding, '' for any other heading.
	const cutBelow = ( el ) => ( borderCut( el ) && el === drawnLegend( el.parentElement ) ? `${ parseFloat( styleOf( el.parentElement ).paddingTop ) || 0 }px` : '' );
	// The colour behind the box whose line a legend cuts (the value reader uses it where the legend paints none of its own): '' for any other heading.
	const cutGround = ( el ) => {
		const clear = ( o ) => /^(?:transparent|rgba\(.*,\s*0\))$/.test( styleOf( o ).backgroundColor );
		if ( ! borderCut( el ) || el !== drawnLegend( el.parentElement ) ) {
			return '';
		}
		let at = el.parentElement.parentElement;
		while ( at && clear( at ) ) {
			at = at.parentElement;
		}
		return at ? styleOf( at ).backgroundColor : '';
	};
	// Where an absolutely placed mark's centre sits from the top and right edges of the box that holds it, as that box is drawn: the offsets of
	// a live mark that WooCommerce places by its centre (the summary's quantity badge, moved half its own size out of the corner). A browser
	// states the offset from inside the holding box's line, and the live page may draw the line on the picture instead, so the line is added.
	// '' for a mark in flow.
	const centreFrom = ( el, side ) => {
		const s = styleOf( el );
		const at = parseFloat( s[ side ] );
		const holder = el.offsetParent;
		const line = holder ? parseFloat( styleOf( holder )[ `border${ 'top' === side ? 'Top' : 'Right' }Width` ] ) || 0 : 0;
		return 'absolute' === s.position && Number.isFinite( at ) ? `${ Math.round( ( at + line + ( 'top' === side ? box( el ).height : box( el ).width ) / 2 ) * 100 ) / 100 }px` : '';
	};
	// Whether an element stands halfway down a neighbour beside it that is at least half as tall again (a price beside a name
	// with a line under it), whatever lays the two out.
	const middleOfRows = ( el ) => {
		const r = box( el );
		return [ ...el.parentElement.children ].filter( ( c ) => c !== el && shown( c ) ).map( box ).some( ( b ) => b.height >= r.height * 1.5 && Math.abs( b.top + b.height / 2 - r.top - r.height / 2 ) <= 2 && ( b.right <= r.left + 1 || b.left >= r.right - 1 ) );
	};
	// The row gap of a flex or grid element where it draws its children on more than one row (one shown child starts below another: a
	// grid stacked into one column, a wrapped row): `rows:gap`. '' where every child shares one row, since a row gap then paints nothing
	// (the basket grid at a wide screen, its column and summary card side by side). Children taken out of flow are not rows.
	const rowsGap = ( el ) => {
		const s = styleOf( el );
		if ( ! /flex|grid/.test( s.display ) ) {
			return '';
		}
		const kids = [ ...el.children ].filter( ( c ) => shown( c ) && ! /absolute|fixed/.test( styleOf( c ).position ) ).map( box );
		return kids.some( ( b ) => kids.some( ( a ) => a !== b && b.top >= a.bottom - 1 ) ) ? s.rowGap : '';
	};
	// Where a choice tile's words start, from its padding box's left edge, when its first child is a mark drawn in flow (a radio, or a
	// box of at most 32px with no words) followed by words: '' otherwise. A tick box is no such mark: WooCommerce draws its own in flow.
	const markTextLeft = ( el ) => {
		const mark = el.firstElementChild;
		if ( ! mark || textOf( mark ) || [ 'absolute', 'fixed' ].includes( styleOf( mark ).position ) ) {
			return '';
		}
		const mr = box( mark );
		const input = 'input' === mark.tagName.toLowerCase();
		const isMark = input ? 'radio' === ( mark.getAttribute( 'type' ) || '' ).toLowerCase() : mr.width > 0 && mr.width <= 32 && mr.height <= 32;
		const words = [ ...el.children ].slice( 1 ).find( ( c ) => /[A-Za-z]/.test( textOf( c ) ) );
		if ( ! isMark || ! words ) {
			return '';
		}
		const left = box( words ).left - box( el ).left - ( parseFloat( styleOf( el ).borderLeftWidth ) || 0 );
		return left > 0 ? `${ Math.round( left * 10 ) / 10 }px` : '';
	};
	// The tick box a row or card draws: its size and the space its label leaves between the box and the words (`tick:size`, `tick:gap`),
	// for an element that is the box's label or holds that label directly. '' for anything else, so a panel round many rows states none.
	const tickOf = ( el ) => {
		const boxes = [ ...el.querySelectorAll( 'input[type="checkbox"]' ) ].filter( shown );
		const label = 1 === boxes.length ? boxes[ 0 ].closest( 'label' ) : null;
		if ( ! label || ( label !== el && label.parentElement !== el ) ) {
			return { size: '', gap: '', margin: '' };
		}
		const gap = styleOf( label ).columnGap;
		// The box's own margin (a browser gives a tick box one) moves the words too, and the shared look takes it off.
		return { size: `${ Math.round( box( boxes[ 0 ] ).width * 10 ) / 10 }px`, gap: /px$/.test( gap ) ? gap : '', margin: styleOf( boxes[ 0 ] ).margin };
	};
	// Whether a label's words sit above the field it labels ('true' or 'false'): the field it holds or names (`for`), its first words'
	// box ending above the field's top. '' for an element that labels no field.
	const labelAbove = ( el ) => {
		if ( 'label' !== el.tagName.toLowerCase() ) {
			return '';
		}
		const id = el.getAttribute( 'for' );
		const field = el.querySelector( 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea' ) || ( id ? document.getElementById( id ) : null );
		const text = [ ...el.childNodes ].find( ( n ) => 3 === n.nodeType && norm( n.textContent ) ) || [ ...el.querySelectorAll( '*' ) ].find( ( c ) => c !== field && ! c.contains( field ) && ownText( c ) );
		if ( ! field || ! text ) {
			return '';
		}
		const range = document.createRange();
		range.selectNodeContents( text );
		return String( range.getBoundingClientRect().bottom <= box( field ).top + 1 );
	};
	// The space between a label's words and the field it holds, when the words sit above the field ('' for a label that holds no
	// field, a label beside its field, or no space): the field's top less the bottom of the words' last line, in px. The line is
	// the line height's, not the glyphs'; a flex or grid box holding both (words above the field, so wrapped or in a column) says its gap itself.
	// A button or link that holds one piece of content above another (a name over its note, an icon over its words): more than one
	// line, whatever box lays it out. Words and drawings side by side, and marks taken out of the flow, are one line.
	const contentStacked = ( el ) => {
		if ( ! [ 'BUTTON', 'A' ].includes( el.tagName ) ) {
			return '';
		}
		const out = ( n ) => [ 'absolute', 'fixed' ].includes( getComputedStyle( n ).position );
		const range = document.createRange();
		const boxes = [ ...el.querySelectorAll( '*' ) ].concat( el ).flatMap( ( node ) => {
			for ( let n = node; n !== el; n = n.parentElement ) {
				if ( out( n ) ) {
					return [];
				}
			}
			if ( /^(svg|img)$/i.test( node.tagName ) ) {
				return [ node.getBoundingClientRect() ];
			}
			return [ ...node.childNodes ].filter( ( c ) => 3 === c.nodeType && norm( c.textContent ) ).flatMap( ( c ) => {
				range.selectNodeContents( c );
				return [ ...range.getClientRects() ];
			} );
		} ).filter( ( r ) => r.width > 1 && r.height > 1 );
		return boxes.some( ( a ) => boxes.some( ( b ) => a.top >= b.bottom - 1 ) ) ? 'true' : '';
	};
	const labelGap = ( el ) => {
		if ( 'true' !== labelAbove( el ) ) {
			return '';
		}
		const field = el.querySelector( 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea' );
		const text = field && ( [ ...el.childNodes ].find( ( n ) => 3 === n.nodeType && norm( n.textContent ) ) || [ ...el.querySelectorAll( '*' ) ].find( ( c ) => c !== field && ! c.contains( field ) && ownText( c ) ) );
		if ( ! text ) {
			return '';
		}
		// The words and the field are both direct children of a flex or grid column: that column's own gap is the space.
		const own = getComputedStyle( el );
		if ( 3 === text.nodeType && field.parentElement === el && /flex|grid/.test( own.display ) ) {
			const gap = parseFloat( own.rowGap );
			return gap > 0 ? `${ gap }px` : '';
		}
		const range = document.createRange();
		range.selectNodeContents( text );
		const rects = range.getClientRects();
		const last = rects[ rects.length - 1 ] || range.getBoundingClientRect();
		const lineHeight = parseFloat( getComputedStyle( 3 === text.nodeType ? text.parentElement : text ).lineHeight );
		const leading = Number.isFinite( lineHeight ) ? Math.max( 0, ( lineHeight - last.height ) / 2 ) : 0;
		const gap = Math.round( ( box( field ).top - ( last.bottom + leading ) ) * 10 ) / 10;
		return gap > 0 ? `${ gap }px` : '';
	};
	const pathOf = ( el ) => {
		const parts = [];
		for ( let e = el; e && e !== document.body; e = e.parentElement ) {
			parts.unshift( `${ e.tagName.toLowerCase() }:${ [ ...e.parentElement.children ].indexOf( e ) }` );
		}
		return parts.join( '>' );
	};
	// Derived locators (lib/part-derive-live.mjs), run on a live page of the block: `derive.selectors` names each part's elements by
	// the block's own markup (a CSS selector), `seeds` the parts whose locators the caller gave (as `css` locators here), `targets`
	// the parts with no locator. Each target takes the first locator, in this grammar, that finds exactly its shown elements from a
	// part already found: inside a found part's elements (by role, kind of text and own text, then looser; its order among them
	// and how many each holds), holding two or more of them (holderOf all, then each), or beside them (the nearest earlier or later sibling of the
	// kind), or, when a found part's elements are exactly its own, the same as that part. The nearest found part is tried first;
	// every locator that finds exactly the part is kept, strictest first (`any`), and a derived part is a found part in the next round. Returns { derived: { part: locator }, why: { part: reason } }.
	function deriveHere( { selectors, seeds, targets, rounds = 3 } ) {
		const truth = ( name ) => {
			try {
				return [ ...document.querySelectorAll( selectors[ name ] ) ].filter( shown );
			} catch ( e ) {
				return [];
			}
		};
		const found = new Set( seeds.filter( ( n ) => spec.parts[ n ] && locate( spec.parts[ n ], `p:${ n }` ).length ) );
		const derived = {};
		const why = {};
		const same = ( a, b ) => a.length === b.length && a.every( ( x ) => b.includes( x ) );
		// A drawing or a picture is told by its tag first: the wrappers a block puts round its icon are no part of the glyph.
		const GRAPHIC = new Set( [ 'svg', 'img', 'picture', 'canvas', 'video' ] );
		const signatures = ( e ) => {
			const tag = e.tagName.toLowerCase();
			const base = { role: [ roleOf( e ) ] };
			// Last, the kind of text and own words with no role: the draft may draw a list item or a link of the block as a plain box.
			const loose = '' === base.role[ 0 ] ? [] : [ { text: kindOf( e ), ownText: ownText( e ) } ];
			const list = [ ...( GRAPHIC.has( tag ) ? [ { tag: [ tag ] } ] : [] ), { ...base, text: kindOf( e ), ownText: ownText( e ) }, { ...base, text: kindOf( e ) }, base, ...loose ];
			return 'input' === tag ? list.map( ( m ) => ( { ...m, inputType: [ ( e.getAttribute( 'type' ) || '' ).toLowerCase() ] } ) ) : list;
		};
		const depth = ( e, a ) => {
			let d = 0;
			for ( let x = e; x; x = x.parentElement, d++ ) {
				if ( x === a ) {
					return d;
				}
			}
			return Infinity;
		};
		for ( let round = 0; round < rounds; round++ ) {
			let grew = false;
			for ( const t of targets ) {
				if ( derived[ t ] || found.has( t ) ) {
					continue;
				}
				const want = truth( t );
				if ( ! want.length ) {
					why[ t ] = 'the block draws no shown element of the part on this page';
					continue;
				}
				const near = [ ...found ].map( ( L ) => {
					const els = locate( spec.parts[ L ], `p:${ L }` );
					const d = Math.min( ...els.flatMap( ( r ) => [ depth( want[ 0 ], r ), depth( r, want[ 0 ] ), r.parentElement === want[ 0 ].parentElement ? 1 : Infinity ] ).filter( ( x ) => x > 0 ) );
					return { L, els, d };
				} ).filter( ( x ) => x.d < Infinity ).sort( ( a, b ) => a.d - b.d );
				// A part whose elements are exactly a found part's is that part under another name: it reads wherever that part reads.
				const twin = [ ...found ].find( ( L ) => same( locate( spec.parts[ L ], `p:${ L }` ), want ) );
				const tries = twin ? [ { sameAs: twin } ] : [];
				for ( const { L, els } of twin ? [] : near ) {
					if ( want.every( ( e ) => els.some( ( r ) => r !== e && r.contains( e ) ) ) ) {
						for ( const m of signatures( want[ 0 ] ) ) {
							const per = els.map( ( r ) => descendants( r ).filter( ( el ) => shown( el ) && test( el, m ) ) );
							// One count when every found part holds as many of the kind: only then is a count or a position kept.
							const counts = [ ...new Set( per.map( ( g ) => g.length ).filter( Boolean ) ) ];
							const one = 1 === counts.length;
							const at = per.map( ( g ) => g.flatMap( ( el, i ) => ( want.includes( el ) ? [ i ] : [] ) ) );
							// Every element of the kind is the part: a list of links or buttons stands on its role, a plain box on its count.
							// A kind with no role (a plain box) stands on its count; a role or a tag stands on itself.
							const plain = !! m.role && '' === m.role[ 0 ];
							if ( counts.length && per.every( ( g, i ) => at[ i ].length === g.length ) && ( ! plain || one ) ) {
								tries.push( { fromPart: L, match: m, perRoot: true, ...( plain ? { expect: counts[ 0 ] } : {} ) } );
							}
							// A position is counted as pickFrom counts it; `expect` stays the count of every element that matches.
							const index = per.map( ( g ) => ( true === m.ownText ? ownLines( g ) : g ).flatMap( ( el, i ) => ( want.includes( el ) ? [ i ] : [] ) ) ).find( ( a ) => a.length );
							if ( one && index && 1 === index.length ) {
								tries.push( { fromPart: L, match: m, perRoot: true, expect: counts[ 0 ], pick: { index: index[ 0 ] } } );
							}
						}
					}
					// A holder stands on two or more elements it holds: the parent of a single element is where it happens to sit, not a part.
					els.length > 1 && tries.push( { holderOf: { part: L, of: 'all', holds: els.length } }, { holderOf: { part: L, of: 'each' } } );
					for ( const side of [ -1, 1 ] ) {
						if ( want.every( ( e ) => els.some( ( r ) => r.parentElement === e.parentElement && ( side < 0 ? r.compareDocumentPosition( e ) & Node.DOCUMENT_POSITION_PRECEDING : r.compareDocumentPosition( e ) & Node.DOCUMENT_POSITION_FOLLOWING ) ) ) ) {
							signatures( want[ 0 ] ).forEach( ( m ) => tries.push( { besidePart: { part: L, side }, match: m } ) );
						}
					}
				}
				// Every locator that finds exactly the part here is kept, strictest first: the draft draws the part in its own markup, so
				// it reads at the first of them that finds anything there.
				const hits = tries.filter( ( c, i ) => same( locate( c, `d:${ t }:${ round }:${ i }` ), want ) );
				const hit = 1 < hits.length ? { any: hits } : hits[ 0 ];
				if ( hit ) {
					derived[ t ] = hit;
					spec.parts[ t ] = hit;
					memo.set( `p:${ t }`, want );
					found.add( t );
					delete why[ t ];
					grew = true;
				} else {
					why[ t ] = near.length ? 'no locator from a found part finds exactly its elements' : 'no found part holds it or sits inside it';
				}
			}
			if ( ! grew ) {
				break;
			}
		}
		return { derived, why };
	}
	if ( derive ) {
		return deriveHere( derive );
	}
	// A look cut down to a locator's `only` properties (with their declared forms).
	// The colour a style rule states for an element's pseudo-element ('' when only the browser's own applies).
	const padInMargin = ( el ) => {
		const s = styleOf( el );
		const sum = ( side ) => `${ Math.round( ( ( parseFloat( s.getPropertyValue( `margin-${ side }` ) ) || 0 ) + ( parseFloat( s.getPropertyValue( `padding-${ side }` ) ) || 0 ) ) * 100 ) / 100 }px`;
		return { 'margin-top': sum( 'top' ), 'margin-bottom': sum( 'bottom' ) };
	};
	const statedColour = ( el, pseudo ) => {
		const matches = ( one ) => {
			try {
				return el.matches( one.replace( pseudo, '' ).trim() || '*' );
			} catch ( e ) {
				return false;
			}
		};
		const stated = ( rules ) => [ ...rules ].some( ( r ) => ( r.media && ! window.matchMedia( r.media.mediaText ).matches ) ? false
			: ( r.style?.getPropertyValue( 'color' ) && String( r.selectorText ).split( ',' ).some( ( one ) => one.includes( pseudo ) && matches( one ) ) ) || ( !! r.cssRules?.length && stated( r.cssRules ) ) );
		return [ ...document.styleSheets ].some( ( sheet ) => {
			try {
				return stated( sheet.cssRules );
			} catch ( e ) {
				return false;
			}
		} ) ? getComputedStyle( el, pseudo ).color : '';
	};
	const readOnly = ( only, styles ) => ( only ? Object.fromEntries( Object.entries( styles ).filter( ( [ k ] ) => only.includes( k.replace( /^decl:/, '' ) ) ) ) : styles );
	const out = {};
	for ( const name of names ) {
		const loc = spec.parts[ name ];
		if ( ! loc ) {
			continue;
		}
		const located = locate( loc, `p:${ name }` );
		const found = loc.pseudo ? Object.assign( located.filter( ( el ) => norm( el.getAttribute( 'placeholder' ) ) && ( loc.bare || [ ...( el.labels || [] ) ].some( shown ) ) ), { only: located.only, borrowed: located.borrowed, fallback: located.fallback } ) : located;
		const els = Object.assign( found.map( lift ), found.fallback ? { fallback: true } : {}, found.only ? { only: found.only } : {}, found.borrowed || loc.borrowed ? { borrowed: true } : {} );
		found.forEach( ( el ) => standIns.has( el ) && standIns.add( lift( el ) ) );
		found.forEach( ( el ) => copiesOf.has( el ) && copiesOf.set( lift( el ), copiesOf.get( el ).map( lift ) ) );
		out[ name ] = els.map( ( el ) => {
			const stand = standIns.has( el );
			const s = stand ? getComputedStyle( el, '::placeholder' ) : styleOf( el );
			const r = box( el );
			const pitch = loc.linePitch ? linePitch( el, els ) : '';
			const hint = 'LABEL' === el.tagName ? norm( el.control?.getAttribute( 'placeholder' ) ) : '';
			return { key: pathOf( el ), ...stampOf( el ), named: namedOf( el ), ...( els.fallback ? { fallback: true } : {} ), tag: el.tagName.toLowerCase(), ...( els.borrowed ? { borrowed: true } : {} ), ...( 'IMG' === el.tagName ? { src: el.getAttribute( 'src' ) ?? '' } : {} ), ...( 'A' === el.tagName ? { href: el.getAttribute( 'href' ) ?? '' } : {} ), ...( 'INPUT' === el.tagName && [ 'text', 'email', '' ].includes( el.getAttribute( 'type' ) || '' ) && el.value ? { value: el.value } : {} ), ...( hint ? { hint } : {} ), text: ( stand ? norm( el.getAttribute( 'placeholder' ) ) : textOf( el ) ).slice( 0, 300 ), box: { w: Math.round( r.width * 10 ) / 10, h: Math.round( r.height * 10 ) / 10, x: Math.round( r.left + window.scrollX ), y: Math.round( r.top + window.scrollY ) }, ...( isTilted( el ) ? { flat: flatOf( el, r ) } : {} ), styles: readOnly( els.only, { ...painted( el, ownStyles( el, s ) ), ...Object.fromEntries( SIZES.map( ( p ) => [ `decl:${ p }`, declared( el, p ) ] ) ), 'track:width': trackWidth( el ), 'ua:font': uaFont( el ), 'track:share': columnTrack( el ).share, 'stack:gap': 'group' === loc.stackGap ? groupStackGap( el ) : 'row' === loc.stackGap ? rowStackGap( el, els ) : loc.stackGap ? stackGap( el, els, 'alone' === loc.stackGap ) : '', 'stack:read': loc.stackGap || loc.holdsField ? 'true' : '', 'stack:gap-before': loc.stackGapBefore && ( 'own' !== loc.stackGapBefore || parseFloat( styleOf( el ).marginTop ) > 0 ) ? gapBefore( el ) : '', 'row:above': loc.rowAbove ? `${ loc.rowAbove }px` : '', 'start:inset': startInset( el ), 'stack:gap-below': loc.stackGapBelow ? gapBelow( el ) : '', 'next:space': nextSpace( el ).space, 'next:key': nextSpace( el ).key, 'spread:width': loc.spread ? spreadWidth( el ) : '', 'rows:gap': rowsGap( el ), 'mark:text-left': loc.markInPadding ? markTextLeft( el ) : '', 'label:above': labelAbove( el ), 'label:placeholder': stand ? 'true' : '', 'tick:size': tickOf( el ).size, 'tick:gap': tickOf( el ).gap, 'tick:margin': tickOf( el ).margin, 'label:gap': labelGap( el ), 'content:stacked': contentStacked( el ), 'space:held': loc.heldSpace ? 'true' : '', 'border:cut': loc.cutsBorder ? borderCut( el ) : '', 'cut:below': loc.cutsBorder ? cutBelow( el ) : '', 'cut:ground': loc.cutGround ? cutGround( el ) : '', 'centre:top': loc.byCentre ? centreFrom( el, 'top' ) : '', 'centre:right': loc.byCentre ? centreFrom( el, 'right' ) : '', 'icon:mark': loc.iconMark ? iconMark( el ) : '', 'copies:differ': copiesDiffer( el ), ...( loc.wordCase ? { 'text-transform': wordCase( el, s ) } : {} ), ...( loc.rowsMiddle && middleOfRows( el ) ? { 'align-self': 'center' } : {} ), ...( loc.spaceBelow && null !== spaceBelow( el, loc.spaceBelow ) ? { 'margin-bottom': spaceBelow( el, loc.spaceBelow ), 'next:space': '', 'next:key': '' } : {} ), 'keep:initial': [ ...( loc.keepInitial || [] ), ...( /^H[1-6]$/.test( el.tagName ) ? [ 'letter-spacing' ] : [] ) ].join( ' ' ), 'normal:ratio': ( loc.keepInitial || [] ).includes( 'line-height' ) || otherFace( el ) ? normalRatio( el ) : '', 'keep:varies': ( loc.varies || [] ).join( ' ' ), 'sticky:below': loc.stickyBelow ? stickyBelowHeader( el ) : '', 'glyph:w': loc.glyphDrawn ? drawnInk( el ).w : loc.glyphInk ? glyphInk( el ).w : '', 'glyph:h': loc.glyphDrawn ? drawnInk( el ).h : loc.glyphInk ? glyphInk( el ).h : '', 'glyph:share': loc.glyphDrawn ? '1' : loc.glyphInk ? String( loc.glyphInk ) : '', 'glyph:line': loc.glyphCross ? glyphInk( el ).line : '', 'glyph:cross': loc.glyphCross || '', 'glyph:grid': loc.glyphStroke ? String( loc.glyphStroke ) : '', 'glyph:stroke': loc.glyphStroke ? glyphStroke( el, loc.glyphStroke ) : '', ...( loc.wordsFrom ? wordsFrom( el, loc ) : {} ), ...( loc.padInMargin ? padInMargin( el ) : {} ), ...( pitch ? { 'line-height': pitch, 'decl:line-height': '' } : {} ) } ), ...( loc.pseudo ? { text: norm( el.getAttribute( 'placeholder' ) ).slice( 0, 300 ), styles: { color: statedColour( el, loc.pseudo ) } } : {} ) };
		} );
	}
	return out;
}

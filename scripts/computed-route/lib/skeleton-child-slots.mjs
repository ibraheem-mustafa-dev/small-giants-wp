// What a block that draws the draft's children itself still needs from them (Spec 48 FR-48-6): the draft elements its
// recorded child slots are read on, and the width its navigation collapses at. Both are read from the draft's code
// (the handoff record's states and the inventory's sc-if membership), never from a name.

import { copylessKey } from './fact-key.mjs';

const wordsOf = ( s ) => String( s ?? '' ).toLowerCase().split( /[^a-z0-9]+/ ).filter( Boolean );
const scIfIds = ( e ) => ( e.membership || [] ).filter( ( x ) => 'sc-if' === x.kind ).map( ( x ) => String( x.tpl ) );

// The element and every element below it.
const withinTree = ( m, e ) => [ e, ...m.kids( e ).flatMap( ( k ) => withinTree( m, k ) ) ];

// draftSlots for a drawing block's repeated child. `cfg` is the block's `rules.drawsChildren` entry `childSlots`
// ({ resting: <setting>, current: <setting> }: the calibration settings measured on a resting and on the current child).
// The slot path is the setting's own `slot` in the block's calibration; the resting child is the first child no current-state
// `sc-if` renders in, the current child the one a current-state `sc-if` renders in (the handoff state whose name says the
// calibrated state). Returns { slots: { <path>: finder }, notes: [text] }.
export function childSlots( { cfg, items, m, finder, settings = {}, states = [] } ) {
	const out = { slots: {}, wrappers: {}, notes: [] };
	if ( ! cfg ) {
		return out;
	}
	const slotOf = ( name ) => settings[ name ]?.slot || null;
	const rest = slotOf( cfg.resting );
	const cur = slotOf( cfg.current );
	! rest && out.notes.push( `the calibration has no slot for ${ cfg.resting }, so no resting child slot` );
	! cur && out.notes.push( `the calibration has no slot for ${ cfg.current }, so no current child slot` );
	const stateWord = settings[ cfg.current ]?.state;
	const state = stateWord ? states.find( ( s ) => wordsOf( s.name ).includes( stateWord ) ) : null;
	const marks = new Set( ( state?.sc_if_tpl_ids || [] ).map( String ) );
	const isCurrent = ( it ) => marks.size > 0 && withinTree( m, it ).some( ( x ) => scIfIds( x ).some( ( id ) => marks.has( id ) ) );
	const resting = items.find( ( it ) => ! isCurrent( it ) );
	const current = items.find( isCurrent );
	// The slot is the child's link, so a child that only wraps its link or button is read there.
	const CONTROL = [ 'a', 'button', 'summary' ];
	const shown = ( x ) => ! x.visible || Object.values( x.visible ).some( Boolean );
	const linkOf = ( it ) => ( ( held ) => ( CONTROL.includes( it.tag ) || 1 !== held.length ? it : held[ 0 ] ) )( withinTree( m, it ).filter( ( x ) => CONTROL.includes( x.tag ) && shown( x ) ) );
	rest && ( resting ? out.slots[ rest ] = finder( linkOf( resting ) ) : out.notes.push( 'every draft child is marked current, so no resting child' ) );
	cur && ( current ? out.slots[ cur ] = finder( linkOf( current ) ) : out.notes.push( `no draft child is rendered by a "${ stateWord }" sc-if, so no current child slot` ) );
	// The element round the resting child's link (the item the draft draws the row's border on): the block paints its item's
	// border on the link (`item`, the setting that does), so the item's own look is read at that slot too, by the link's side
	// (lib/fill-slot-wrapper.mjs). Only an item that is a different element from its link has one.
	const itemPath = cfg.item ? slotOf( cfg.item ) : null;
	if ( cfg.item && ! itemPath ) {
		out.notes.push( `the calibration has no slot for ${ cfg.item }, so no item look slot` );
	} else if ( itemPath && resting && linkOf( resting ) !== resting ) {
		out.wrappers[ itemPath ] = finder( resting );
	}
	// The glyph a child draws beside its label (a navigation item's caret): the calibration setting measured on it (`glyph`,
	// the setting that sizes it) is read from the draft's own glyph element, the first child that holds one.
	const glyphPath = cfg.glyph ? slotOf( cfg.glyph ) : null;
	if ( cfg.glyph && ! glyphPath ) {
		out.notes.push( `the calibration has no slot for ${ cfg.glyph }, so no glyph slot` );
	} else if ( glyphPath ) {
		const found = items.map( ( it ) => withinTree( m, it ).slice( 1 ).find( isGlyph ) ).find( Boolean );
		found ? out.slots[ glyphPath ] = finder( found ) : out.notes.push( 'no draft child holds a glyph element, so no glyph slot' );
	}
	return out;
}

// A trail of links (a breadcrumb trail): the draft element's pieces in reading order, each a link, a separator or the plain
// words that end it. A piece is an element with no children (an svg counts whole) that the draft shows; a separator is a piece
// whose words hold no letter or digit (a typed `/`, `>` or `›`) or an svg, set between two crumbs; a crumb is any other piece
// with words, a link when it is an `a` or sits in one; the last crumb is the current one when it is no link. Null when the
// pieces are no trail: no link, no separator between two crumbs, or the last crumb a link (a row of links, not a trail).
export function trailOf( host, m ) {
	const shown = ( x ) => ! x.visible || Object.values( x.visible ).some( Boolean );
	const pieces = [];
	const walk = ( e, inLink ) => m.kids( e ).filter( shown ).forEach( ( k ) => {
		const link = inLink || 'a' === k.tag;
		if ( 'svg' === k.tag || ! m.kids( k ).length ) {
			pieces.push( { el: inLink && 'a' !== k.tag ? inLink : k, link, words: String( k.words ?? '' ).trim(), svg: 'svg' === k.tag } );
			return;
		}
		walk( k, inLink || ( 'a' === k.tag ? k : null ) );
	} );
	walk( host, null );
	const glyph = ( p ) => p.svg || ( '' !== p.words && ! /[\p{L}\p{N}]/u.test( p.words ) );
	const crumbs = pieces.filter( ( p ) => ! glyph( p ) && '' !== p.words );
	const links = crumbs.filter( ( p ) => p.link );
	const last = crumbs.at( -1 );
	const between = pieces.filter( ( p, i ) => glyph( p ) && pieces.slice( 0, i ).some( ( q ) => crumbs.includes( q ) ) && pieces.slice( i + 1 ).some( ( q ) => crumbs.includes( q ) ) );
	if ( ! links.length || ! between.length || ! last || last.link ) {
		return null;
	}
	return { links: links.map( ( p ) => p.el ), separators: between.map( ( p ) => p.el ), current: last.el, glyph: between.find( ( p ) => ! p.svg )?.words ?? null };
}

// A crumb element's words as compared: collapsed whitespace, lower case.
const crumbWords = ( x ) => String( x?.words ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();

// draftSlots and settings for a block that draws a trail of links (rules.drawsChildren `trail`: { link, separator, current }
// the settings measured on a crumb's link, the separator and the current crumb; homeLabel, middleLabel, middleUrl, glyph the
// settings that hold the first crumb's words, the one crumb between it and the current one, and the separator's text). Each
// part is read at the draft's own piece (lib/skeleton-child-slots.mjs::trailOf): a crumb's link at the first link, the
// separator at the first separator, the current crumb at the plain words that end the trail. The first link is the home crumb
// when it goes to the site's front page (`address( link )` '/'); one link after it is the middle crumb, unless it goes to the
// page the trail is on under the current crumb's own words (`here`, the page's own address: the draft repeats the current page as a link, and the block's current
// crumb already names it). `pageTitle` (the page's own title, null where unknown) decides the current crumb's words: written as `currentLabel` when they are not the title's. A trail with at most one crumb
// between home and the current one switches off the block's own category (`termCrumb`) and archive (`archiveCrumb`) crumbs. The current crumb's slot is read in the state its setting is calibrated in (`states`: slot to state, the
// way a slider's open unit marks its slots), so a property read there is the current crumb's own and not the trail's. Returns
// { slots, states, attributes, notes }.
export function trailSlots( { cfg, host, m, finder, settings = {}, address = () => null, here = null, pageTitle = null } ) {
	const out = { slots: {}, states: {}, attributes: {}, notes: [] };
	if ( ! cfg ) {
		return out;
	}
	const t = trailOf( host, m );
	if ( ! t ) {
		out.notes.push( 'the draft element is no trail of links (no link, no separator between two crumbs, or a link ends it), so no crumb part is read' );
		return out;
	}
	const place = ( name, el, what ) => {
		const slot = settings[ name ]?.slot;
		slot ? out.slots[ slot ] = finder( el ) : out.notes.push( `the setting record places no ${ name }, so the ${ what } is not read` );
	};
	place( cfg.link, t.links[ 0 ], 'crumb link' );
	place( cfg.separator, t.separators[ 0 ], 'separator' );
	place( cfg.current, t.current, 'current crumb' );
	const stated = settings[ cfg.current ];
	stated?.slot && stated.state && ( out.states[ stated.slot ] = stated.state );
	const home = '/' === address( t.links[ 0 ] );
	const after = t.links.slice( home ? 1 : 0 );
	const bare = ( v ) => String( v ?? '' ).replace( /^\/+|\/+$/g, '' );
	// A link to the page the trail is on is the current crumb repeated only when its words are the current crumb's too: a section
	// link that points at its own page under other words (Trade, going to the apply page) is the middle crumb.
	const same = ( x ) => null != here && bare( address( x ) ) === bare( here ) && crumbWords( x ) === crumbWords( t.current );
	const middle = after.filter( ( x ) => ! same( x ) );
	after.length > middle.length && out.notes.push( 'a crumb links to the page the trail is on under the current crumb\'s own words, so it is not written as the middle crumb' );
	home && cfg.homeLabel && ( out.attributes[ cfg.homeLabel ] = String( t.links[ 0 ].words ?? '' ).trim() );
	if ( 1 === middle.length && cfg.middleLabel ) {
		out.attributes[ cfg.middleLabel ] = String( middle[ 0 ].words ?? '' ).trim();
		const url = address( middle[ 0 ] );
		url && cfg.middleUrl && ( out.attributes[ cfg.middleUrl ] = url );
	} else if ( middle.length > 1 ) {
		out.notes.push( `the trail has ${ middle.length } crumbs between home and the current one; the block draws one, so they are not written` );
	}
	t.glyph && cfg.glyph && ( out.attributes[ cfg.glyph ] = t.glyph );
	// The current crumb is a fixed word the draft writes (a post trail ending in "Article"), not the page's title, when its words are
	// not the title's: the block prints the page's title unless it is told the words.
	const title = null == pageTitle ? null : crumbWords( { words: pageTitle } );
	null !== title && cfg.currentLabel && crumbWords( t.current ) !== title && ( out.attributes[ cfg.currentLabel ] = String( t.current.words ?? '' ).trim() );
	// The block adds a category crumb and an archive crumb of its own on a single post. A trail whose links are the home crumb and at
	// most the one middle crumb draws neither, so both are off; a trail that draws more between home and the current crumb keeps them.
	if ( after.length <= 1 ) {
		cfg.termCrumb && ( out.attributes[ cfg.termCrumb ] = false );
		cfg.archiveCrumb && ( out.attributes[ cfg.archiveCrumb ] = false );
	}
	return out;
}

// The first step of a calibrated path (the fixture child it sits under), and the path's other steps.
const stepsOf = ( p ) => String( p ?? '' ).split( /\s*>\s*/ ).filter( Boolean );

// A unit's part as a draft element: the row is the unit, the header its control, the icon the ring its control draws (a
// wordless square inside it), the glyph the innermost mark inside the control (an svg, an img or a one or two character
// element with no letter or digit: a typed plus), which is the ring itself when the ring holds the character, the answer its one rendered panel, the title and category the control's title and category
// texts (lib/skeleton-widgets.mjs::wordParts). Null when the unit has no such element.
const PARTS = {
	row: ( u ) => u.el,
	header: ( u ) => u.control,
	icon: ( u, m ) => withinTree( m, u.control ).slice( 1 ).find( isRing ) ?? null,
	glyph: ( u, m ) => {
		const kids = withinTree( m, u.control ).slice( 1 );
		const marks = kids.filter( isGlyphMark );
		const mark = marks.find( ( x ) => ! marks.some( ( k ) => k.parentKey === x.key ) );
		if ( mark ) {
			return mark;
		}
		// A control with no mark element of its own draws its icon from a template hole in a small square: the drawing is that
		// square's only when it fills it, and the square is the toggle only when it is the one such drawing after the control's words.
		// An icon ahead of the words leads the title, and two after them cannot be told apart.
		const afterWords = ( x, i ) => kids.slice( 0, i ).some( ( k ) => String( k.words ?? '' ).trim() && ! withinTree( m, k ).includes( x ) );
		const drawn = kids.filter( ( x, i ) => isGlyph( x ) && isFilled( x ) && afterWords( x, i ) );
		return 1 === drawn.length ? drawn[ 0 ] : null;
	},
	answer: ( u ) => ( 1 === ( u.rendered || [] ).length ? u.rendered[ 0 ] : null ),
	title: ( u ) => u.title ?? null,
	category: ( u ) => u.category ?? null,
};
// The parts a closed unit draws as an open one does: its button's own words. A draft that shows no unit open has them on its closed one.
const DRAWN_CLOSED = [ 'title', 'category' ];
// The parts a widget rule's `childSlots` may name (checked by lib/skeleton-facts.mjs::decisionsProblems).
export const UNIT_PARTS = Object.keys( PARTS );

// draftSlots for a block whose children are the draft's repeated units and which keeps their parts' look as its own
// settings (an accordion's header padding, icon ring and answer padding: Spec 48 FR-48-6). `cfg` is the widget rule's
// `childSlots`: { resting: <setting>, current: <setting>, parts: [ { part, child, setting } ] }. The fixture's resting
// child is the first step of the `resting` setting's calibrated slot (a setting calibration measured on a closed child
// only), its current child that of `current` (measured on the open child only). A part's path is the entry of its
// setting's calibrated slots under that child; its draft element is that part of the first unit the draft shows closed
// (`resting`) or of the unit it shows open (`current`). Resting parts are listed first: a setting calibrated on both
// children is then written from the closed unit's read, and an open unit's other value is a conflict row
// (lib/fill-resolve-element.mjs::ownerKeeps keeps the first), never a mix of the two. The current child renders a state at
// rest (`currentState`, the fixture's item saved open): each current path is that state's (`states`), so a setting of that
// state calibrated there takes the open unit's read ahead of the resting setting (lib/fill-resolve-element.mjs::fillElement).
// A draft that shows no unit open at load opens one in a state the inventory read (`revealed`, lib/skeleton-inventory.mjs:
// each record an element only that state shows, with the `reveal` { component, keys } that shows it): the open unit is then
// the first unit holding exactly one revealed panel (shownOpen), and each current path is read in that state (`reveals`: the
// path's { component, keys }, which Fill sets before reading it: lib/fill-read.mjs::readRevealed).
// Which child is which is a fact of the block's render where the look records its elements' attributes (`attrs`, the
// look's pathAttrs: the item the fixture saves open carries `open`): the current child is the first child the settings
// reach whose element is in `currentState` (inState), the resting child the first that is not. A setting placed on every
// child says nothing about which is open, so the settings' own slots decide only when the look records no attributes (no
// `pathAttrs`, or an empty one: a look built before it recorded them, or with SITE_LOOK_MUTATE=path-attrs).
// units: [{ el, control, rendered, title, category, key }]; open: the indices of the units shown open. Returns { slots,
// states, reveals, glyphs (the paths read at the draft's glyph), notes }.
export function unitSlots( { cfg, units = [], open = [], m, finder, settings = {}, revealed = [], attrs = null } ) {
	const out = { slots: {}, states: {}, reveals: {}, glyphs: {}, notes: [] };
	if ( ! cfg ) {
		return out;
	}
	const stepOf = ( name ) => stepsOf( settings[ name ]?.slot )[ 0 ] ?? null;
	const child = attrs && Object.keys( attrs ).length && cfg.currentState ? childrenByState( cfg, settings, attrs ) : { resting: stepOf( cfg.resting ), current: stepOf( cfg.current ) };
	const shown = units.find( ( u, i ) => open.includes( i ) ) ?? null;
	const opened = shown ? null : units.map( ( u ) => shownOpen( u, revealed, m ) ).find( Boolean ) ?? null;
	const unit = { resting: units.find( ( u, i ) => ! open.includes( i ) ) ?? null, current: shown ?? opened?.unit ?? null };
	const said = new Set();
	const say = ( text ) => said.has( text ) || ( said.add( text ), out.notes.push( text ) );
	for ( const which of [ 'resting', 'current' ] ) {
		for ( const p of ( cfg.parts || [] ).filter( ( x ) => x.child === which ) ) {
			if ( ! child[ which ] ) {
				say( `the calibration has no slot for ${ cfg[ which ] }, so no ${ which } child's parts` );
				continue;
			}
			const from = unit[ which ] ?? ( DRAWN_CLOSED.includes( p.part ) ? unit.resting : null );
			if ( ! from ) {
				say( `the draft shows no ${ 'resting' === which ? 'closed' : 'open' } unit, so no ${ which } child's parts` );
				continue;
			}
			// The glyph takes a path of its setting no earlier part holds: where the calibration measured the setting on the glyph's own box
			// (the glyph span inside the ring) that is it, and the ring keeps the icons box.
			const under = ( settings[ p.setting ]?.slots || [ settings[ p.setting ]?.slot ] ).filter( ( s ) => undefined !== s && stepsOf( s )[ 0 ] === child[ which ] );
			const path = ( 'glyph' === p.part ? under.find( ( s ) => ! ( s in out.slots ) ) : undefined ) ?? under[ 0 ];
			const el = PARTS[ p.part ]?.( from, m ) ?? null;
			if ( undefined === path ) {
				say( `the calibration measured ${ p.setting } on no ${ which } child, so no ${ which } ${ p.part } slot` );
			} else if ( ! el ) {
				say( `the ${ 'resting' === which ? 'closed' : 'open' } unit holds no ${ p.part } element, so no ${ which } ${ p.part } slot` );
			} else if ( 'glyph' === p.part && path in out.slots ) {
				// One path, two parts: the icon ring already holds the path this setting is calibrated on (the ring is the icons box the
				// setting paints), so the glyph inside it has no path of its own until the calibration measures the setting on the glyph.
				say( `${ p.setting } is calibrated on the ${ which } icon ring's own path, so the ${ which } glyph has no slot of its own` );
			} else {
				out.slots[ path ] = finder( el );
				// A slot read at the glyph itself (`glyphs`): Fill sizes its size setting by the ink the draft's glyph draws, not by its box
				// (lib/fill-glyph-ink.mjs); a ring that takes the path afterwards is a box and takes the mark back.
				'glyph' === p.part ? ( out.glyphs[ path ] = true ) : delete out.glyphs[ path ];
				'current' === which && from === unit.current && cfg.currentState && ( out.states[ path ] = cfg.currentState );
				'current' === which && from === unit.current && opened && ( out.reveals[ path ] = opened.reveal );
			}
		}
	}
	return out;
}

// The attributes that put an element in a state as the record names it (setting-record/instances.py::STATE_TRIGGERS and
// its aria- names): an open disclosure, the current page's link.
// `null` is any value but `false` (ARIA's aria-current="false" is not current; an `open` attribute has no value).
const STATE_ATTRS = { open: [ [ 'open', null ], [ 'aria-expanded', 'true' ] ], current: [ [ 'aria-current', null ] ] };

// Whether an element carrying `own` ({ attribute: value }) is in `state`.
export const inState = ( own, state ) => ( STATE_ATTRS[ state ] || [] ).some( ( [ a, v ] ) => undefined !== own?.[ a ] && ( null === v ? 'false' !== own[ a ] : own[ a ] === v ) );

// { resting, current }: the first steps of the slots the two child-naming settings (cfg.resting, cfg.current) reach, the
// current child the first whose element is in cfg.currentState, the resting child the first that is not (null where none
// is). A part's setting can reach elements that are no child (a filter row), so it never names a child.
function childrenByState( cfg, settings, attrs ) {
	const names = [ cfg.resting, cfg.current ];
	const steps = [ ...new Set( names.flatMap( ( n ) => [ settings[ n ]?.slot, ...( settings[ n ]?.slots || [] ) ] ).map( ( s ) => stepsOf( s )[ 0 ] ).filter( Boolean ) ) ];
	return { resting: steps.find( ( c ) => ! inState( attrs[ c ], cfg.currentState ) ) ?? null, current: steps.find( ( c ) => inState( attrs[ c ], cfg.currentState ) ) ?? null };
}

// A unit as the state that opens it shows it: { unit (its panel the one revealed panel), reveal }, or null. A revealed panel
// is a record the inventory read in a state that sets the unit's own toggle key and nothing else, the topmost revealed
// element on its way up to the unit (its parent is an element shown at load).
function shownOpen( u, revealed, m ) {
	const own = ( r ) => {
		const keys = Object.keys( r.reveal?.keys || {} );
		return 1 === keys.length && keys[ 0 ] === u.key && 'string' === typeof r.reveal?.component;
	};
	// Inside the unit through elements shown at load: a revealed element under another revealed one finds no parent there.
	const inUnit = ( r ) => {
		for ( let x = m.byKey[ r.parentKey ]; x; x = m.byKey[ x.parentKey ] ) {
			if ( x === u.el ) {
				return true;
			}
		}
		return false;
	};
	const panels = revealed.filter( ( r ) => own( r ) && inUnit( r ) );
	return 1 === panels.length ? { unit: { ...u, rendered: panels }, reveal: { component: panels[ 0 ].reveal.component, keys: panels[ 0 ].reveal.keys } } : null;
}

// The box an element is drawn in at the widest read width where it is shown (1440, else 768, else 375); null when it is drawn
// at none. A part the draft draws only on narrow screens (a phone's disclosure chevron) is read like any other.
const shownBox = ( x ) => x.box?.[ [ 1440, 768, 375 ].find( ( w ) => false !== x.visible?.[ w ] && x.box?.[ w ]?.w > 0 ) ] ?? null;

// An icon ring: an element drawn as a square (shownBox), holding no letter or digit (a typed `+`, an icon hole or an svg).
export const isRing = ( x ) => {
	const b = shownBox( x );
	const words = `${ x.words ?? '' }${ String( x.srcOwnText ?? '' ).replace( /\{\{[^}]*\}\}/g, '' ) }`;
	return !! b && Math.abs( b.w - b.h ) <= 1 && ! /[\p{L}\p{N}]/u.test( words );
};

// A glyph mark: an svg or an img, or an element whose only text is one or two characters with no letter or digit (a typed plus or cross),
// shown at any read width.
const isGlyphMark = ( x ) => {
	const words = String( x.words ?? '' ).trim();
	return [ 1440, 768, 375 ].some( ( w ) => false !== x.visible?.[ w ] ) && ( [ 'svg', 'img' ].includes( x.tag ) || ( words && [ ...words ].length <= 2 && ! /[\p{L}\p{N}]/u.test( words ) ) );
};

// A glyph: an element drawn as a small square (at most 48px, shownBox), with no words of its own (an icon placeholder hole or
// an svg), or an svg.
const isGlyph = ( x ) => {
	const b = shownBox( x );
	const square = !! b && b.w <= 48 && Math.abs( b.w - b.h ) <= 1;
	const wordless = 'svg' === x.tag || '' === String( x.srcOwnText ?? '' ).replace( /\{\{[^}]*\}\}/g, '' ).trim() && '' !== String( x.srcOwnText ?? '' ).trim();
	return square && wordless;
};

// An element that printed no words and whose drawing (the svg its template hole drew, `drawnLead`) is as wide as its box: the
// element is that drawing's own size. A number or initials from a hole, and a tap box round a smaller drawing, are not.
const isFilled = ( x ) => {
	const drawn = /^<svg\b[^>]*?\swidth="([\d.]+)(?:px)?"/.exec( x.drawnLead?.svg ?? '' )?.[ 1 ];
	return ! String( x.words ?? '' ).trim() && drawn >= shownBox( x )?.w - 1;
};

// The width a navigation collapses at, as its block's own breakpoint (FR-48-50). Read from the one `>= N` width threshold, N a
// threshold the draft's code uses, of the handoff states whose sc-if shows the element; where none names one, from the width
// conditions of the links themselves (`links`: the nav's children, or the one link a menu's far half stands at; `shownAt`: an
// element -> the ranges of widths the draft shows it at, or null when no width condition gates it): every link is shown from N
// up, and whatever else the nav holds (the draft's own menu button) is shown only below N. A link shown at every width leaves
// the navigation with no collapse point. The block holds the width in its own breakpoint setting (`collapseAttribute`), so N is
// written as it is, never moved to a tier (FR-48-50 step 1). Returns { value } or { note }.
export function collapsePoint( { e, states = [], thresholds = [], links = [], shownAt = () => null } ) {
	const ids = new Set( scIfIds( e ) );
	const found = new Set();
	for ( const s of states.filter( ( x ) => ( x.sc_if_tpl_ids || [] ).some( ( id ) => ids.has( String( id ) ) ) ) ) {
		// The structured threshold ({ basis: 'state.w', op: '>=', value }) is read before the prose.
		const t = s.breakpoint;
		const n = t && 'state.w' === t.basis && '>=' === t.op ? Number( t.value ) : Number( /(?:≥|>=)\s*(\d+)/.exec( s.how_to_reach || '' )?.[ 1 ] );
		thresholds.includes( n ) && found.add( n );
	}
	const read = found.size ? null : linksFrom( links.map( shownAt ) );
	null !== read && found.add( read );
	if ( 1 !== found.size ) {
		return { note: `${ found.size } width thresholds show this navigation, so no collapse point` };
	}
	return { value: [ ...found ][ 0 ] };
}

// The one width N the ranges agree on: at least one is [ N, ∞ ) and every other is that range or ends by N. Null otherwise.
function linksFrom( ranges ) {
	const from = new Set( ranges.filter( ( r ) => 1 === r?.length && r[ 0 ][ 0 ] > 0 && Infinity === r[ 0 ][ 1 ] ).map( ( r ) => r[ 0 ][ 0 ] ) );
	const n = 1 === from.size ? [ ...from ][ 0 ] : null;
	return null !== n && ranges.every( ( r ) => r && ( r[ 0 ]?.[ 0 ] === n || r.every( ( [ , hi ] ) => hi <= n ) ) ) ? n : null;
}

// draftSlots for one slide of a slider: the slide block's parts read at the elements that print the loop's fields in this slide's
// own copy (a review's quote and reviewer name), so each part's look (size, colour) is the draft's, never the block's default.
// cfg: the slider rule's `slideSlots`, { <content setting the slide block holds>: <a setting calibrated on that part> }; fields:
// [ { key: the content setting a loop field fills, element: the fact record's template key of the element printing it } ];
// settings: the slide block's calibrated settings with their slots; entry( e ): the fact record's entry of an inventory element.
// wraps (the slider rule's `slideWraps`, { <setting calibrated on a part that wraps fields>: [ content settings it holds ] }): such
// a part prints no field, so it is the nearest element of the slide holding all of them, and only where that element is not the
// slide itself and holds no other matched field. Returns { slots: { <path>: finder }, notes }.
export function slideSlots( { cfg, wraps = {}, fields = [], slide, m, entry, finder, settings = {} } ) {
	const out = { slots: {}, notes: [] };
	for ( const f of fields ) {
		const setting = cfg?.[ f.key ];
		const slot = setting ? settings[ setting ]?.slot : null;
		if ( ! setting ) {
			continue;
		}
		if ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) ) {
			out.notes.push( `the calibration has no element slot for ${ setting }, so the slide's ${ f.key } is not read` );
			continue;
		}
		const el = withinTree( m, slide ).find( ( e ) => entry( e )?.template?.key === f.element );
		el ? out.slots[ slot ] = finder( el ) : out.notes.push( `the slide holds no element printing ${ f.key }, so its look is not read` );
	}
	const inside = withinTree( m, slide );
	const printing = ( f ) => inside.find( ( e ) => f.element === entry( e )?.template?.key );
	for ( const [ setting, keys ] of Object.entries( wraps ) ) {
		const slot = settings[ setting ]?.slot;
		const held = keys.map( ( k ) => fields.find( ( f ) => f.key === k ) ).map( ( f ) => f && printing( f ) );
		if ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) || ! held.every( Boolean ) ) {
			continue;
		}
		let box = held[ 0 ];
		while ( box && ! held.every( ( e ) => withinTree( m, box ).includes( e ) ) ) {
			box = m.byKey[ box.parentKey ];
		}
		const others = fields.filter( ( f ) => ! keys.includes( f.key ) ).map( printing );
		if ( box && box !== slide && inside.includes( box ) && ! others.some( ( e ) => e && withinTree( m, box ).includes( e ) ) ) {
			out.slots[ slot ] = finder( box );
		}
	}
	return out;
}

// The draft element a drawn card draws its picture on: the first `img`, or element painting a `url()` background, in the
// card itself, else in the first other use of the card's draft element that draws one, its own loop's copies first (a card
// with no photo draws a placeholder). Returns null when no use draws a picture.
const isPicture = ( e ) => 'img' === e.tag || /background(-image)?\s*:[^;]*url\(/.test( String( e.attrs?.style || '' ) );

export function cardPicture( { card, m } ) {
	const same = copylessKey( card.key );
	const isCopy = ( x ) => !! same && copylessKey( x.key ) === same;
	const uses = m.els.filter( ( x ) => x !== card && ( isCopy( x ) || ( undefined !== card.tpl && x.template === card.template && x.tpl === card.tpl ) ) );
	for ( const use of [ card, ...uses.filter( isCopy ), ...uses.filter( ( x ) => ! isCopy( x ) ) ] ) {
		const picture = withinTree( m, use ).find( isPicture );
		if ( picture ) {
			return picture;
		}
	}
	return null;
}

// Names the picture element of every product card node that has none yet (`rule`: rules.productTile, its block and
// `pictureSlot`), so what the draft does to the photo (its hover zoom) reaches that part. `nodes`: draft key => node
// (lib/skeleton-paint-conservation.mjs::nodesByRef); `cardOf`: the key of the card element a node's key stands for.
// Changes the nodes in place and returns [ { key, slot, finder } ] for each one named.
export function nameCardPictures( { nodes, m, rule, cardOf = ( key ) => key } ) {
	const slot = rule?.pictureSlot;
	const named = [];
	for ( const [ key, node ] of slot ? nodes : [] ) {
		const card = rule.block === node.name && ! node.draftSlots?.[ slot ] ? m.byKey[ cardOf( key ) ] : null;
		const drawn = card ? cardPicture( { card, m } ) : null;
		const finder = drawn ? m.tplFinder( drawn ) : null;
		if ( finder ) {
			node.draftSlots = { ...node.draftSlots, [ slot ]: finder };
			named.push( { key, slot, finder } );
		}
	}
	return named;
}

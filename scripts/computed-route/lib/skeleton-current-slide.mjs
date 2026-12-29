// The one visible card of a current-item slider (data/skeleton-decisions.json `rules.slider`). A draft that shows one review at a
// time (a card printing `cur.text`, `cur.name`, the code moving the index) has no list of slides in its markup, so the slider is
// a client decision with no `slides` and its slide block was placed by Fill with words only: the card's own look (its colour,
// corners, padding) and each part's look was read nowhere, and the block's default card stood in its place. The card is the
// slide's wrapper: the lowest element that holds every element printing a field of the current item
// (lib/fill-list-items.mjs::currentFieldElements). It is read once and stands for every item (the slide node carries
// `itemTemplate`, and Fill gives each item a copy, lib/fill-list-content.mjs::expandTemplate).
import { currentFieldElements } from './fill-list-items.mjs';
import { matchFields, contentKeysSql } from './fill-list-content.mjs';
import { glyphy } from './skeleton-part-pairing.mjs';
import { slideSlots } from './skeleton-child-slots.mjs';

// Returns { card: the inventory element that is the slide's wrapper, slideFields: [ { key: the slide block's content setting the
// field fills, element: the template key of the element printing it } ], imageFields: [ { key: the slide block's picture setting,
// element: the inventory element drawing the picture } ] } or null. facts: the skeleton facts (`q`); factRecord:
// the draft's fact record; entry( element ): the record's entry of an inventory element (lib/skeleton-record.mjs::recordView);
// slideBlock: the slider's one child block.
export function currentSlide( { facts, factRecord, inventory, rootKey, rootComponent = null, slideBlock, entry } ) {
	const cur = slideBlock && factRecord ? currentFieldElements( { inventory, facts: factRecord, rootKey, rootComponent } ) : null;
	if ( ! cur ) {
		return null;
	}
	const keys = facts.q( contentKeysSql(), slideBlock )
		.map( ( r ) => ( { key: r.attr_name, type: r.attr_type, role: r.role } ) );
	const { map } = matchFields( cur.fields.map( ( f ) => ( { name: f.name, image: f.image } ) ), keys );
	const slideFields = cur.fields.filter( ( f ) => ! f.image && map[ f.name ] && entry( f.element )?.template?.key )
		.map( ( f ) => ( { key: map[ f.name ], element: entry( f.element ).template.key } ) );
	// The picture fields the slide block has a setting for (the reviewer's photo, `avatarSource`): the element drawing each stays
	// with the list pass, which writes a picture the draft ships; `avatarBadge` reads the one the draft leaves empty.
	const imageFields = cur.fields.filter( ( f ) => f.image && map[ f.name ] && entry( f.element )?.template?.key )
		.map( ( f ) => ( { key: map[ f.name ], element: f.element } ) );
	return { card: cur.card, slideFields, imageFields };
}

// The elements inside a current-item slider that a client decision removed (the intake review's remove mark, whose meaning is
// "absorbed into its parent block") are drawn by the slider: its arrows, dots and the wrappers holding them, and inside the card
// the slide block's own parts (a quote mark, the footer round the name). Each such row, and each row inside one, is re-recorded
// in place as absorbed, so paint conservation reads it as a host part (lib/skeleton-paint-conservation.mjs `host-unread`) and the
// part pairing reads it at the host's calibrated slot (lib/skeleton-conserve-slots.mjs::absorbedSlots, lib/skeleton-part-pairing.mjs
// ::pairAbsorbed), as the slider rule's own path absorbs the controls of a slider no decision names (rules.slider). An element
// inside the card is absorbed into the card (the slide node reads there), every other into the slider. A row removed by a rule
// (a brief-only line) is left alone. rows: the proposal's rows by key (rowOf); kids( x ): an element's child elements; drawn: the
// reason of a row whose element the slide draws as a part of its own (the empty round photo badge, `avatarBadge`), by key.
// Returns the keys re-recorded.
export function absorbDecidedRemovals( { e, card, block, slideBlock, rowOf, kids, drawn = {} } ) {
	const decided = ( row ) => 'remove' === row?.action && 'client decision' === row.source;
	const done = [];
	const visit = ( x, removedBy, inCard ) => {
		for ( const k of kids( x ) ) {
			const row = rowOf[ k.key ];
			const by = decided( row ) ? k.key : removedBy && row && 'remove' === row.action && row.reason === `inside a removed element (${ removedBy })` ? removedBy : null;
			const here = inCard || k.key === card.key;
			if ( by ) {
				const into = k.key === card.key || ! here ? e.key : card.key;
				const owner = here && k.key !== card.key ? slideBlock : block;
				const stale = decided( row ) ? `the client decision for ${ k.key } (remove) is read as its meaning: ${ owner } draws this element` : null;
				Object.assign( row, { action: 'absorbed', reason: k.key === card.key ? `the slide's wrapper: ${ slideBlock } reads it and stands for every item` : drawn[ k.key ] ?? `drawn by ${ owner }: the current-item slider draws its controls and the slide its own parts`, source: null, rule: 'slider', into, stale } );
				done.push( k.key );
			}
			visit( k, by, here );
		}
	};
	visit( e, null, false );
	return done;
}

// The slots a current-item slider reads its own controls at (rules.slider.controlSlots: a role to the setting whose calibrated
// slots are that role's element). The controls are the draft's own buttons inside the slider and outside the card, told apart by
// the draft's code: a control that is a copy of a loop (`sc-for` membership) is a dot, one per item; any other is an arrow, in
// document order. `arrow`: each arrow at the setting's slots in their `:nth-of-type` order; `arrowRow` (true): the element holding
// both arrows, at the arrow slots' shared parent path; `dot`: the first dot at the setting's slot with its pseudo-element layer
// left off (a layer is read from its element, lib/skeleton-part-slots.mjs::partSlots), or, with `dotLayer` (a state word), the
// dots read as the layer the setting's slots name, the current dot in that state, and the first slot also with its pseudo-element left
// off (the dot button's own box, read at the same draft dot); `dotRow`: the element holding the dots, at the
// setting's slot. A role the draft draws no element for, or a setting with no slot, is a note. Returns { slots: { <calibrated
// path>: finder }, layers: { <slot read as a layer>: [ the tpl finder of every copy it may be read at ] }, states: { slot: state },
// notes: [text] }. `controls`: the draft's controls already told apart by the handlers they call (lib/skeleton-widgets.mjs: the buttons
// whose click scrolls the track or moves the index it reads), wherever they sit; without it the controls are the buttons inside `e`
// and outside the card. `partSettings( name )`: the settings of the part a setting is on (the framework DB's css_element), so a role's
// slots are those of every setting the part holds, not only the named one. The arrows' row is read only where it lies inside `e`.
const PSEUDO_END = /::[a-z-]+$/;
// Run in the draft page: of the elements the draft stamps from template number `n` under the import host `chain` names (the
// walker's tpl chain, scripts/parity/lib/collect.mjs::resolveFinder), the current one (the copy whose inline style is unlike
// every other's, the others all agreeing) or, with current false, the first other copy. Self-contained, so it can be serialised.
function dotIn( doc, chain, n, current ) {
	const ph = ( x ) => ( x.parentElement ? x.parentElement.closest( '.sc-host' ) : null );
	const parts = chain.split( '>' );
	let host = [ ...doc.querySelectorAll( '.sc-host' ) ].find( ( h ) => ! ph( h ) && h.dataset.scName === parts[ 0 ] ) || null;
	for ( const part of parts.slice( 1 ) ) {
		const p = /^(.*?)(?:@(\d+))?#(\d+)$/.exec( part );
		const o = host;
		host = ! o || ! p ? null : [ ...o.querySelectorAll( '.sc-host' ) ].filter( ( h ) => ph( h ) === o && h.dataset.scName === p[ 1 ] && ( undefined === p[ 2 ] || h.dataset.dcTpl === p[ 2 ] ) )[ Number( p[ 3 ] ) ] || null;
	}
	const ds = host ? [ ...host.querySelectorAll( `[data-dc-tpl="${ n }"]` ) ].filter( ( d ) => ph( d ) === host ) : [];
	const look = ( d ) => d.getAttribute( 'style' ) || '';
	const odd = ds.filter( ( d ) => 1 === ds.filter( ( o ) => look( o ) === look( d ) ).length );
	const cur = 1 === odd.length && ds.length > 2 ? odd[ 0 ] : null;
	// The resting dot read is the one after the current: the controls left the one before it, which may still be fading.
	return current ? cur : ( cur ? ds[ ( ds.indexOf( cur ) + 1 ) % ds.length ] : ds[ 0 ] ) || null;
}
// The draft elements a node reads through a finder that picks a copy by its state (a slider's dots, whose current one moves while the
// page is read): no fixed copy of them is ever read beside it. node: a skeleton node; returns a Set of element keys.
export const readByState = ( node ) => new Set( Object.entries( node.draftLayers || {} ).filter( ( [ slot ] ) => node.draftSlots?.[ slot ]?.js ).flatMap( ( [ , copies ] ) => copies.map( ( c ) => c.tpl ) ) );

// A walker finder (lib/fill-skeleton.mjs, `js`) for one of the dots stamped like the element `key` (a tpl key): the current one
// or a resting one, found where the walker reads it (dotIn). Null for a key that is not a tpl key.
export const dotFinder = ( key, current ) => {
	const k = /^(.+)\/(\d+)#\d+$/.exec( String( key ) );
	return k ? { js: `( root ) => ( ${ dotIn.toString() } )( root.ownerDocument || root, ${ JSON.stringify( k[ 1 ] ) }, ${ Number( k[ 2 ] ) }, ${ !! current } )` } : null;
};
const nthOf = ( p ) => Number( /:nth-of-type\((\d+)\)(?:::[a-z-]+)?$/.exec( p )?.[ 1 ] ?? 0 );
export function controlSlots( { cfg, e, card, m, finder, settings = {}, controls: told = null, partSettings = null } ) {
	const out = { slots: {}, layers: {}, states: {}, notes: [] };
	if ( ! cfg ) {
		return out;
	}
	const below = ( x ) => m.kids( x ).filter( ( k ) => ! m.isPart( k ) && k.key !== card?.key ).flatMap( ( k ) => [ k, ...below( k ) ] );
	const controls = told ?? below( e ).filter( ( x ) => 'button' === x.tag || 'button' === x.attrs?.role );
	const looped = ( x ) => ( x.membership || [] ).some( ( s ) => 'sc-for' === s.kind );
	const dots = controls.filter( looped );
	const arrows = controls.filter( ( x ) => ! looped( x ) );
	const slotsOf = ( role ) => {
		const names = [ ...new Set( [ cfg[ role ], ...( partSettings && 'arrow' === role && 'string' === typeof cfg[ role ] ? partSettings( cfg[ role ] ) : [] ) ] ) ];
		const list = [ ...new Set( names.flatMap( ( n ) => ( settings[ n ]?.slots?.length ? settings[ n ].slots : [ settings[ n ]?.slot ] ) ).filter( ( p ) => 'string' === typeof p && '' !== p && ( 'arrow' !== role || ! PSEUDO_END.test( p ) ) ) ) ];
		// An arrow's own slots only: a slot of a part drawn inside it (the arrow's icon) is another element than the arrow.
		const own = 'arrow' === role ? list.filter( ( p ) => ! list.some( ( q ) => q !== p && p.startsWith( `${ q } > ` ) ) ) : list;
		! own.length && cfg[ role ] && out.notes.push( `the calibration has no slot for ${ cfg[ role ] }, so the slider's ${ role } is not read` );
		return own;
	};
	if ( cfg.arrow ) {
		const at = slotsOf( 'arrow' ).sort( ( a, b ) => nthOf( a ) - nthOf( b ) );
		at.forEach( ( p, i ) => ( arrows[ i ] ? ( out.slots[ p ] = finder( arrows[ i ] ) ) : out.notes.push( `the draft draws ${ arrows.length } arrow${ 1 === arrows.length ? '' : 's' }, so ${ p } is not read` ) ) );
		// The row holding both arrows (the slider's stage) sits at the arrow slots' shared parent path.
		const parents = [ ...new Set( at.map( ( p ) => p.split( ' > ' ).slice( 0, -1 ).join( ' > ' ) ) ) ];
		const row = arrows[ 0 ] && m.byKey[ arrows[ 0 ].parentKey ];
		const lies = ( x ) => {
			for ( let up = x; up; up = m.byKey[ up.parentKey ] ) {
				if ( up === e ) {
					return true;
				}
			}
			return false;
		};
		cfg.arrowRow && 1 === parents.length && '' !== parents[ 0 ] && row && row !== e && lies( row ) && arrows.every( ( a ) => a.parentKey === row.key ) && ( out.slots[ parents[ 0 ] ] = finder( row ) );
	}
	if ( cfg.dot && dots.length && cfg.dotLayer ) {
		// The block draws each dot as a layer of its button (the setting's slots end in a pseudo-element) where the draft draws
		// the button itself: the draft's dot is read as that layer. The block renders its first dot current at rest, so the
		// first slot reads the draft's current dot in that state and the second a resting dot. The current dot is the one copy
		// drawn unlike every other, which all agree. The draft's controls move the current item while it is read, so each dot is
		// found where it is read (dotFinder), never as a fixed copy.
		const at = slotsOf( 'dot' ).sort( ( a, b ) => nthOf( a ) - nthOf( b ) );
		const look = ( d ) => d.attrs?.style ?? '';
		const odd = dots.filter( ( d ) => 1 === dots.filter( ( o ) => look( o ) === look( d ) ).length );
		const current = 1 === odd.length && dots.length > 2 ? odd[ 0 ] : null;
		const rest = dots.find( ( d ) => d !== current );
		const pairs = [ [ at[ 0 ], current, cfg.dotLayer, true ], [ at[ 1 ], rest, null, false ] ].filter( ( [ p, d ] ) => p && d && PSEUDO_END.test( p ) );
		pairs.forEach( ( [ p, d, state, cur ] ) => ( out.slots[ p ] = dotFinder( d.key, cur ), out.layers[ p ] = dots.map( ( x ) => finder( x ) ), state && ( out.states[ p ] = state ) ) );
		// The dot button's own box (the slot with the pseudo-element left off) is the draft's dot too: the draft draws the button itself
		// where the block draws a button round the painted dot, so its box (size, spacing) is read at a draft dot as well. The box is
		// one size for every dot, so it is read at a resting dot: the current dot is the one drawn wider (the 28px pill among 8px dots),
		// and its width written as the button size spread the dots apart (IN-079). Only where the draft names no resting dot is it read at
		// the current one, in its state. Where both slots read one draft element, Fill's residual pass writes each property once, on the
		// part a setting paints.
		const resting = pairs.find( ( [ , , , cur ] ) => ! cur );
		pairs.slice( 0, 1 ).forEach( ( [ p, d, state, cur ] ) => {
			const own = p.replace( PSEUDO_END, '' );
			const [ , rd ] = resting ?? [ p, d ];
			out.slots[ own ] = dotFinder( rd.key, resting ? false : cur );
			! resting && state && ( out.states[ own ] = state );
		} );
		! current && out.notes.push( 'no dot is drawn unlike the others, so the current dot is not read' );
	} else if ( cfg.dot && dots.length ) {
		const [ p ] = slotsOf( 'dot' );
		p && ( out.slots[ p.replace( PSEUDO_END, '' ) ] = finder( dots[ 0 ] ) );
	}
	if ( cfg.dotRow && dots.length ) {
		const [ p ] = slotsOf( 'dotRow' );
		const row = m.byKey[ dots[ 0 ].parentKey ];
		p && row && row !== e && dots.every( ( d ) => d.parentKey === row.key ) && ( out.slots[ p ] = finder( row ) );
	}
	cfg.dot && ! dots.length && out.notes.push( 'the draft draws no dot (no control copied by a loop), so the dots are not read' );
	return out;
}

// The card's own mark (rules.slider.cardMark: { slot: <a setting calibrated on the mark>, text: <the content setting printing
// it> }): the first element in the card (its children and what they hold, in document order) that holds no other element, prints no
// field of the item and whose own words are a glyph (a short run of characters with no letter or digit,
// lib/skeleton-part-pairing.mjs::glyphy), set before the first child that prints a field (a quote mark over the quote, beside a row
// of stars or alone). It is read at the setting's slot and its characters are the slide's text setting. The record places the
// mark's settings at the part a page setting the text draws (lib/setting-record.mjs::conditionalPaths). `skip`: element keys that are
// not the mark (the card's run of stars is a run of glyphs too). Returns { slots, attributes, notes }.
export function cardMark( { cfg, card, m, finder, settings = {}, fieldKeys = [], entry, skip = [], stars = null } ) {
	const out = { slots: {}, attributes: {}, notes: [] };
	if ( ! cfg?.slot || ! cfg?.text ) {
		return out;
	}
	const kids = m.kids( card ).filter( ( k ) => ! m.isPart( k ) );
	const prints = ( x ) => fieldKeys.includes( entry( x )?.template?.key ) || m.kids( x ).some( prints );
	const first = kids.findIndex( prints );
	const within = ( x ) => [ x, ...m.kids( x ).filter( ( k ) => ! m.isPart( k ) ).flatMap( within ) ];
	const mark = kids.slice( 0, first < 0 ? kids.length : first ).flatMap( within ).find( ( k ) => ! skip.includes( k.key ) && ! m.kids( k ).length && glyphy( m.words( k ) ) && ! /[\p{L}\p{N}]/u.test( m.words( k ) ) );
	const slot = settings[ cfg.slot ]?.slot;
	if ( ! mark ) {
		return out;
	}
	if ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) ) {
		out.notes.push( `the calibration has no element slot for ${ cfg.slot }, so the card's mark ${ mark.key } is not read` );
		return out;
	}
	out.slots[ slot ] = finder( mark );
	out.attributes[ cfg.text ] = String( m.words( mark ) ).trim();
	// A mark closing the line the stars are on (one flex row, the stars first) is placed there by the block's own setting.
	const line = m.byKey?.[ mark.parentKey ];
	const style = String( line?.attrs?.style ?? '' );
	const along = line && line !== card ? m.kids( line ).map( ( k ) => k.key ) : [];
	if ( cfg.starsRow && stars && /(?:^|;)\s*display:\s*(?:inline-)?flex\b/.test( style ) && ! /flex-direction:\s*column/.test( style ) && along.indexOf( stars.key ) >= 0 && along.indexOf( stars.key ) < along.indexOf( mark.key ) ) {
		out.attributes[ cfg.starsRow.setting ] = cfg.starsRow.value;
	}
	return out;
}

// The slide card the slider's own card setting is calibrated at (rules.slider.cardSlot: { setting }): the slider's card style is read at the
// slide block's box inside the slide wrapper, so the draft's slide card (every slide is drawn alike: the first is read) is the finder at that
// slot. A setting with no element slot is a note. Returns { slots, notes }.
export function cardSlot( { cfg, card, finder, settings = {} } ) {
	const out = { slots: {}, notes: [] };
	if ( ! cfg?.setting || ! card ) {
		return out;
	}
	const slot = settings[ cfg.setting ]?.slot;
	if ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) ) {
		out.notes.push( `the calibration has no element slot for ${ cfg.setting }, so the slide card ${ card.key } is not read` );
		return out;
	}
	out.slots[ slot ] = finder( card );
	return out;
}

// The run of stars a card prints (rules.slider.rating: { run: the regular expression a run of star glyphs matches, slot: <a setting
// calibrated on the block's rating part> }): the deepest element inside the card whose words are such a run, read at the setting's
// slot. Which stars are filled and the score stay with lib/skeleton-widgets.mjs::ratingsOf. Returns { slots, notes }.
export function ratingSlot( { cfg, card, m, finder, settings = {} } ) {
	const out = { slots: {}, notes: [] };
	if ( ! cfg?.slot || ! cfg?.run ) {
		return out;
	}
	const run = new RegExp( cfg.run, 'u' );
	const deepest = ( x ) => m.kids( x ).filter( ( k ) => ! m.isPart( k ) ).map( deepest ).find( Boolean ) ?? ( run.test( String( m.words( x ) ).replace( /\s+/g, '' ) ) ? x : null );
	const stars = m.kids( card ).filter( ( k ) => ! m.isPart( k ) ).map( deepest ).find( Boolean );
	const slot = settings[ cfg.slot ]?.slot;
	if ( ! stars ) {
		return out;
	}
	if ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) ) {
		out.notes.push( `the calibration has no element slot for ${ cfg.slot }, so the card's stars ${ stars.key } are not read` );
		return out;
	}
	out.slots[ slot ] = finder( stars );
	out.el = stars;
	return out;
}

// Every part of one slide a review slider's rule reads at the draft (rules.slider): the parts that print the loop's fields
// (`slideSlots`), the card's glyph over its fields (`cardMark`: its characters become the slide's mark text) and its run of stars
// (`rating.slot`). One reading for a slide of a list (lib/skeleton-propose.mjs, a slider with `slides`) and for the one visible
// card of a current-item slider, so both read the same parts. rules: the slider rule; fields: the slide block's content settings the
// loop fills, with the template element printing each; card: the slide's wrapper element. Returns { slots, attributes, notes }.
export function slideParts( { rules, fields = [], card, m, entry, finder, settings = {} } ) {
	const parts = slideSlots( { cfg: rules?.slideSlots, wraps: rules?.slideWraps, fields, slide: card, m, entry, finder, settings } );
	const stars = ratingSlot( { cfg: rules?.rating, card, m, finder, settings } );
	const mark = cardMark( { cfg: rules?.cardMark, card, m, finder, settings, fieldKeys: fields.map( ( f ) => f.element ), entry, skip: [ stars.el?.key ], stars: stars.el } );
	return { slots: { ...parts.slots, ...mark.slots, ...stars.slots }, attributes: { ...mark.attributes }, notes: [ ...parts.notes, ...mark.notes, ...stars.notes ] };
}

// The round badge a review card draws beside the reviewer's name for a picture the draft has not got yet (rules.slider.avatarBadge:
// { image: <the slide's picture setting>, on: <its boolean that draws an empty round badge when the card has no picture>, slot: <a
// setting calibrated on that badge> }). The picture's element is the draft's own empty image slot (an `image-slot` with no `src`,
// whose id the item's field fills and no uploaded file answers), so the card draws a circle there, never a picture. The badge is the
// element round the slot when it holds nothing else (a span with the circle's size, border and fill), else the slot itself. It is
// read at the setting's slot (the size, fill and border the draft gives it) and `on` is written true on the slide; a picture
// the item does have (Fill's list pass writes it into the picture setting) is drawn instead, and the badge stays off the page.
// A picture field drawn by anything but an empty image slot (a real `img`, a slot with a `src`) is left to the list pass.
// Returns { slots, attributes, absorb: [ the badge's element and the slot inside it ], notes }.
export function avatarBadge( { cfg, card, m, finder, settings = {}, imageFields = [] } ) {
	const out = { slots: {}, attributes: {}, absorb: [], notes: [] };
	const field = cfg?.image ? imageFields.find( ( f ) => f.key === cfg.image ) : null;
	const el = field ? m.byKey[ field.element.key ] : null;
	if ( ! cfg?.on || ! cfg?.slot || ! el || 'image-slot' !== el.tag || el.attrs?.src ) {
		return out;
	}
	const up = m.byKey[ el.parentKey ];
	const holder = up && up !== card && ! m.words( up ) && 1 === m.kids( up ).filter( ( k ) => ! m.isPart( k ) ).length ? up : null;
	const badge = holder ?? el;
	const slot = settings[ cfg.slot ]?.slot;
	out.attributes[ cfg.on ] = true;
	out.absorb = [ badge, ...( holder ? [ el ] : [] ) ];
	if ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) ) {
		out.notes.push( `the calibration has no element slot for ${ cfg.slot }, so the empty round badge ${ badge.key } is drawn at the block's own size and fill, not the draft's` );
		return out;
	}
	out.slots[ slot ] = finder( badge );
	return out;
}

// The layout around WooCommerce's working block on the cart and checkout templates (Spec 48 FR-48-87; data/template-pieces.json
// kind `woo-layout`). The skeleton placed WooCommerce's Cart or Checkout block (rules.commerceRegion.roles) at the draft's commerce
// region (lib/skeleton-commerce-region.mjs::commerceRegion). That region is the element laying out the form beside the order
// summary; WooCommerce's block draws both columns itself, so where every part the region lays out is one WooCommerce's block
// draws, the block stands in for the whole layout element:
//   - every node the skeleton built from an element inside the region is dropped (a static imitation of a part the block
//     draws: the phone's "show order summary" toggle and its total), and the block's width variants that name such an element;
//   - the block is marked `draftStandsFor: { tpl: <region> }`, so Fill counts the region's element as the block's own and no
//     wrapper reads the region's column template as its layout (lib/region-stand-in.mjs);
//   - the head of the form column that is the draft's own content (an eyebrow and the page's heading: plain text and headings
//     with words of their own, before anything else) is kept as the draft's own blocks right before the block, in the
//     draft's order; lib/template-piece-woo-content.mjs then puts them at the top of the Checkout block's form column.
// Each part is told by what it is, from the fact record and the draft's logic, never by its words:
//   - form              holds a checkout entry field: a field the visitor types into (no tick, choice or button) that is an
//                       email or phone field or carries a name, address or card autocomplete token (rules.commerceRegion.
//                       checkoutEntry, the tokens the region itself is found by);
//   - order summary     holds no entry field and shows a currency amount (rules.commerceRegion.money); a discount code box
//                       in it is no entry field;
//   - duplicate summary holds no entry field and loops over a list an order summary loops over (the phone's second copy);
//   - summary toggle    holds no entry field and holds a control whose handler opens a state key that a summary's condition
//                       reads (lib/skeleton-handler-opens.mjs::handlerOpens, the condition's `logic.via`);
//   - in the form column's head: an express-payment group (two or more buttons that neither submit the form nor run a
//     handler: a wallet button's work is its payment provider's) and a divider (an element whose own words sit between two
//     or more empty boxes) are WooCommerce's block's own; a heading and plain text before it are the draft's.
// A region holding any other part is left as it is, with a note naming the part.
// The region's own width cap and centring (Mama's checkout grid: max-width 1160px, margin auto) belong to no node once the block
// stands for it, so the node built from the region's parent element names the region in its `draftBandWrappers`: Fill reads the
// region's box as that node's content band (lib/fill-band.mjs), which holds the block.
// Outside the region, a heading or text holding a piece whose words are a count of the list the region's lines loop over (the
// basket's `{{ count }}`, `items.reduce( ( a, x ) => a + x.qty, 0 )` over the `items` the lines loop) is the live basket count
// (basketCounts): the node becomes a row holding its own words and an `sgs/text` drawing the "Basket count" format
// (`<span class="sgs-basket-count">`, filled by src/shared/cart-live/basket-count.js), which reads the piece's look. The row
// has no draft element, so its gap (one word space at the heading's font size) and its items alignment (the count's
// `vertical-align`) are read from the heading's and the count's draft elements and travel as the row's `decided`. Where the
// draft's boxes show one line of words with the count off the baseline, the row aligns to the top instead and the count takes
// its drawn offset as its own margin (pieceMargins).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventoryModel } from './skeleton-model.mjs';
import { commerceRegion } from './skeleton-commerce-region.mjs';
import { fingerprintOf } from './identity.mjs';
import { handlerOpens } from './skeleton-handler-opens.mjs';
import { templateKeyOf } from './fact-key.mjs';
import { countedDecls, listDecls, logicOf } from './shop-parts-logic.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const DECISIONS = path.resolve( HERE, '..', 'data', 'skeleton-decisions.json' );
export const regionRule = () => JSON.parse( fs.readFileSync( DECISIONS, 'utf8' ) ).rules.commerceRegion;

const NOT_TYPED = [ 'checkbox', 'radio', 'hidden', 'submit', 'button', 'reset', 'image', 'file', 'range', 'color' ];
const CONDITIONS = [ 'sc-if', 'sc-else' ];
const CONSTRUCTS = [ ...CONDITIONS, 'sc-for', 'dc-import', 'template' ];
const CONTROLS = [ 'a', 'button', 'input', 'select', 'textarea', 'label', 'details', 'summary' ];
const ws = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const nOf = ( key ) => Number( String( key ).split( '/' ).pop().replace( /#.*$/, '' ) );

// The fact record's template tree of one component, with the reads this builder makes on it.
export function templateView( facts, component, rule = regionRule() ) {
	const all = Object.values( facts?.elements || {} ).map( ( e ) => e.template ).filter( ( t ) => t?.component === component );
	const byKey = Object.fromEntries( all.map( ( t ) => [ t.key, t ] ) );
	const children = ( key ) => all.filter( ( t ) => t.parent === key ).sort( ( a, b ) => nOf( a.key ) - nOf( b.key ) );
	const below = ( key ) => all.filter( ( t ) => ( t.parentChain || [] ).includes( key ) );
	const typeOf = ( t ) => String( t.attrs?.type ?? '' ).toLowerCase();
	const isField = ( t ) => [ 'input', 'select', 'textarea' ].includes( t.tag ) && ! NOT_TYPED.includes( typeOf( t ) );
	const tokens = new RegExp( rule.checkoutEntry?.autocomplete || '^$', 'i' );
	const isEntry = ( t ) => isField( t ) && ( ( rule.checkoutEntry?.types || [] ).includes( typeOf( t ) ) || tokens.test( String( t.attrs?.autocomplete ?? t.attrs?.autoComplete ?? '' ) ) );
	const via = ( key ) => facts.elements[ key ]?.logic?.via ?? '';
	// Words the template writes as a live value (a text hole), so a copy of them would be a static imitation.
	const liveWords = ( t ) => ( t.holes || [] ).some( ( h ) => ! /^(attr|style):/.test( h.where || '' ) );
	// A button submits when the draft says so, or when it sits in a form and says no other type.
	const submits = ( t ) => 'submit' === typeOf( t ) || ( ! typeOf( t ) && ( t.parentChain || [] ).some( ( k ) => 'form' === byKey[ k ]?.tag ) );
	return { byKey, children, below, isField, isEntry, via, liveWords, submits };
}

// The state keys of a component that an expression reads (`m && S.sumOpen` reads sumOpen).
const keysRead = ( expr, keys ) => keys.filter( ( k ) => new RegExp( `\\.${ k }\\b` ).test( expr ) );

// The region's parts as what they are: [{ kind, key, why }] in the draft's order (kind null: none of the block's parts).
// `parts`: the region's child template elements (a condition or an element each).
export function classifyParts( v, parts, env ) {
	const money = new RegExp( env.rule.money );
	const read = parts.map( ( t ) => {
		const inside = [ t, ...v.below( t.key ) ];
		const shown = inside.map( ( x ) => env.served( x.key ) ).filter( Boolean );
		const top = shown.find( ( e ) => ! shown.includes( env.m.byKey[ e.parentKey ] ) );
		// The conditions the part shows under: the part itself and each one condition wrapping the next.
		const gates = [];
		for ( let c = t; c && CONDITIONS.includes( c.tag ); c = 1 === v.children( c.key ).length ? v.children( c.key )[ 0 ] : null ) {
			gates.push( c );
		}
		return { t, inside, fields: inside.filter( v.isEntry ).length, money: !! top && money.test( String( top.allText ?? env.m.words( top ) ) ), lists: inside.filter( ( x ) => 'sc-for' === x.tag && x.own?.list ).map( ( x ) => x.own.list ), gates: gates.flatMap( ( g ) => keysRead( v.via( g.key ), env.keys ) ) };
	} );
	const summaryLists = new Set( read.filter( ( r ) => ! r.fields && r.money ).flatMap( ( r ) => r.lists ) );
	const twin = ( r ) => ! r.fields && ! r.money && r.lists.find( ( l ) => summaryLists.has( l ) );
	// A control's handler opening a state key another money-showing or twin part shows under.
	const toggles = ( r ) => {
		const shownBy = new Set( read.filter( ( o ) => o !== r && ! o.fields && ( o.money || twin( o ) ) ).flatMap( ( o ) => o.gates ) );
		for ( const ev of r.inside.flatMap( ( x ) => x.events || [] ) ) {
			const opened = /^[A-Za-z_$][\w$]*$/.test( ev.expr || '' ) ? [ ...env.opens( ev.expr ) ].filter( ( k ) => shownBy.has( k ) ) : [];
			if ( opened.length ) {
				return `its control's ${ ev.name } handler ${ ev.expr } opens ${ opened.join( ', ' ) }, which a summary's condition reads`;
			}
		}
		return null;
	};
	return read.map( ( r ) => {
		const key = r.t.key;
		if ( r.fields ) {
			return { kind: 'form', key, why: `holds ${ r.fields } checkout entry field(s)` };
		}
		const toggle = toggles( r );
		if ( toggle ) {
			return { kind: 'summary toggle', key, why: toggle };
		}
		if ( r.money ) {
			return { kind: 'order summary', key, why: 'shows a currency amount and holds no checkout entry field' };
		}
		return twin( r ) ? { kind: 'duplicate summary', key, why: `loops over ${ twin( r ) }, the list an order summary loops over` } : { kind: null, key, why: `<${ r.t.tag }> is no part WooCommerce's block draws` };
	} );
}

// The lists a condition's test counts (`items.length > 0` counts items).
const countedLists = ( expr ) => new Set( [ ...String( expr ?? '' ).matchAll( /([A-Za-z_$][\w$.]*)\.length\b/g ) ].map( ( m ) => m[ 1 ] ) );

// The region's other data branches: the conditions beside the one the region shows under that the block draws in its place.
// The region's nearest condition (`sc-if` on its parent chain) is its data branch when its test counts a list; a sibling
// condition is the other branch when it is the `sc-else` of that branch or its test counts one of the same lists (the
// basket's `empty`, `items.length === 0`, beside `hasItems`, `items.length > 0`): WooCommerce's block draws that state
// too (the Cart block's empty basket). Returns the template keys of the other branches' child elements.
export function otherBranches( v, regionKey ) {
	let gate = null;
	for ( let k = v.byKey[ regionKey ]?.parent; k && ! gate; k = v.byKey[ k ]?.parent ) {
		'sc-if' === v.byKey[ k ]?.tag && ( gate = v.byKey[ k ] );
	}
	const lists = gate ? countedLists( v.via( gate.key ) ) : new Set();
	if ( ! lists.size ) {
		return [];
	}
	const siblings = v.children( gate.parent );
	const at = siblings.indexOf( gate );
	return siblings.filter( ( t, i ) => t !== gate && ( ( 'sc-else' === t.tag && i === at + 1 ) || ( 'sc-if' === t.tag && [ ...countedLists( v.via( t.key ) ) ].some( ( l ) => lists.has( l ) ) ) ) ).flatMap( ( t ) => v.children( t.key ).map( ( c ) => c.key ) );
}

// The head of the form column: [{ t, kind }] in the draft's order, up to the first part holding a field.
function headOf( v, form ) {
	const run = [];
	let stop = false;
	const visit = ( key ) => {
		for ( const t of v.children( key ) ) {
			if ( stop ) {
				return;
			}
			const inside = [ t, ...v.below( t.key ) ];
			const kids = v.children( t.key );
			if ( inside.some( v.isField ) || CONSTRUCTS.includes( t.tag ) ) {
				stop = true;
			} else if ( /^h[1-6]$/.test( t.tag ) ) {
				run.push( { t, kind: 'heading' } );
			} else if ( kids.length >= 2 && kids.every( ( k ) => 'button' === k.tag && ! ( k.events || [] ).length && ! v.submits( k ) ) ) {
				run.push( { t, kind: 'express payment' } );
			} else if ( ws( t.words ) && kids.length >= 2 && kids.every( ( k ) => ! ws( k.words ) && ! v.children( k.key ).length ) ) {
				run.push( { t, kind: 'divider' } );
			} else if ( ws( t.words ) && ! inside.some( ( x ) => CONTROLS.includes( x.tag ) ) ) {
				run.push( { t, kind: 'text' } );
			} else if ( kids.length && ! ws( t.words ) && ! CONTROLS.includes( t.tag ) ) {
				visit( t.key );
			} else {
				run.push( { t, kind: 'other' } );
				stop = true;
			}
		}
	};
	visit( form.key );
	return run;
}

const keyOf = ( node ) => node?.draftRef?.tpl ?? null;
// The "Basket count" format, as a text setting holds it.
const LIVE_COUNT = '<span class="sgs-basket-count">0</span>';

// The pieces outside the region whose words are the count of the region's lines: [{ host, chip, expr }] (template keys), where
// `chip` holds a text hole whose binding counts a variable a list the region loops over is drawn from, and `host` is its parent,
// which has words of its own. `L`: the draft's parsed logic (lib/shop-parts-logic.mjs::logicOf).
export function basketCounts( v, regionKey, L ) {
	const inRegion = ( t ) => t.key === regionKey || ( t.parentChain || [] ).includes( regionKey );
	const lines = new Set( v.below( regionKey ).filter( ( t ) => 'sc-for' === t.tag && t.own?.list ).flatMap( ( t ) => listDecls( L, t.own.list ) ) );
	if ( ! lines.size ) {
		return [];
	}
	return Object.values( v.byKey ).flatMap( ( t ) => {
		const host = v.byKey[ t.parent ];
		if ( inRegion( t ) || ! host || ! ws( String( host.words ?? '' ).replace( /\{\{[^}]*\}\}/g, '' ) ) ) {
			return [];
		}
		const hole = ( t.holes || [] ).find( ( h ) => 'text' === h.where && countedDecls( L, h.expr ).some( ( d ) => lines.has( d ) ) );
		return hole ? [ { host: host.key, chip: t.key, expr: hole.expr } ] : [];
	} );
}

// The widths the row's gap is read at, widest first (the device a value is written for: desktop, tablet, mobile).
const DEVICES = [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ];

// A CSS property of an element at one width: the browser's computed value from the inventory's read (`resolved`, so a heading sized
// by a class or a variable counts as much as one sized inline), else the one its served inline style declares, else null.
const readAt = ( el, property, width ) => {
	const computed = String( el?.resolved?.[ width ]?.[ property ] ?? '' ).trim();
	if ( computed ) {
		return computed;
	}
	const hit = String( el?.attrs?.style ?? '' ).match( new RegExp( `(?:^|;)\\s*${ property }\\s*:\\s*([^;]+?)\\s*(?:;|$)`, 'i' ) );
	return hit ? hit[ 1 ] : null;
};
const pxOf = ( el, property, width ) => {
	const hit = /^(-?[\d.]+)px$/.exec( readAt( el, property, width ) ?? '' );
	return hit ? Number( hit[ 1 ] ) : null;
};

// What `vertical-align` the count states, as the flex row's `align-items` (the count's own words sit on the line the way the row
// lines its items up: top at the start, bottom at the end, middle centred, baseline on the text baseline). Any other value (a
// length, a percentage, sub, super, text-top, text-bottom) is a position no items alignment draws.
const ALIGN_ITEMS = { top: 'flex-start', bottom: 'flex-end', baseline: 'baseline', middle: 'center' };

// One value per device from a reader `read( width )` -> `{ value, raw }` (`value`: what the setting is written as, null when not
// read or not mappable; `raw`: the unmappable thing the draft states, else null). A device whose value equals the one it inherits
// is not written again. `unread` names the devices with nothing read and no wider device to inherit from; `odd` the devices whose
// stated value no setting holds.
function perDevice( read ) {
	const value = {};
	const unread = [];
	const odd = [];
	let last = null;
	for ( const [ width, device ] of DEVICES ) {
		const r = read( width );
		if ( r.value ) {
			r.value !== last && ( value[ device ] = r.value );
			last = r.value;
		} else if ( r.raw ) {
			odd.push( { device, raw: r.raw } );
		} else if ( null === last ) {
			unread.push( device );
		}
	}
	return { value, unread, odd };
}
const widths = ( devices ) => `${ devices.join( ' and ' ) } width${ devices.length > 1 ? 's' : '' }`;

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
// An element's margin on each side at one width, in px: the computed side, else what the served inline style declares (the
// `margin-<side>` longhand or the `margin` shorthand), else 0.
const marginsOf = ( el, width ) => {
	const short = String( readAt( el, 'margin', width ) ?? '' ).split( /\s+/ ).filter( Boolean );
	const [ top, right = top, bottom = top, left = right ] = short;
	return Object.fromEntries( SIDES.map( ( side, i ) => [ side, parseFloat( readAt( el, `margin-${ side }`, width ) ?? [ top, right, bottom, left ][ i ] ) || 0 ] ) );
};

// Where the draft draws each piece beside one line of words, as the piece's own margin in a row aligned to the top, per device: its
// top is its drawn offset from the words' top, plus the words' top margin where the words' block draws the element's own margins
// (`wordsKeepMargin`; else the offset is from the element's content top, its padding and border being the row's). Centring the row
// instead would centre the piece against the words' margin box, not their line. Null, so the row's items alignment stands, where
// every piece sits on the baseline (flex aligns baselines whatever the margins), a box or the line height was not measured at a
// width, the words run over more than one line, or a piece's middle is outside them.
export function pieceMargins( { hostEl, pieceEls, wordsKeepMargin } ) {
	if ( pieceEls.every( ( p ) => DEVICES.every( ( [ w ] ) => 'baseline' === String( readAt( p, 'vertical-align', w ) ?? 'baseline' ).trim().toLowerCase() ) ) ) {
		return null;
	}
	const at = ( pieceEl, width ) => {
		const [ host, piece ] = [ hostEl?.box?.[ width ], pieceEl?.box?.[ width ] ];
		const line = pxOf( hostEl, 'line-height', width );
		if ( ! host?.h || ! piece?.h || ! line ) {
			return null;
		}
		const inset = wordsKeepMargin ? 0 : ( pxOf( hostEl, 'padding-top', width ) ?? 0 ) + ( pxOf( hostEl, 'border-top-width', width ) ?? 0 );
		const content = host.h - ( pxOf( hostEl, 'padding-top', width ) ?? 0 ) - ( pxOf( hostEl, 'padding-bottom', width ) ?? 0 );
		const offset = piece.y - host.y - inset;
		const middle = offset + piece.h / 2;
		if ( content >= line * 1.5 || middle < 0 || middle > host.h ) {
			return null;
		}
		const own = marginsOf( pieceEl, width );
		const top = offset + ( wordsKeepMargin ? marginsOf( hostEl, width ).top : 0 );
		return Object.fromEntries( SIDES.map( ( side ) => [ side, Math.round( ( 'top' === side ? top : own[ side ] ) * 10 ) / 10 ] ).filter( ( [ side, v ] ) => 'top' === side || v ).map( ( [ side, v ] ) => [ side, `${ v }px` ] ) );
	};
	const read = pieceEls.map( ( p ) => DEVICES.map( ( [ w ] ) => at( p, w ) ) );
	if ( read.some( ( per ) => per.includes( null ) ) ) {
		return null;
	}
	return read.map( ( per ) => Object.fromEntries( DEVICES.map( ( [ , device ], i ) => [ device, per[ i ] ] ).filter( ( [ , v ], i ) => 0 === i || JSON.stringify( v ) !== JSON.stringify( per[ i - 1 ] ) ) ) );
}

// The row's own settings, read from the draft: its gap is one word space at the host heading's font size at each device's read
// width (the space the draft's line carried between the words and the count; rules.commerceRegion.basketCount.wordSpaceEm is that
// space in em; a device whose size is the one it inherits is not written again), and its items sit where the draft's count sits on
// its line (`vertical-align`, the browser's computed value, else the inline style, read at each device and written as align-items).
// They travel as the row's `decided` (R-47-10: a setting that paints a CSS property is never a skeleton attribute), which Fill
// writes. The row has no draft element of its own, so no reader would find them. `unmapped` names the settings that could not be
// read, as the rows Fill lists for the surface (the block has the settings; the draft did not give their values).
export function countRowDecided( { hostEl, chipEl, rule } ) {
	const em = rule?.basketCount?.wordSpaceEm;
	const gap = perDevice( ( width ) => {
		const size = em ? pxOf( hostEl, 'font-size', width ) : null;
		return { value: size ? `${ Math.round( size * em * 100 ) / 100 }px` : null, raw: null };
	} );
	const align = perDevice( ( width ) => {
		const raw = String( readAt( chipEl, 'vertical-align', width ) ?? '' ).trim().toLowerCase();
		return ALIGN_ITEMS[ raw ] ? { value: ALIGN_ITEMS[ raw ], raw: null } : { value: null, raw: raw || null };
	} );
	const missing = {
		gap: ! em ? 'rules.commerceRegion.basketCount.wordSpaceEm is not set, so the word space cannot be measured' : ( gap.unread.length ? `the heading ${ hostEl?.key }'s font size was not read at the ${ widths( gap.unread ) }` : null ),
		'align-items': [
			...( align.unread.length ? [ `the count ${ chipEl?.key }'s vertical-align was not read at the ${ widths( align.unread ) }` ] : [] ),
			...( align.odd.length ? [ `the count ${ chipEl?.key } is ${ align.odd.map( ( o ) => `vertical-align: ${ o.raw } at ${ o.device }` ).join( ' and ' ) }, which no items alignment matches` ] : [] ),
		].join( '; ' ) || null,
	};
	return {
		decided: { ...( Object.keys( gap.value ).length ? { gap: gap.value } : {} ), ...( Object.keys( align.value ).length ? { alignItems: align.value } : {} ) },
		missing: Object.entries( missing ).filter( ( [ , why ] ) => why ).map( ( [ property, why ] ) => ( { property, why } ) ),
	};
}

// The row standing for a node whose element holds a basket count: its own words, then the count (or the count first when the
// draft draws it before the words).
function countRow( n, { hostEl, chipEl, expr, m, rule } ) {
	const words = ws( hostEl.words );
	const text = 'sgs/heading' === n.name ? 'content' : 'text';
	const handover = ( n.handover || [] ).filter( ( h ) => ! String( h.detail || '' ).includes( `{{ ${ expr } }}` ) && ! String( h.detail || '' ).includes( `"${ ws( chipEl.words ) }" as a piece of its own` ) );
	const { handover: _drop, ...rest } = n;
	const own = { ...rest, attributes: { ...n.attributes, [ text ]: words }, ...( handover.length ? { handover } : {} ) };
	const chip = { name: 'sgs/text', attributes: { text: LIVE_COUNT }, draftRef: { tpl: chipEl.key }, draftFingerprint: fingerprintOf( chipEl, m.byKey ), innerBlocks: [] };
	const snippet = String( hostEl.snippet || '' ).replace( /^<[^>]*>/, '' );
	const first = ! ws( snippet.slice( 0, Math.max( 0, snippet.indexOf( '<' ) ) ) );
	const line = countRowDecided( { hostEl, chipEl, rule } );
	const margins = pieceMargins( { hostEl, pieceEls: [ chipEl ], wordsKeepMargin: true } );
	const decided = margins ? { ...line.decided, alignItems: { desktop: 'flex-start' } } : line.decided;
	const missing = margins ? line.missing.filter( ( u ) => 'align-items' !== u.property ) : line.missing;
	margins && ( chip.decided = { margin: margins[ 0 ] } );
	// What the draft's elements did not give is listed by name as an unmapped row, never dropped: the row still has no draft element
	// of its own, so Fill cannot read it (the block has the settings; their values are what the draft did not say).
	const unmapped = missing.map( ( u ) => ( { property: u.property, reason: `the basket count ${ chipEl.key } sits in the line of ${ hostEl.key }'s words (a word space ${ first ? 'after' : 'before' } it): the row's ${ 'gap' === u.property ? 'gap' : 'items alignment' } is not set (${ u.why }); set it to match` } ) );
	return { name: 'sgs/container', attributes: { tagName: 'div', layout: 'flex' }, ...( Object.keys( decided ).length ? { decided } : {} ), ...( unmapped.length ? { unmapped } : {} ), innerBlocks: first ? [ chip, own ] : [ own, chip ] };
}

export function place( ctx, piece ) {
	const tree = ctx.tree || [];
	const facts = ctx.factRecord;
	const component = ctx.rootComponent;
	const rule = ctx.rule || regionRule();
	const m = inventoryModel( ctx.inventory || { elements: [] } );
	const region = ctx.region ?? commerceRegion( { m, commerce: ctx.commerce, rule } )?.key ?? null;
	const leave = ( why ) => ( { tree, notes: [ `${ ctx.key }: piece "${ piece.id }" leaves the tree as it is: ${ why }` ] } );
	if ( ! region || ! m.byKey[ region ] ) {
		return leave( 'no commerce region was found on the inventory' );
	}
	if ( ! facts || ! component ) {
		return leave( 'no fact record was read' );
	}
	const v = templateView( facts, component, rule );
	const regionKey = templateKeyOf( region, component );
	if ( ! v.byKey[ regionKey ] ) {
		return leave( `the fact record holds no element ${ regionKey }` );
	}
	const served = ( key ) => m.byKey[ `Root/${ nOf( key ) }#0` ] || null;
	const opens = ( handler ) => ( ctx.opens ? ctx.opens( handler ) : handlerOpens( { folder: ctx.handoffDir, record: facts, component, handler } ) );
	const final = classifyParts( v, v.children( regionKey ), { m, rule, served, opens, keys: facts.state?.[ component ]?.keys || [] } );
	const unknown = final.filter( ( c ) => ! c.kind );
	if ( unknown.length || ! final.some( ( c ) => 'form' === c.kind || 'order summary' === c.kind ) ) {
		return leave( unknown.length ? `the region ${ region } also lays out ${ unknown.map( ( c ) => `${ c.key } (${ c.why })` ).join( ', ' ) }` : `the region ${ region } lays out no form and no order summary` );
	}
	// The block and the nodes built inside the region.
	const inRegion = ( key ) => {
		const t = key ? v.byKey[ templateKeyOf( key, component ) ] : null;
		return !! t && ( t.key === regionKey || ( t.parentChain || [] ).includes( regionKey ) );
	};
	let block = null;
	const dropped = [];
	// The block the skeleton placed at the region: WooCommerce's Cart or Checkout block (rules.commerceRegion.roles).
	const regionBlock = rule.roles?.[ ctx.commerce?.role ]?.block;
	const prune = ( list ) => ( list || [] ).flatMap( ( n ) => {
		if ( regionBlock === n.name && ! keyOf( n ) && ! block ) {
			const variants = ( n.widthVariants || [] ).filter( ( w ) => ! inRegion( w.key ) );
			const { widthVariants, ...rest } = n;
			block = { ...rest, ...( variants.length ? { widthVariants: variants } : {} ), draftStandsFor: { tpl: region } };
			return [ block ];
		}
		if ( inRegion( keyOf( n ) ) ) {
			dropped.push( `${ n.name } ${ keyOf( n ) }` );
			return [];
		}
		return [ n.innerBlocks?.length ? { ...n, innerBlocks: prune( n.innerBlocks ) } : n ];
	} );
	const counts = basketCounts( v, regionKey, ctx.draftSource ? logicOf( ctx.draftSource ) : null );
	const counted = [];
	// A count the skeleton built as a block of its own beside the words (a painted pill, lib/skeleton-inline-flow.mjs) is that
	// block drawing the live count; its words' block is left as it is.
	const built = new Set();
	const look = ( list ) => ( list || [] ).forEach( ( n ) => {
		built.add( keyOf( n ) );
		look( n.innerBlocks );
	} );
	look( tree );
	const split = ( list ) => ( list || [] ).map( ( n ) => {
		const own = counts.find( ( x ) => keyOf( n ) === `Root/${ nOf( x.chip ) }#0` );
		if ( own && 'sgs/text' === n.name ) {
			counted.push( `${ ctx.key }: ${ keyOf( n ) } counts the region's lines ({{ ${ own.expr } }}): its text is the live basket count` );
			return { ...n, attributes: { ...n.attributes, text: LIVE_COUNT } };
		}
		const c = counts.find( ( x ) => keyOf( n ) === `Root/${ nOf( x.host ) }#0` );
		const hostEl = c && m.byKey[ keyOf( n ) ];
		const chipEl = c && m.byKey[ `Root/${ nOf( c.chip ) }#0` ];
		if ( hostEl && chipEl && ! built.has( chipEl.key ) && [ 'sgs/heading', 'sgs/text' ].includes( n.name ) ) {
			counted.push( `${ ctx.key }: ${ chipEl.key } in ${ keyOf( n ) } counts the region's lines ({{ ${ c.expr } }}): built as the live basket count beside the ${ n.name }'s words` );
			return countRow( n, { hostEl, chipEl, expr: c.expr, m, rule } );
		}
		return n.innerBlocks?.length ? { ...n, innerBlocks: split( n.innerBlocks ) } : n;
	} );
	const parentKey = m.byKey[ region ].parentKey;
	let banded = null;
	const band = ( list ) => ( list || [] ).map( ( n ) => {
		if ( parentKey && keyOf( n ) === parentKey ) {
			banded = n;
			const had = ( n.draftBandWrappers || [] ).some( ( f ) => f?.tpl === region );
			return had ? n : { ...n, draftBandWrappers: [ ...( n.draftBandWrappers || [] ), { tpl: region } ] };
		}
		return n.innerBlocks?.length ? { ...n, innerBlocks: band( n.innerBlocks ) } : n;
	} );
	const pruned = band( split( prune( tree ) ) );
	if ( ! block ) {
		return leave( `the tree holds no ${ regionBlock } placed at the region` );
	}
	// The head of the form column the draft keeps as its own: the plain text and headings before anything else, while their
	// words are the draft's own (a live value would be a static imitation once copied).
	const form = final.find( ( c ) => 'form' === c.kind );
	const formEl = form ? ( ( t ) => {
		while ( CONDITIONS.includes( t.tag ) && 1 === v.children( t.key ).length ) {
			t = v.children( t.key )[ 0 ];
		}
		return t;
	} )( v.byKey[ form.key ] ) : null;
	const head = formEl ? headOf( v, formEl ) : [];
	const kept = [];
	for ( const h of head ) {
		if ( ! [ 'text', 'heading' ].includes( h.kind ) || v.liveWords( h.t ) ) {
			break;
		}
		kept.push( h );
	}
	const notes = [];
	const others = otherBranches( v, regionKey );
	others.length && notes.push( `${ ctx.key }: ${ others.map( ( k ) => `Root/${ nOf( k ) }#0` ).join( ', ' ) } ${ 1 === others.length ? 'is' : 'are' } the region's other data branch, which WooCommerce's block draws in its place` );
	const nodes = kept.map( ( h ) => {
		const e = served( h.t.key );
		if ( ! e ) {
			notes.push( `${ ctx.key }: the form column's ${ h.kind } ${ h.t.key } is not shown at rest, so it is not kept` );
			return null;
		}
		const words = ws( e.allText ?? m.words( e ) );
		const base = { draftRef: { tpl: e.key }, draftFingerprint: fingerprintOf( e, m.byKey ) };
		return 'heading' === h.kind ? { name: 'sgs/heading', attributes: { content: words, level: h.t.tag }, ...base } : { name: 'sgs/text', attributes: { text: words }, ...base };
	} ).filter( Boolean );
	const insert = ( list ) => ( list || [] ).flatMap( ( n ) => ( n === block ? [ ...nodes, n ] : [ n.innerBlocks?.length ? { ...n, innerBlocks: insert( n.innerBlocks ) } : n ] ) );
	return {
		tree: nodes.length ? insert( pruned ) : pruned,
		// `run`: the region's element, which the block stands for (its form and order summary are the block's own drawing), whose paint no
		// node reads any more (lib/template-pieces-context.mjs::piecesPaint); the form column's head is read at its own nodes.
		// The region's other data branches (otherBranches: the empty basket) are the block's drawing too.
		placed: [ { id: piece.id, block: regionBlock, at: region, run: [ region, ...others.map( ( k ) => `Root/${ nOf( k ) }#0` ) ] } ],
		notes: [
			...final.map( ( c ) => `${ ctx.key }: ${ c.key } is the ${ c.kind } WooCommerce's block draws (${ c.why })` ),
			...head.filter( ( h ) => ! kept.includes( h ) ).map( ( h ) => `${ ctx.key }: ${ h.t.key } at the head of the form column is ${ 'express payment' === h.kind ? 'an express-payment group, drawn by the block\'s express payment' : 'divider' === h.kind ? 'the divider between express payment and the fields, drawn by the block' : `${ h.kind }, drawn by the block (it follows the column's own head)` }` ),
			...kept.map( ( h ) => `${ ctx.key }: ${ h.t.key } (${ h.kind }) at the head of the form column stays the draft's own block` ),
			...dropped.map( ( d ) => `${ ctx.key }: ${ d } is dropped: an element inside the region the block stands in for` ),
			...counted,
			...( banded ? [ `${ ctx.key }: ${ keyOf( banded ) } reads the region ${ region } as its content band (its width cap and centring)` ] : [] ),
			...notes,
		],
	};
}

// The look of a product type's own form (Spec 48 FR-48-109). The shared product template is read in one view of the draft; another
// view of the same page may draw a product type the buy box hands to WooCommerce (data/type-forms.json). That view's choices, their
// heading and box, and its add button are read at every width, and written as the buy box's Custom CSS on the parts the type prints.
// A view of a handed-over product (the catalogue says which) that no entry reads is listed as unread, never passed over.
// A field the view draws itself keeps the view's look; a field that form prints and the view does not draw takes the look of the
// fields the draft's pages draw, found by the shop look's own field locator (data/part-locators.json, FR-48-87). The view's
// product photo (how it fills its frame and the frame's ground) is written the same way, only where the type's form is on the page.
import fs from 'node:fs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { mediaRule, TIER_RANGES } from './fill-width-gate.mjs';
import { scopedCssPuts } from './scoped-css-puts.mjs';
import { tokenised } from './fill-residual-css.mjs';
import { pageInputs } from './fill-read-cache.mjs';
import { setAttr } from './tree.mjs';
import { findPartsInPage } from './fill-part-look-page.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

export const TYPE_FORMS = JSON.parse( fs.readFileSync( new URL( '../data/type-forms.json', import.meta.url ), 'utf8' ) ).forms;

const WIDTHS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
const TEXT = [ 'font-family', 'font-size', 'font-weight', 'color' ];
const BOX = [ 'background-color', 'border-top-width', 'border-top-style', 'border-top-color', 'border-top-left-radius', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left' ];
const CONTROL = [ ...TEXT, ...BOX, 'min-height', 'box-shadow', 'transform', 'transition' ];
const HEAD = [ ...TEXT, 'letter-spacing', 'text-transform' ];

// The other views of a surface's handoff record: each state reached by a query of its own, one address per state.
export function otherViews( record ) {
	const own = String( record?.route || '' ).replace( /^[^?]*/, '' );
	const queries = ( record?.states || [] ).map( ( s ) => String( s.how_to_reach || '' ).split( '|' )[ 0 ].trim() );
	return [ ...new Set( queries.filter( ( q ) => q.startsWith( '?' ) && q !== own ) ) ];
}

// The views of a surface that show a product the buy box hands to its own WooCommerce form, as the catalogue records it: a
// product with no picker type, or one whose shopper picks the amount paid. A state may list several values ('?id=a | b').
export function handedOverViews( record, catalogue ) {
	const handed = ( p ) => ! [ 'simple', 'variable' ].includes( p.type ) || ( catalogue.gaps || [] ).some( ( g ) => g.draftId === p.draftId && 'open-amount' === g.kind );
	const products = new Map( ( catalogue?.products || [] ).filter( handed ).map( ( p ) => [ String( p.draftId ), p ] ) );
	const own = String( record?.route || '' ).replace( /^[^?]*/, '' );
	const out = new Map();
	for ( const state of record?.states || [] ) {
		const [ first, ...rest ] = String( state.how_to_reach || '' ).split( '|' ).map( ( q ) => q.trim() );
		const key = first.match( /^\?([^=&]+)=/ )?.[ 1 ];
		if ( ! key ) {
			continue;
		}
		for ( const query of [ first, ...rest.map( ( r ) => ( r.startsWith( '?' ) ? r : `?${ key }=${ r }` ) ) ] ) {
			const product = [ ...new URLSearchParams( query ).values() ].map( ( v ) => products.get( v ) ).find( Boolean );
			product && query !== own && out.set( query, product );
		}
	}
	return [ ...out ].map( ( [ query, product ] ) => ( { query, product } ) );
}

// The unread rows for the handed-over views whose form no entry read: one per view, on the surface's buy box.
export function unreadTypeViews( { nodes, flat, refOf, record, catalogue, read } ) {
	const seen = new Set( read.flatMap( ( r ) => [ r.query, ...( r.also || [] ) ] ) );
	const unread = handedOverViews( record, catalogue ).filter( ( v ) => ! seen.has( v.query ) );
	return nodes.filter( ( r ) => 'sgs/buybox' === r.name ).flatMap( ( rec ) => unread.map( ( { query, product } ) => ( {
		node: refOf( flat[ rec.index ] ), block: rec.name, kind: 'type form', slot: query, settings: [ 'sgsCustomCss' ],
		reason: `the draft view ${ query } shows "${ product.name }", which the buy box hands to its own WooCommerce form, and no entry in data/type-forms.json read that form, so its look is not written`,
	} ) ) );
}

// In the draft page: the set of choices whose words all match, with its heading, box and add button. Null when the view draws none.
export function readChoices( [ choiceWords, submitWords, props ] ) {
	const choice = new RegExp( choiceWords, 'u' );
	const submit = new RegExp( submitWords, 'i' );
	const shown = ( e ) => e.getBoundingClientRect().width > 0 && 'hidden' !== getComputedStyle( e ).visibility;
	const buttons = [ ...document.querySelectorAll( 'button' ) ].filter( shown );
	// A choice is any control: a button, a label or link, an element given a control's role, or one that takes the pointer.
	const takes = ( e ) => e.matches( 'button,label,a,[role="button"],[role="radio"],[role="option"]' ) || ( 'pointer' === getComputedStyle( e ).cursor && 'pointer' !== getComputedStyle( e.parentElement ).cursor );
	const named = [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => choice.test( e.textContent.trim() ) && shown( e ) && takes( e ) );
	const sets = new Map();
	for ( const b of named.filter( ( e ) => ! named.some( ( o ) => o !== e && o.contains( e ) ) ) ) {
		// A choice alone in a wrapper of its own (with its radio, or not) is grouped by the wrapper's parent.
		let cell = b;
		while ( cell.parentElement && [ ...cell.parentElement.children ].every( ( c ) => c === cell || c.matches( 'input' ) ) ) {
			cell = cell.parentElement;
		}
		sets.set( cell.parentElement, [ ...( sets.get( cell.parentElement ) || [] ), b ] );
	}
	const found = [ ...sets ].find( ( [ , list ] ) => list.length > 1 );
	if ( ! found ) {
		return null;
	}
	const [ group, list ] = found;
	const painted = ( e ) => ! /^(transparent|rgba\(.*, 0\))$/.test( getComputedStyle( e ).backgroundColor ) || parseFloat( getComputedStyle( e ).borderTopWidth ) > 0;
	const read = ( e, names ) => Object.fromEntries( names.map( ( p ) => [ p, getComputedStyle( e ).getPropertyValue( p ) ] ) );
	const control = ( e ) => {
		const style = read( e, props.control );
		if ( ! parseFloat( style[ 'min-height' ] ) ) {
			style[ 'min-height' ] = `${ Math.round( e.getBoundingClientRect().height ) }px`;
		}
		return style;
	};
	// The chosen one is the choice painted unlike the rest.
	const paint = ( e ) => [ 'background-color', 'box-shadow', 'border-top-color', 'color', 'transform' ].map( ( p ) => getComputedStyle( e ).getPropertyValue( p ) ).join( '|' );
	const odd = list.filter( ( e ) => 1 === list.filter( ( o ) => paint( o ) === paint( e ) ).length );
	const chosen = 1 === odd.length || ( 2 === odd.length && 2 === list.length ) ? odd[ 0 ] : null;
	const rest = list.find( ( e ) => e !== chosen );
	rest.setAttribute( 'data-sgs-type-form', 'choice' );
	// The add button: in the nearest box round the choices that draws one after them, the submit control, else the one whose
	// words say so, else the tallest painted one. A toggle and an icon button are neither.
	const later = buttons.filter( ( b ) => ! group.contains( b ) && group.compareDocumentPosition( b ) & Node.DOCUMENT_POSITION_FOLLOWING && ! b.matches( '[aria-pressed],[aria-expanded]' ) && b.textContent.trim().length > 1 );
	let add = null;
	for ( let e = group.parentElement; e && ! add; e = e.parentElement ) {
		const near = later.filter( ( b ) => e.contains( b ) );
		add = near.find( ( b ) => 'submit' === b.getAttribute( 'type' ) ) || near.find( ( b ) => submit.test( b.textContent.trim() ) ) || near.filter( painted ).sort( ( a, b ) => b.getBoundingClientRect().height - a.getBoundingClientRect().height )[ 0 ] || null;
	}
	add?.setAttribute( 'data-sgs-type-form', 'submit' );
	// The box round the choices: the nearest ancestor that paints a fill or an edge and holds no other control.
	let box = null;
	for ( let e = group.parentElement, up = 0; e && up < 2 && ! box; e = e.parentElement, up++ ) {
		const s = getComputedStyle( e );
		const paints = ! /^(transparent|rgba\(.*, 0\))$/.test( s.backgroundColor ) || parseFloat( s.borderTopWidth ) > 0;
		box = paints && [ ...e.querySelectorAll( 'button,input,select,textarea,a[href]' ) ].every( ( c ) => list.includes( c ) || c.matches( 'input[type="radio"],input[type="checkbox"]' ) ) ? e : null;
	}
	const head = [ group.previousElementSibling, group.parentElement === box ? null : group.parentElement.previousElementSibling ].find( ( e ) => e && shown( e ) && ! e.querySelector( 'button,input' ) && e.textContent.trim().length <= 60 ) || null;
	const rects = list.map( ( e ) => e.getBoundingClientRect() );
	const g = getComputedStyle( group );
	// The product's photo: the largest shown picture that is no link and no page chrome and does not hold the choices. A
	// background picture drawn at a share of a square frame reads as the whole picture with the rest of the frame as padding.
	const area = ( e ) => e.getBoundingClientRect().width * e.getBoundingClientRect().height;
	const picture = [ ...document.querySelectorAll( '*' ) ]
		.filter( ( e ) => ( 'IMG' === e.tagName || /url\(/.test( getComputedStyle( e ).backgroundImage ) ) && shown( e ) && ! e.contains( group ) && ! e.closest( 'a,button,header,nav,footer' ) )
		.filter( ( e ) => e.getBoundingClientRect().width >= 200 && e.getBoundingClientRect().height >= 200 )
		.sort( ( a, b ) => area( b ) - area( a ) )[ 0 ] || null;
	let photo = null;
	if ( picture ) {
		const s = getComputedStyle( picture );
		const size = s.backgroundSize.split( ' ' )[ 0 ];
		const share = size.endsWith( '%' ) ? parseFloat( size ) : null;
		const background = { fit: 'contain' === size || ( null !== share && share < 100 ) ? 'contain' : 'cover', pad: null !== share && share < 100 ? `${ ( 100 - share ) / 2 }%` : '0px' };
		const frame = [ picture, picture.parentElement ].find( ( e ) => ! /^(transparent|rgba\(.*, 0\))$/.test( getComputedStyle( e ).backgroundColor ) );
		photo = { ...( 'IMG' === picture.tagName ? { fit: s.objectFit, pad: s.padding } : background ), ground: frame ? getComputedStyle( frame ).backgroundColor : null };
		// Room the picture's own column keeps under it, where that column stands above the choices and holds nothing further
		// down: an empty thumbnail row, its gap, the column's padding. A box that only wraps the picture counts as the picture.
		let column = picture;
		while ( column.parentElement && ! column.parentElement.contains( group ) ) {
			column = column.parentElement;
		}
		let box = picture;
		while ( box !== column && box.parentElement !== column && 1 === [ ...box.parentElement.children ].filter( shown ).length ) {
			box = box.parentElement;
		}
		const holds = ( e ) => e.textContent.trim() || [ e, ...e.querySelectorAll( '*' ) ].some( ( x ) => x.matches( 'img,svg,video,iframe,input,button' ) || /url\(/.test( getComputedStyle( x ).backgroundImage ) );
		let bare = true;
		for ( let at = box; at !== column; at = at.parentElement ) {
			for ( let next = at.nextElementSibling; next; next = next.nextElementSibling ) {
				bare = bare && ! ( shown( next ) && holds( next ) );
			}
		}
		const below = Math.round( column.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom );
		if ( bare && below > 0 && column.getBoundingClientRect().bottom <= group.getBoundingClientRect().top ) {
			photo.below = below;
		}
	}
	// The fields the view draws itself: those in the box that holds its choices and its add button.
	let own = null;
	if ( props.fields ) {
		let region = group.parentElement;
		while ( region.parentElement && add && ! region.contains( add ) ) {
			region = region.parentElement;
		}
		const found = ( e ) => {
			const r = e.getBoundingClientRect();
			return { box: { x: r.x, y: r.y, w: r.width, h: r.height }, styles: read( e, props.fields ) };
		};
		const fields = [ ...region.querySelectorAll( 'input,textarea' ) ].filter( ( e ) => shown( e ) && ( 'TEXTAREA' === e.tagName || [ 'text', 'email', 'tel', 'number' ].includes( e.type ) ) );
		fields.find( ( e ) => 'INPUT' === e.tagName )?.setAttribute( 'data-sgs-type-form', 'field' );
		own = {
			input: fields.filter( ( e ) => 'INPUT' === e.tagName ).map( found ),
			textarea: fields.filter( ( e ) => 'TEXTAREA' === e.tagName ).map( found ),
			label: fields.map( ( e ) => e.labels?.[ 0 ] ).filter( ( l ) => l && shown( l ) ).map( found ),
		};
	}
	return {
		columns: rects.filter( ( r ) => Math.abs( r.top - rects[ 0 ].top ) < 8 ).length,
		equal: Math.max( ...rects.map( ( r ) => r.width ) ) - Math.min( ...rects.map( ( r ) => r.width ) ) < 2,
		rowGap: parseFloat( g.rowGap ) || 0,
		columnGap: parseFloat( g.columnGap ) || 0,
		box: box ? read( box, props.box ) : null,
		head: head ? { style: read( head, props.head ), below: Math.round( group.getBoundingClientRect().top - head.getBoundingClientRect().bottom ) } : null,
		rest: control( rest ),
		chosen: chosen ? control( chosen ) : null,
		tick: !! chosen && ! [ 'none', 'normal' ].includes( getComputedStyle( chosen, '::after' ).content ),
		submit: add ? control( add ) : null,
		photo,
		own,
	};
}

const changed = ( from, to ) => Object.fromEntries( Object.entries( to || {} ).filter( ( [ p, v ] ) => from?.[ p ] !== v ) );

// What hovering changes on a marked control.
async function hovered( page, mark ) {
	const target = page.locator( `[data-sgs-type-form="${ mark }"]` );
	if ( ! await target.count() ) {
		return {};
	}
	const read = () => target.evaluate( ( e, names ) => Object.fromEntries( names.map( ( p ) => [ p, getComputedStyle( e ).getPropertyValue( p ) ] ) ), CONTROL.filter( ( p ) => 'min-height' !== p ) );
	await page.mouse.move( 0, 0 );
	await settleAnimations( page, { floor: 200, cap: 2000 } );
	const before = await read();
	await target.hover();
	await settleAnimations( page, { floor: 400, cap: 3000 } );
	const after = await read();
	await page.mouse.move( 0, 0 );
	return changed( before, after );
}

// One view of the draft read for one type's form at every width: { desktop, tablet, mobile, hover } or null.
export async function readTypeView( page, form ) {
	const out = {};
	const props = { control: CONTROL, box: BOX, head: HEAD, fields: FIELD_READ };
	for ( const [ tier, width ] of WIDTHS ) {
		await page.setViewportSize( { width, height: 900 } );
		await settleAnimations( page, { floor: 300, cap: 3000 } );
		out[ tier ] = await page.evaluate( readChoices, [ form.choiceWords, form.submitWords, props ] );
		if ( ! out[ tier ] ) {
			return null;
		}
		out[ tier ].own = fieldsRead( out[ tier ].own );
		if ( 'desktop' === tier ) {
			out.hover = { choice: await hovered( page, 'choice' ), submit: await hovered( page, 'submit' ) };
			if ( out.desktop.own.input.length ) {
				out.states = await fieldStates( page );
			}
		}
	}
	return out;
}

const FIELD_PROPS = { input: [ ...TEXT, ...BOX, 'min-height' ], textarea: [ ...TEXT, ...BOX ], label: TEXT };
const FIELD_READ = [ ...new Set( [ ...Object.values( FIELD_PROPS ).flat(), 'row-gap', 'margin-top' ] ) ];
const FIELD_STATE_PROPS = [ 'background-color', 'color', 'border-top-color', 'border-top-width', 'box-shadow' ];

// The shop look's locator for a text field, less the search box (its own control), with the long text box and each field's label.
function fieldSpec() {
	const locators = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
	const { match } = locators.groups.wc.anchors.fields;
	const input = { from: 'page', match: { tag: match.tag, inputType: match.inputType.filter( ( t ) => 'search' !== t ), control: true } };
	const textarea = { from: 'page', match: { tag: [ 'textarea' ] } };
	return {
		anchors: { input, textarea },
		parts: {
			input: { from: 'input', self: true, match: {} },
			textarea: { from: 'textarea', self: true, match: {} },
			label: { from: 'input', self: true, match: {}, rel: 'label' },
			textareaLabel: { from: 'textarea', self: true, match: {}, rel: 'label' },
		},
	};
}

// What a state changes on the page's first drawn field: hovering it, or putting the cursor in it (the focus ring is the theme's).
async function fieldStates( page ) {
	const marked = await page.evaluate( () => {
		// A field already marked (the view's own) is the one to try.
		const field = document.querySelector( '[data-sgs-type-form="field"]' ) || [ ...document.querySelectorAll( 'input:not([type]), input[type="text"], input[type="email"], input[type="tel"]' ) ].find( ( e ) => e.getBoundingClientRect().width > 0 && 'hidden' !== getComputedStyle( e ).visibility );
		field?.setAttribute( 'data-sgs-type-form', 'field' );
		return !! field;
	} );
	if ( ! marked ) {
		return {};
	}
	const target = page.locator( '[data-sgs-type-form="field"]' );
	const read = () => target.evaluate( ( e, names ) => Object.fromEntries( names.map( ( p ) => [ p, getComputedStyle( e ).getPropertyValue( p ) ] ) ), FIELD_STATE_PROPS );
	const settle = () => settleAnimations( page, { floor: 300, cap: 2000 } );
	await page.mouse.move( 0, 0 );
	await settle();
	const before = await read();
	await target.hover();
	await settle();
	const hover = changed( before, await read() );
	await page.mouse.move( 0, 0 );
	await target.focus();
	await settle();
	return { hover, focus: changed( before, await read() ) };
}

// The room a page leaves between a label and its box, and between one field and the next below it, from the found boxes. A
// label that wraps its box spaces the two by its own row gap; a field further off than a box's height belongs to another group.
function fieldSpacing( found ) {
	const labels = [ ...( found.label || [] ), ...( found.textareaLabel || [] ) ];
	const across = ( a, b ) => a.x < b.x + b.w && b.x < a.x + a.w;
	const px = ( v ) => parseFloat( v ) || 0;
	const gap = [];
	const fields = [ ...( found.input || [] ), ...( found.textarea || [] ) ].map( ( control ) => {
		const c = control.box;
		const wraps = labels.find( ( l ) => across( l.box, c ) && l.box.y <= c.y + PX_TOL && l.box.y + l.box.h >= c.y + c.h - PX_TOL );
		const above = wraps || labels.filter( ( l ) => across( l.box, c ) && l.box.y + l.box.h <= c.y + PX_TOL && c.y - ( l.box.y + l.box.h ) < c.h ).sort( ( a, b ) => b.box.y - a.box.y )[ 0 ];
		above && gap.push( Math.round( wraps ? px( wraps.styles[ 'row-gap' ] ) + px( control.styles[ 'margin-top' ] ) : c.y - above.box.y - above.box.h ) );
		return { x: c.x, w: c.w, h: c.h, top: above ? above.box.y : c.y, bottom: wraps ? wraps.box.y + wraps.box.h : c.y + c.h };
	} );
	const space = fields.flatMap( ( a ) => {
		const next = fields.filter( ( b ) => across( a, b ) && b.top >= a.bottom - PX_TOL ).sort( ( m, n ) => m.top - n.top )[ 0 ];
		return next && next.top - a.bottom < a.h ? [ Math.round( next.top - a.bottom ) ] : [];
	} );
	return { gap, space };
}

// The found fields as their looks by kind, with the room between them.
const fieldsRead = ( found ) => ( {
	...Object.fromEntries( Object.entries( FIELD_PROPS ).map( ( [ kind, names ] ) => [ kind, ( found[ kind ] || [] ).map( ( el ) => Object.fromEntries( names.map( ( p ) => [ p, 'min-height' === p ? `${ Math.round( el.box.h ) }px` : el.styles[ p ] ] ) ) ) ] ) ),
	...fieldSpacing( found ),
} );

// One page of the draft: the style of every field it draws, and each field's label, at every width.
export async function readDraftFields( page ) {
	const out = {};
	const spec = fieldSpec();
	for ( const [ tier, width ] of WIDTHS ) {
		await page.setViewportSize( { width, height: 900 } );
		await settleAnimations( page, { floor: 300, cap: 3000 } );
		const found = await page.evaluate( findPartsInPage, { spec, names: Object.keys( spec.parts ), props: FIELD_READ, pages: {}, pxTol: PX_TOL } );
		out[ tier ] = fieldsRead( found );
		if ( 'desktop' === tier ) {
			out.states = await fieldStates( page );
		}
	}
	return out;
}

// The value most entries hold; the first seen where two tie.
function commonest( values, weight = () => 0 ) {
	const tally = new Map();
	values.forEach( ( v ) => {
		const key = JSON.stringify( v.value );
		const t = tally.get( key ) || { value: v.value, pages: 0, fields: 0 };
		tally.set( key, { ...t, pages: t.pages + 1, fields: t.fields + weight( v ) } );
	} );
	return [ ...tally.values() ].sort( ( a, b ) => b.pages - a.pages || b.fields - a.fields )[ 0 ]?.value;
}

// The field looks of some pages' reads. Each page has one vote per property (its own commonest value), so a long form does not
// outweigh the site's other forms. A kind no page draws is left out.
function fieldLooks( pages ) {
	const out = {};
	for ( const [ tier ] of WIDTHS ) {
		out[ tier ] = {};
		for ( const [ kind, names ] of Object.entries( FIELD_PROPS ) ) {
			const lists = pages.map( ( p ) => p[ tier ][ kind ] ).filter( ( l ) => l.length );
			if ( lists.length ) {
				out[ tier ][ kind ] = Object.fromEntries( names.map( ( p ) => [ p, commonest( lists.map( ( l ) => ( { value: commonest( l.map( ( s ) => ( { value: s[ p ] } ) ) ), count: l.length } ) ), ( v ) => v.count ) ] ) );
			}
		}
		for ( const name of [ 'gap', 'space' ] ) {
			const lists = pages.map( ( p ) => p[ tier ][ name ] || [] ).filter( ( l ) => l.length );
			if ( lists.length ) {
				out[ tier ][ name ] = commonest( lists.map( ( l ) => ( { value: commonest( l.map( ( value ) => ( { value } ) ) ), count: l.length } ) ), ( v ) => v.count );
			}
		}
	}
	const stated = pages.filter( ( p ) => p.desktop.input?.length );
	out.states = Object.fromEntries( [ 'hover', 'focus' ].map( ( k ) => [ k, commonest( stated.map( ( p ) => ( { value: p.states?.[ k ] || {} } ) ) ) || {} ] ) );
	return out;
}

// The draft's drawn field look from its pages' reads; a long text box takes the text box's where none is drawn. Null when no
// page draws a field.
export function drawnFields( pages ) {
	const out = fieldLooks( pages );
	if ( ! out.desktop.input ) {
		return null;
	}
	for ( const [ tier ] of WIDTHS ) {
		const { 'min-height': _, ...box } = out[ tier ].input || {};
		out[ tier ].textarea ??= box;
	}
	return out;
}

// The field look a type's form takes: what its view draws itself, else the look of the draft's pages. Null when neither draws one.
export function viewFields( views, site ) {
	if ( ! WIDTHS.some( ( [ tier ] ) => views[ tier ].own?.input.length || views[ tier ].own?.textarea.length ) ) {
		return site || null;
	}
	const none = { input: [], textarea: [], label: [], gap: [], space: [] };
	const own = fieldLooks( [ { ...Object.fromEntries( WIDTHS.map( ( [ tier ] ) => [ tier, views[ tier ].own || none ] ) ), states: views.states } ] );
	const out = Object.fromEntries( WIDTHS.map( ( [ tier ] ) => [ tier, { ...site?.[ tier ], ...own[ tier ] } ] ) );
	out.states = views.desktop.own?.input.length ? own.states : site?.states;
	return out;
}

// The draft's own pages, as its handoff records route them.
export const draftPages = ( records ) => [ ...new Set( ( records || [] ).filter( ( r ) => 'page' === r.kind && /^[\x20-\x7e]+$/.test( r.route || '' ) ).map( ( r ) => r.route ) ) ];

// The declarations a read style writes: the box sides folded, the palette and font tokens named.
function declarations( style, snapshot ) {
	const out = {};
	const s = { ...style };
	if ( 'padding-top' in s ) {
		s.padding = [ 'padding-top', 'padding-right', 'padding-bottom', 'padding-left' ].map( ( p ) => s[ p ] ).join( ' ' );
	}
	for ( const [ p, v ] of Object.entries( s ) ) {
		if ( /^padding-/.test( p ) || v === undefined || '' === v ) {
			continue;
		}
		const prop = p.replace( 'border-top-left-radius', 'border-radius' ).replace( 'border-top-', 'border-' );
		out[ prop ] = tokenised( prop, v, snapshot ).value;
	}
	return out;
}

const rule = ( selector, decls ) => Object.keys( decls ).length ? `${ selector } { ${ Object.entries( decls ).map( ( [ p, v ] ) => `${ p }: ${ v };` ).join( ' ' ) } }` : '';
const under = ( selector ) => `& ${ selector }`;

// The buy box's photo frame and its picture (blocks/buybox/render.php).
const PHOTO_FRAME = '.product-card__media';
const PHOTO = '.sgs-buybox__main-photo';
// The buy box's picture column when its product has one picture: the thumbnail row is printed hidden (gallery-col.php).
const LONE_PHOTO_COLUMN = '.sgs-buybox__gallery-col:has(> .product-card__thumbs[hidden])';
// Whether a view draws its photo other than cut to fill its frame.
const framed = ( photo ) => !! photo && ( 'cover' !== photo.fit || parseFloat( photo.pad ) > 0 );

// One width's rules as selector -> declarations.
function rulesAt( form, view, snapshot, fields = {}, frame = false, composed = false ) {
	const { transition, ...rest } = declarations( view.rest, snapshot );
	const group = { display: 'grid', 'grid-template-columns': view.equal ? `repeat(${ view.columns }, minmax(0, 1fr))` : 'none', gap: `${ view.rowGap }px ${ view.columnGap }px`, margin: '0', 'min-width': '0', ...( view.box ? declarations( view.box, snapshot ) : {} ) };
	const out = {
		[ under( form.group ) ]: group,
		[ under( form.cell ) ]: { display: 'grid' },
		[ under( form.choice ) ]: { width: '100%', 'box-sizing': 'border-box', 'justify-content': 'center', ...rest },
		[ form.spanning.map( under ).join( ', ' ) ]: { 'grid-column': '1 / -1' },
	};
	if ( view.head ) {
		out[ under( form.head ) ] = { float: 'left', width: '100%', 'grid-column': '1 / -1', padding: '0', margin: `0 0 ${ Math.max( 0, view.head.below - view.rowGap ) }px`, ...declarations( view.head.style, snapshot ) };
	}
	if ( view.chosen ) {
		out[ under( form.chosen ) ] = changed( rest, declarations( changed( view.rest, view.chosen ), snapshot ) );
		if ( ! view.tick ) {
			out[ `${ under( form.chosen ) }::after` ] = { content: 'none' };
		}
	}
	if ( view.submit ) {
		const { transition: _, ...submit } = declarations( view.submit, snapshot );
		out[ under( form.submit ) ] = { width: '100%', 'box-sizing': 'border-box', ...submit };
	}
	// The photo's rules are held to a page that prints this type's form, so no other product's photo changes.
	const onType = ( selector ) => `&:has(${ form.form }) ${ selector }`;
	if ( view.photo && frame ) {
		out[ onType( PHOTO ) ] = { 'box-sizing': 'border-box', 'object-fit': view.photo.fit, ...( composed ? {} : { padding: view.photo.pad } ) };
	}
	if ( view.photo?.ground ) {
		out[ onType( PHOTO_FRAME ) ] = declarations( { 'background-color': view.photo.ground }, snapshot );
	}
	// The block drops the thumbnail row's room with the row, so the column keeps the room the draft leaves under one picture.
	if ( view.photo?.below ) {
		out[ onType( LONE_PHOTO_COLUMN ) ] = { 'margin-bottom': `${ view.photo.below }px` };
	}
	const { gap, space, ...looks } = fields;
	for ( const [ kind, style ] of Object.entries( looks ) ) {
		form[ kind ] && ( out[ under( form[ kind ] ) ] = declarations( style, snapshot ) );
	}
	const also = ( selector, style ) => selector && ( out[ under( selector ) ] = { ...out[ under( selector ) ], ...style } );
	// The drawn gap is the only room between a label and its box, so the label's own margin goes.
	if ( undefined !== gap ) {
		also( form.field, { 'row-gap': `${ gap }px` } );
		also( form.label, { 'margin-bottom': '0px' } );
	}
	undefined !== space && also( form.form, { 'row-gap': `${ space }px` } );
	return out;
}

// The Custom CSS of a read view: the desktop rules, what tablet and mobile change, the hover looks and the transitions.
// `composed`: the view's product has a picture file that already holds the room around the picture, so no padding is written.
export function typeFormCss( form, views, snapshot = null, site = null, composed = false ) {
	const fields = viewFields( views, site );
	const frame = WIDTHS.some( ( [ tier ] ) => framed( views[ tier ].photo ) );
	const base = rulesAt( form, views.desktop, snapshot, fields?.desktop, frame, composed );
	const css = Object.entries( base ).map( ( [ sel, d ] ) => rule( sel, d ) );
	for ( const tier of [ 'tablet', 'mobile' ] ) {
		const body = Object.entries( rulesAt( form, views[ tier ], snapshot, fields?.[ tier ], frame, composed ) )
			.map( ( [ sel, d ] ) => rule( sel, changed( base[ sel ], d ) ) ).filter( Boolean ).join( ' ' );
		body && css.push( mediaRule( TIER_RANGES[ tier ], body ) );
	}
	for ( const [ state, pseudo ] of [ [ 'hover', ':hover' ], [ 'focus', ':focus-visible' ] ] ) {
		const look = declarations( fields?.states?.[ state ] || {}, snapshot );
		css.push( rule( [ form.input, form.textarea ].filter( Boolean ).map( ( sel ) => under( `${ sel }${ pseudo }` ) ).join( ', ' ), look ) );
	}
	const moves = [];
	for ( const [ kind, sel, restStyle ] of [ [ 'choice', form.hover, views.desktop.rest ], [ 'submit', `${ form.submit }:hover`, views.desktop.submit ] ] ) {
		if ( ! restStyle ) {
			continue;
		}
		css.push( rule( under( sel ), declarations( views.hover?.[ kind ] || {}, snapshot ) ) );
		const speed = restStyle.transition;
		speed && ! /^(all )?0s|^none/.test( speed ) && moves.push( rule( under( 'choice' === kind ? form.choice : form.submit ), { transition: speed } ) );
	}
	moves.length && css.push( `@media (prefers-reduced-motion: no-preference) { ${ moves.join( ' ' ) } }` );
	return css.filter( Boolean ).join( ' ' );
}

// Each page's fields, a few pages at a time, in the order the addresses were given.
async function readPages( urls, read, opener, atOnce = 4 ) {
	const out = [];
	for ( let from = 0; from < urls.length; from += atOnce ) {
		out.push( ...await Promise.all( urls.slice( from, from + atOnce ).map( ( url ) => opener( { ...read, url }, readDraftFields ) ) ) );
	}
	return out;
}

// The type forms the draft draws in other views of this surface: [ { form, query, views, fields, composed?, also? } ]. Read only where the surface
// holds a buy box, which prints the type's own form. `records` are the draft's handoff records, whose pages give the field look.
export async function discoverTypeForms( { nodes, record, records = [], catalogue = null, read, opener = null, cache = null, log = () => {}, withPage = null } ) {
	const out = [];
	if ( opener || ! read?.url || ! nodes.some( ( r ) => 'sgs/buybox' === r.name ) ) {
		return out;
	}
	const withDraftPage = withPage || ( await import( './fill-read.mjs' ) ).withDraftPage;
	const handed = new Map( handedOverViews( record, catalogue ).map( ( v ) => [ v.query, v.product ] ) );
	for ( const query of new Set( [ ...otherViews( record ), ...handed.keys() ] ) ) {
		const url = new URL( query, read.url ).href;
		// A handed-over view is tried against every entry, so a second view of a type already found counts as read.
		for ( const form of TYPE_FORMS.filter( ( f ) => handed.has( query ) || ! out.some( ( o ) => o.form === f ) ) ) {
			const readIt = () => withDraftPage( { ...read, url }, ( page ) => readTypeView( page, form ) );
			const views = cache ? await cache.run( 'type form view', { inputs: { ...pageInputs( { ...read, url } ), form, read: 3 }, read: readIt } ) : await readIt();
			const known = out.find( ( o ) => o.form === form );
			if ( views && known ) {
				( known.also ||= [] ).push( query );
			} else if ( views ) {
				out.push( { form, query, views, ...( handed.get( query )?.picture?.share ? { composed: true } : {} ) } );
				log( `type form: the ${ form.type }'s own form read in the draft view ${ query }` );
			}
		}
	}
	if ( ! out.some( ( o ) => o.form.input ) ) {
		return out;
	}
	const routes = draftPages( records );
	const readIt = () => readPages( routes.map( ( route ) => new URL( route, read.url ).href ), read, withDraftPage );
	const pages = cache ? await cache.run( 'type form fields', { inputs: { ...pageInputs( read ), routes, read: 1 }, read: readIt } ) : await readIt();
	const fields = drawnFields( pages );
	log( fields ? `type form: the draft's field look read from ${ pages.filter( ( p ) => p.desktop.input.length ).length } of its pages` : 'type form: no page of the draft draws a form field' );
	return out.map( ( o ) => ( { ...o, fields } ) );
}

// The writes on the surface's buy box, which wraps the type's form: { writes, notes }.
export function typeFormWrites( { read, nodes, flat, refOf, snapshot = null } ) {
	const writes = [];
	const notes = [];
	for ( const rec of nodes.filter( ( r ) => 'sgs/buybox' === r.name ) ) {
		const node = flat[ rec.index ];
		for ( const { form, query, views, fields, composed } of read ) {
			const css = typeFormCss( form, views, snapshot, fields, composed );
			const label = `The ${ form.type }'s own form, as the draft's view ${ query } draws it`;
			for ( const { attr, value } of css ? scopedCssPuts( node, { css, index: rec.index, why: 'type form', label } ) : [] ) {
				const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
				writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: '(content)', attr, before, after, widths: [], how: 'content' } );
			}
			css && notes.push( `${ refOf( node ) } ${ rec.name }: ${ label }` );
			form.input && null === fields && null === viewFields( views, fields ) && notes.push( `${ refOf( node ) } ${ rec.name }: the draft draws no form field, so the form's fields keep the theme's look` );
		}
	}
	return { writes, notes };
}

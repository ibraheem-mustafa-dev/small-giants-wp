// Writes the recognised script-driven effects of one skeleton node (Spec 48 FR-48-77; lib/motion-behaviours.mjs
// recognises them, lib/fill-motion.mjs::motionWrites calls this per target). An effect becomes a layer of the panel's
// list through the one effect writer (lib/motion-effects.mjs::writeEffect, reached by `finish`), a tilt becomes the
// hover state's follow-pointer values, a nav label magnet becomes the nav block's item magnet settings when the block
// declares them (a framework DB query), and a control (the marquee's hover rate) is applied to the layer its record
// controls once every node has been written.
import fs from 'fs';
import path from 'path';
import { openDb } from './db.mjs';
import { setAttr } from './tree.mjs';
import { hoverStateValues } from './motion-db.mjs';
import { recogniseBehaviour, hostsFromTemplate } from './motion-behaviours.mjs';
import { templateOf } from './motion-behaviour-settings.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { timeToMs } from './resolve.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

export const COVERAGE_WRITES = [
	'css-function:circle',
	'css-function:skewx',
	'construct:data-hook',
	'construct:handler',
	'construct:observer',
	'construct:timer',
	'html-attr:global.data',
];

let attrDb = null;

// Whether the framework DB declares the attribute on the block (read-only). `db` is the handle the caller already holds
// (the default opens the framework DB once). A DB that cannot be read declares nothing: the write is refused, never assumed.
export function declaredAttr( block, attr, db = null ) {
	try {
		const handle = db || ( attrDb ||= openDb() );
		return !! handle.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );
	} catch {
		return false;
	}
}

// The attribute check of a framework DB handle, the shape `hasAttr( block, attr )` the writers take.
export const hasAttrOf = ( db ) => ( block, attr ) => declaredAttr( block, attr, db );

// The recognised behaviours of the records, keyed for placement: those a record names by template element are found
// through `recordsByElement`; those a script finds by a `[data-*]` hook (no template element of their own) are held
// by the elements that carry the hook. Returns { hosted: [ { r, b } ], hostsOf(key) } where hostsOf gives the hosted
// ones for a template element key.
export function behaviourIndex( { records, template, css, positions } ) {
	const found = ( records || [] ).map( ( r ) => ( { r, b: recogniseBehaviour( r, { css, template, positions, records } ) } ) ).filter( ( x ) => x.b );
	const hosted = found.filter( ( x ) => null === ( x.r.element?.template_tpl_id ?? null ) && x.b.host );
	const hosts = hostsFromTemplate( template, hosted.map( ( x ) => x.b.host ) );
	// A control names the record it controls, not an element: it is applied wherever that record's layer was written.
	const controls = found.filter( ( x ) => 'control' === x.b.kind ).map( ( x ) => ( { r: x.r, b: x.b, where: { node: null, block: '', slot: '' } } ) );
	// A settings behaviour that names the elements it is written on (`placements`: { <template key>: { <block>: [ setting ] } })
	// is written at each, whichever element its record is keyed on: placedFor( key ) gives its items for that element.
	const placedFor = ( key ) => found.filter( ( x ) => 'settings' === x.b.kind && x.b.placements?.[ key ] ).map( ( x ) => ( { r: x.r, b: { ...x.b, blocks: x.b.placements[ key ] } } ) );
	return { found, controls, placedFor, stripKeys: stripKeysOf( found, template ), hostedFor: ( key ) => hosted.filter( ( x ) => hosts.get( x.b.host )?.has( key ) ) };
}

// The template elements that scroll away above a pinned header: when the draft pins one element (a sticky header that
// also shadows on scroll), its earlier siblings that are not pinned themselves scroll off the page while the bar stays,
// as do their descendants. A Set of template keys.
export function stripKeysOf( found, template ) {
	const keys = new Set();
	const elements = template?.elements || {};
	const pinned = ( e ) => /^(?:sticky|fixed)$/.test( String( ( e?.style?.static || [] ).find( ( [ n ] ) => 'position' === n )?.[ 1 ] ?? '' ).trim() );
	for ( const { b } of found.filter( ( x ) => 'settings' === x.b.kind && x.b.sticky ) ) {
		const header = b.sticky.element;
		const strips = Object.entries( elements ).filter( ( [ key, e ] ) => key !== b.sticky.key && e.realParent && e.realParent === header.realParent && e.srcLine < header.srcLine && ! pinned( e ) ).map( ( [ key ] ) => key );
		strips.forEach( ( key ) => keys.add( key ) );
		for ( const [ key, e ] of Object.entries( elements ) ) {
			if ( ( e.parentChain || [] ).some( ( k ) => strips.includes( k ) ) ) {
				keys.add( key );
			}
		}
	}
	return keys;
}

// Every skeleton node inside a node, at any depth.
const descendantsOf = ( nodes, n ) => ( n.children ?? [] ).flatMap( ( i ) => ( nodes[ i ] ? [ nodes[ i ], ...descendantsOf( nodes, nodes[ i ] ) ] : [] ) );

// Writes a node's block settings from its settings behaviours (the behaviours whose block declares each attribute, a
// framework DB query); `colour` values equal to a palette colour are written by their slug. A behaviour no settings of
// this node's block belong to is reported. A setting Fill measured from the draft's render on this node (`measured`: Fill's
// writes, { node, attr }, such as the slider's visible-card count, lib/fill-visible-count.mjs) keeps the measured value and
// is noted; the behaviour's own note (which describes every setting it sets) is then replaced by the list of settings it
// wrote. An element whose block none of the settings belong to (a scroll box round a menu) passes them to the blocks inside it
// that they do belong to (`nodes`: skeletonNodes(); `refOf`: a tree node's ref); a slot of a block passes nothing.
export function applySettings( { items, n, out, where, flat, hasAttr = declaredAttr, palette = null, measured = [], nodes = [], refOf = null } ) {
	const seen = ( out.settingsDone ||= new Set() );
	for ( const { r, b } of items ) {
		if ( seen.has( `${ where.node }|${ r.id }` ) ) {
			continue;
		}
		seen.add( `${ where.node }|${ r.id }` );
		const mine = b.blocks[ n.name ];
		if ( ! mine ) {
			const inside = '' === where.slot && refOf ? descendantsOf( nodes, n ).filter( ( d ) => b.blocks[ d.name ] ) : [];
			if ( inside.length ) {
				inside.forEach( ( d ) => applySettings( { items: [ { r, b } ], n: d, out, where: { node: refOf( flat[ d.index ] ), block: d.name, slot: '' }, flat, hasAttr, palette, measured } ) );
				continue;
			}
			out.unmapped.push( { ...where, property: 'motion', value: r.id, reason: `${ r.id } maps onto settings of ${ Object.keys( b.blocks ).join( ' or ' ) }; this element is ${ n.name }` } );
			continue;
		}
		const missing = mine.filter( ( s ) => ! hasAttr( n.name, s.attr ) );
		if ( missing.length ) {
			out.unmapped.push( { ...where, property: 'motion', value: r.id, reason: `${ n.name } declares no ${ missing.map( ( s ) => s.attr ).join( ', ' ) } setting` } );
			continue;
		}
		const wrote = [];
		for ( const s of mine ) {
			if ( measured.some( ( m ) => m.node === where.node && m.attr === s.attr ) ) {
				out.notes.push( { ...where, text: `${ r.id }: ${ s.attr } keeps the value Fill measured from the draft's render, not the behaviour's ${ JSON.stringify( s.value ) }` } );
				continue;
			}
			const value = s.colour && 'string' === typeof s.value ? ( palette?.get( s.value.toLowerCase() ) ?? s.value ) : s.value;
			const { before, after } = setAttr( flat[ n.index ], { attr: s.attr, value } );
			out.writes.push( { node: where.node, block: n.name, slot: where.slot, prop: `${ r.id } ${ s.attr }`, attr: s.attr, before, after, widths: [], how: 'motion' } );
			wrote.push( s.attr );
		}
		out.notes.push( { ...where, text: wrote.length === mine.length ? `${ r.id }: ${ b.notes.join( '; ' ) } (${ wrote.join( ', ' ) })` : `${ r.id }: written as ${ wrote.join( ', ' ) || 'no setting' }` } );
		if ( b.accepted ) {
			out.notes.push( { ...where, text: `${ r.id }: accepted difference: ${ b.accepted }` } );
		}
	}
}

// The header row that scrolls away above the pinned header bar: `rowHideOnScroll` on a `sgs/site-header-row` whose
// element is one of the strip keys. The row's collapse animates unless `rowAnimate` is off: where the block declares it
// and the draft's row times nothing at rest at every width it renders at and in none of its state looks (stillAtRest), it
// is written off.
export function applyStrip( { n, target, key, idx, out, where, flat, hasAttr = declaredAttr, reads = null } ) {
	if ( 'sgs/site-header-row' !== n.name || ! idx.stripKeys.has( key ) || flat[ n.index ].attributes?.rowHideOnScroll?.desktop || ! hasAttr( n.name, 'rowHideOnScroll' ) ) {
		return;
	}
	const { before, after } = setAttr( flat[ n.index ], { attr: 'rowHideOnScroll', value: { desktop: 'on' } } );
	out.writes.push( { node: where.node, block: n.name, slot: where.slot, prop: 'rowHideOnScroll', attr: 'rowHideOnScroll', before, after, widths: [], how: 'motion' } );
	out.notes.push( { ...where, text: 'the draft pins its header bar and lets this strip scroll away: the row hides on scroll' } );
	const still = stillAtRest( reads, target.id );
	if ( still && hasAttr( n.name, 'rowAnimate' ) ) {
		const w = setAttr( flat[ n.index ], { attr: 'rowAnimate', value: false } );
		out.writes.push( { node: where.node, block: n.name, slot: where.slot, prop: 'rowAnimate', attr: 'rowAnimate', before: w.before, after: w.after, widths: [], how: 'motion' } );
		out.notes.push( { ...where, text: `the draft's row times nothing at rest (transition-duration ${ still.join( ', ' ) } at every width it renders at, and no state look times it), so its collapse jumps: rowAnimate off` } );
	}
}

// The resting transition-duration of a target at each width it renders at (the code's declaration, else the rendered
// value), when every entry of every one is 0 and no state look of the target (reads.states, the hover, focus, toggled
// and logic-state rules) times anything; else null. A width the finder found nothing visible at (`missing`) is one the
// target does not render at; a width with no read, a declared read that failed, a timing that cannot be read, or no
// rendering width at all judges nothing.
export function stillAtRest( reads, id ) {
	const values = [];
	for ( const w of READ_WIDTHS ) {
		const snap = reads?.widths?.[ w ]?.[ id ];
		if ( snap?.missing ) {
			continue;
		}
		const v = reads?.declared?.[ w ]?.[ id ]?.[ 'transition-duration' ] ?? snap?.styles?.[ 'transition-duration' ];
		if ( undefined === v || ( reads?.failures || [] ).some( ( f ) => f.id === id && Number( f.width ) === w ) ) {
			return null;
		}
		values.push( v );
	}
	const zero = ( v ) => String( v ).split( ',' ).every( ( x ) => 0 === timeToMs( x.trim() ) );
	const timed = READ_WIDTHS.some( ( w ) => ( reads?.states?.[ w ]?.looks?.[ id ] || [] ).some( ( l ) => [ l.declared, l.rendered ].some( ( o ) => [ 'transition-duration', 'animation-duration' ].some( ( p ) => undefined !== o?.[ p ] && ! zero( o[ p ] ) ) ) ) );
	return values.length && values.every( zero ) && ! timed ? values : null;
}

const layerCount = ( el, effect, hover ) => ( ( hover ? el?.hover?.effects : el?.effects ) || [] ).filter( ( l ) => l.effect === effect ).length;

// The fields of a layer that differ from another layer's (its id aside), as dotted paths.
function layerDiff( a, b, path = '' ) {
	const keys = new Set( [ ...Object.keys( a || {} ), ...Object.keys( b || {} ) ] );
	const out = [];
	for ( const k of keys ) {
		if ( '' === path && 'id' === k ) {
			continue;
		}
		const [ x, y ] = [ a?.[ k ], b?.[ k ] ];
		if ( x && y && 'object' === typeof x && 'object' === typeof y && ! Array.isArray( x ) ) {
			out.push( ...layerDiff( x, y, `${ path }${ k }.` ) );
		} else if ( JSON.stringify( x ) !== JSON.stringify( y ) ) {
			out.push( `${ path }${ k }` );
		}
	}
	return out;
}

// Puts a finished layer into the document where writeEffect placed it. An element's effect list holds each effect once
// (the motion schema's unique-effect limit), so a layer whose effect the list already holds is not added: the layer
// already there stands, and the return names it with the fields where the second layer differs ({ placed: false,
// layer, differs }); otherwise { placed: true, layer }.
export function place( doc, at, w ) {
	const el = ( doc.elements[ at ] ||= {} );
	const hover = 'hover.effects' === w.list;
	const list = ( hover ? el.hover?.effects : el.effects ) || [];
	const there = list.find( ( l ) => l.effect === w.layer.effect );
	if ( there ) {
		return { placed: false, layer: there, differs: layerDiff( there, w.layer ) };
	}
	if ( hover ) {
		el.hover = { ...( el.hover || {} ), effects: [ ...list, w.layer ] };
	} else {
		el.effects = [ ...list, w.layer ];
	}
	return { placed: true, layer: w.layer };
}

// The row or note for a layer place() did not add: the same values are one layer shared by both records; different
// values are a named row, because the element holds the effect once and the first record's values stand.
export function sharedLayerRow( id, effect, p ) {
	return p.differs.length
		? { kind: 'unmapped', reason: `${ effect } is already on this element (layer ${ p.layer.id }), which holds it once; this record's ${ p.differs.join( ', ' ) } differ and are not written` }
		: { kind: 'note', text: `${ effect } is already on this element with the same values (layer ${ p.layer.id }); this record shares it` };
}

// One node target's behaviours. `items`: [ { r, b } ]; `finish( effect, id )` writes and checks one effect (writeEffect,
// preset, token snapping); `written` maps a record id to where its layer went (a control's target); `controls` collects
// the controls for the second pass; `keys` are the node's template elements, whose own values a behaviour may hold
// (`hostValues`). Pushes to out.writes, out.unmapped, out.notes and out.site.
export function applyBehaviours( { items, n, target, doc, pending, written, controls, out, where, flat, finish, revealImage = () => null, mdb, hasAttr = declaredAttr, keys = [] } ) {
	const note = ( id, text ) => out.notes.push( { ...where, text: `${ id }: ${ text }` } );
	const refuse = ( id, reason ) => out.unmapped.push( { ...where, property: 'motion', value: id, reason } );
	for ( const { r, b } of items ) {
		if ( 'unmapped' === b.kind ) {
			refuse( r.id, b.reason );
		} else if ( 'native' === b.kind || 'covered' === b.kind ) {
			note( r.id, b.reason );
		} else if ( 'site' === b.kind ) {
			out.site.push( { record: r.id, option: b.option, ...b.value } );
			b.notes.forEach( ( t ) => note( r.id, t ) );
		} else if ( 'control' === b.kind || 'settings' === b.kind ) {
			continue; // a control is applied by applyControls once every node is written; settings by applySettings
		} else if ( 'close' === b.kind ) {
			const base = doc.elements[ target ]?.entrance?.base;
			if ( ! base || ! [ 'open', 'state' ].includes( base.trigger ) ) {
				refuse( r.id, 'the exit of an open entrance, but this element has no open entrance to close' );
				continue;
			}
			base.close = Object.fromEntries( Object.entries( { to: b.to, closeDuration: b.duration, closeEasing: b.easing, closeDelay: b.delay } ).filter( ( [ , v ] ) => null !== v && undefined !== v ) );
			pending.push( target );
			note( r.id, `the exit of the open entrance: ${ JSON.stringify( base.close ) }` );
		} else if ( b.alt?.settings.every( ( s ) => hasAttr( n.name, s.attr ) ) ) {
			for ( const s of b.alt.settings ) {
				const { before, after } = setAttr( flat[ n.index ], { attr: s.attr, value: s.value } );
				out.writes.push( { node: where.node, block: n.name, slot: where.slot, prop: `${ r.id } ${ s.attr }`, attr: s.attr, before, after, widths: [], how: 'motion' } );
			}
			note( r.id, `${ b.effects[ 0 ].effect } is the ${ n.name } setting ${ b.alt.settings.map( ( s ) => `${ s.attr } ${ JSON.stringify( s.value ) }` ).join( ', ' ) }` );
		} else {
			// A value the recogniser could not read from the draft (a tilt's largest angle, glare cards that disagree) is a
			// named row; the effect is still written with the values it could read.
			// The reveal's picture (lib/fill-reveal-image.mjs): the attachment the media map holds for what the draft draws in it is the cursor
			// field's Image value; when none can be written the row names why instead of the generic unread reason.
			const picture = ( b.unread || [] ).some( ( u ) => 'image' === u.field ) ? revealImage() : null;
			( b.unread || [] ).filter( ( u ) => ! ( 'image' === u.field && picture ) ).forEach( ( u ) => refuse( r.id, `${ u.field }: ${ u.reason }` ) );
			picture?.reason && refuse( r.id, `image: ${ picture.reason }` );
			const host = keys.map( ( k ) => b.hostValues?.[ k ] ).find( Boolean );
			for ( const e0 of b.effects ) {
				const given = host && 'glare' === e0.effect ? { ...e0, values: { ...e0.values, ...host } } : e0;
				const e = picture?.id && 'cursor-field' === e0.effect ? { ...given, values: { ...given.values, image: picture.id } } : given;
				const id = `${ e.effect }-${ layerCount( doc.elements[ target ], e.effect, 'hover' === e.panel ) + 1 }`;
				const w = finish( e, id );
				if ( w.refused ) {
					refuse( r.id, `${ e.effect }: ${ w.refused }` );
					continue;
				}
				const p = place( doc, w.target, w );
				pending.push( w.target );
				written.set( r.id, { at: w.target, layer: p.layer, list: w.list, where } );
				if ( ! p.placed ) {
					const row = sharedLayerRow( r.id, e.effect, p );
					'note' === row.kind ? note( r.id, row.text ) : refuse( r.id, row.reason );
					continue;
				}
				note( r.id, `${ e.effect } is written from the draft's script${ w.dropped.length ? `; no ${ e.effect } field for ${ w.dropped.join( ', ' ) }` : '' }` );
			}
			if ( b.hoverState ) {
				const at = target;
				const kept = hoverStateValues( mdb, b.hoverState );
				const el = ( doc.elements[ at ] ||= {} );
				el.hover = { ...( el.hover || {} ), state: { ...( el.hover?.state || {} ), values: { ...( el.hover?.state?.values || {} ), ...kept } } };
				pending.push( at );
				note( r.id, `follow-pointer hover state ${ JSON.stringify( kept ) }` );
			}
		}
	}
}

// The behaviours that belong to no element: the draft's route fade (a site option) and the ones SGS already does (a
// scroll reset on a route change, the page scroll lock of a modal drawer, a back-to-top press). Each is reported once.
export function applyGlobals( { found, out } ) {
	const where = { node: 'site', block: '', slot: '' };
	for ( const { r, b } of found.filter( ( x ) => [ 'site', 'native' ].includes( x.b.kind ) && null === ( x.r.element?.template_tpl_id ?? null ) && ! x.b.host ) ) {
		if ( 'site' === b.kind ) {
			out.site.push( { record: r.id, option: b.option, ...b.value } );
		}
		( 'site' === b.kind ? b.notes : [ b.reason ] ).forEach( ( text ) => out.notes.push( { ...where, text: `${ r.id }: ${ text }` } ) );
	}
}

// The draft's CSS text for the pointer-tracked reveal's consumer check: the draft file(s), which hold their styles inline
// (`style` attributes and `<style>` blocks). [] when the draft is served from a URL.
export function draftCssOf( draftDir, draftIndex = null ) {
	if ( ! draftDir || ! fs.existsSync( draftDir ) ) {
		return [];
	}
	const files = draftIndex ? [ draftIndex ] : fs.readdirSync( draftDir ).filter( ( f ) => /\.html$/.test( f ) );
	return files.map( ( f ) => path.join( draftDir, f ) ).filter( ( f ) => fs.existsSync( f ) ).map( ( f ) => readDraftText( f ) );
}

// A fact record's template in the shape behaviourIndex reads: { elements: { <key>: { attrs } }, scrolled: { <key>: [ look ] } },
// `scrolled` the looks the draft's scrolled state gives each element (lib/motion-behaviour-settings.mjs::scrolledLooksOf).
export { templateOf };

// The second pass: each control sets values on the layer of the record it controls (the marquee's hover rate). The merged
// layer is validated on its own before it is kept, so a control value the schema refuses names the control instead of
// failing the whole node's document; the row carries the controlled record's node (where its layer, or its own row, sits).
export function applyControls( { controls, written, out, schema = undefined, records = [] } ) {
	for ( const { r, b, where } of controls ) {
		// A control that names its lane by template element (`b.lane`) sets the layer written for the record on that element.
		const laneId = b.lane && ! written.has( b.of ) ? ( records || [] ).find( ( q ) => written.has( q.id ) && String( q.element?.template_tpl_id ) === b.lane && written.get( q.id ).layer?.effect === b.effect )?.id : null;
		const target = written.get( laneId ?? b.of );
		const held = out.unmapped.find( ( u ) => u.value === b.of && u.node );
		const at = target?.where ?? ( held ? { node: held.node, block: held.block, slot: held.slot } : where );
		if ( ! target || target.layer.effect !== b.effect ) {
			out.unmapped.push( { ...at, property: 'motion', value: r.id, reason: `${ b.of } is not written as a ${ b.effect } layer, so its control has nothing to set` } );
			continue;
		}
		const merged = { ...target.layer, values: { ...target.layer.values, ...b.values } };
		const element = 'hover.effects' === target.list ? { hover: { effects: [ merged ] } } : { effects: [ merged ] };
		const verdict = undefined === schema ? { valid: true } : validateMotionWrite( { v: 1, elements: { [ target.at ]: element } }, schema );
		if ( ! verdict.valid ) {
			out.unmapped.push( { ...at, property: 'motion', value: r.id, reason: `${ b.effect } ${ JSON.stringify( b.values ) } on ${ b.of }'s layer is refused: ${ verdictProblems( verdict ).join( '; ' ) }` } );
			continue;
		}
		target.layer.values = merged.values;
		out.notes.push( { ...at, text: `${ r.id }: ${ b.effect } ${ JSON.stringify( b.values ) } on ${ b.of }'s layer` } );
	}
}

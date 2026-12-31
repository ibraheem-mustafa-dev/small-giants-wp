// The hover move of a part a block draws inside itself (a buy box's Add to bag button), written as the part's sgsMotion hover.
// A part is located by the part-look reader, not paired with a node, so lib/fill-motion.mjs finds no node for the draft element that moves,
// and a move no setting holds fell to the Additional CSS box. The universal motion panel already holds it: every part a block lists as a
// motion target (the framework database's motion targets, `what-paints.py <block> --prop transform --state hover`) takes a hover with
// translateX, translateY and its timing, per device. lib/part-look-hover-css.mjs::hoverLooks reads each part's hover transform as a row
// (state 'hover', property 'transform', `draft` the hovered transform per width and `rest` the resting one); this module turns the rows of a
// motion target into that hover and returns the rows it took, so the CSS writer leaves them.
// One owner per move: a built-in kit button's straight-up lift is its `<prefix>HoverLiftDistance` (lib/fill-builtin-button.mjs::hoverMoveOwner
// says which of the two holds a move, and leaves the distance unwritten for the motion hover's), so no row arrives here for a move the
// distance holds, a matched preset gives, or an element whose hover the node's motion document already holds (a wrapper part's on the
// root; a part read from the block root's own draft element: lib/hover-move-owner.mjs says which of the two holds it); a part whose distance is set is left alone too. Only a pure translation is a move (a scale or rotation stays a CSS row), and the move is the change from the part's
// resting transform.
// Pure but for `flat` (the node's attributes get the document): the same entry points as lib/part-look-entrance.mjs.
import { elementMotion, paintLayer } from './fill-motion-element.mjs';
import { defaultTiming, siteTiming } from './fill-timing.mjs';
import { timeToMs } from './resolve.mjs';
import { candidates } from './db.mjs';
import { writeNode } from './fill-motion.mjs';
import { declaredButtons, transformShape } from './fill-builtin-button.mjs';
import { clientPalette, clientTokens, tokenTypes } from './motion-tokens.mjs';
import { splitList } from './fill-state-motion.mjs';
import { elementOf, holdsTranslate, rootHolds } from './hover-move-owner.mjs';
import fs from 'node:fs';
import { READ_WIDTHS, widestRead } from './per-width.mjs';

const ROOT_MOVES = /^(?:translate|scale|rotate)/;
const MOVE_TIMING = /^(?:duration|delay|easing)$/;

// Takes the translate, scale and rotate off a document's root hover, and the movement timing where no movement or size is left to time;
// a paint timing stays. A hover, and a root, left with nothing goes. Returns whether the root held a move.
function withoutRootMove( doc ) {
	const root = doc.elements.root;
	const state = root?.hover?.state;
	const maps = state ? [ state.values, ...Object.values( state.devices || {} ) ].filter( Boolean ) : [];
	if ( ! maps.some( ( v ) => Object.keys( v ).some( ( k ) => ROOT_MOVES.test( k ) ) ) ) {
		return false;
	}
	maps.forEach( ( v ) => Object.keys( v ).filter( ( k ) => ROOT_MOVES.test( k ) ).forEach( ( k ) => delete v[ k ] ) );
	const timedOnly = maps.every( ( v ) => Object.keys( v ).every( ( k ) => MOVE_TIMING.test( k ) || k.startsWith( 'paint' ) ) );
	timedOnly && maps.forEach( ( v ) => Object.keys( v ).filter( ( k ) => MOVE_TIMING.test( k ) ).forEach( ( k ) => delete v[ k ] ) );
	if ( maps.every( ( v ) => ! Object.keys( v ).length ) ) {
		delete root.hover.state;
		! Object.keys( root.hover ).some( ( k ) => 'source' !== k ) && delete root.hover;
		! Object.keys( root ).length && delete doc.elements.root;
	}
	return true;
}

const WIDEST = 1440;
const TIERS = { tablet: 768, mobile: 375 };
const n2 = ( n ) => Math.round( n * 100 ) / 100;
const ms = ( t ) => ( /ms$/.test( t ) ? parseFloat( t ) : Math.round( parseFloat( t ) * 1000 ) );
const EASING = /cubic-bezier\([^)]*\)|steps\([^)]*\)|ease-in-out|ease-in|ease-out|ease|linear|step-start|step-end/;

// A computed transform text (or the row's `translate(x, y)` text) as its pure translation { x, y }, or null where it is no pure translation.
// Computed text is a matrix; the row's own text is `translate(Xpx, Ypx)` or `none`.
export function moveOf( text ) {
	const t = String( text ?? 'none' ).trim();
	const m = /^translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)$/.exec( t );
	if ( m ) {
		return { x: parseFloat( m[ 1 ] ), y: parseFloat( m[ 2 ] ) };
	}
	const shape = transformShape( t );
	return shape?.pure ? { x: shape.tx, y: shape.ty } : null;
}

// The duration, delay and easing a computed `transition` text gives the transform: its own entry, else the `all` one. {} where it names neither.
export function transitionOf( text ) {
	const list = splitList( text );
	const entry = list.find( ( e ) => /^(transform|translate)\s/.test( e ) ) ?? list.find( ( e ) => /^all\s/.test( e ) );
	if ( ! entry ) {
		return {};
	}
	const times = [ ...entry.matchAll( /(?<![\w.-])(\d*\.?\d+(?:ms|s))(?![\w-])/g ) ].map( ( x ) => ms( x[ 1 ] ) );
	return { ...( times.length ? { duration_ms: times[ 0 ], delay_ms: times[ 1 ] ?? 0 } : {} ), ...( EASING.test( entry ) ? { easing: EASING.exec( entry )[ 0 ] } : {} ) };
}

// The hover look of one row: { base (the widest width's move as a record's `to` text), tiers ({ tablet, mobile }: a move text, or null where the
// part stays still at that width; only a width that differs) } or { gap } where the row's moves cannot be held. A move is the hovered transform
// less the resting one.
export function hoverMoves( row ) {
	const rest = row.rest ?? null;
	if ( ! rest ) {
		return { gap: 'the part\'s copies rest in different transforms, so their hover is not a move from one resting place' };
	}
	const at = {};
	for ( const w of [ WIDEST, ...Object.values( TIERS ) ] ) {
		if ( undefined === row.draft?.[ w ] ) {
			continue;
		}
		const [ from, to ] = [ moveOf( rest[ w ] ?? widestRead( rest ) ), moveOf( row.draft[ w ] ) ];
		if ( ! from || ! to ) {
			return { gap: `the hover transform at ${ w }px (${ row.draft[ w ] }, resting ${ rest[ w ] ?? 'none' }) is not a pure move` };
		}
		const [ x, y ] = [ n2( to.x - from.x ), n2( to.y - from.y ) ];
		at[ w ] = 0 === x && 0 === y ? null : `translate(${ x }px, ${ y }px)`;
	}
	const base = READ_WIDTHS.find( ( w ) => w in at );
	if ( ! at[ base ] ) {
		return { gap: Object.values( at ).some( Boolean ) ? `the draft moves the part at a narrower width and not at ${ base }px, and the motion hover layer's base is the widest width` : 'the draft\'s hover moves nothing' };
	}
	const tiers = {};
	for ( const [ tier, w ] of Object.entries( TIERS ) ) {
		w in at && at[ w ] !== at[ base ] && ( tiers[ tier ] = at[ w ] );
	}
	return { base: at[ base ], tiers };
}

const recordOf = ( id, block, target, to, timing ) => ( {
	id, name: `Hover move of ${ block } ${ target }`, mechanism: 'css-transition', status: 'active', group: 'hover',
	trigger: { type: 'hover', detail: "the draft's :hover look (part look read)" }, element: { template_tpl_id: null },
	properties: [ { property: 'transform', from: null, to, ...timing } ],
} );

// `looks`: lib/fill-part-look-modes.mjs's cssLooks (rows of every surface read); the rest are lib/part-look-entrance.mjs::partEntranceWrites's
// arguments. Returns { writes, unmapped, notes, taken: Set of the rows written }.
// The hover colour and shadow settings of a part.
const candidatesOfPart = ( db, block, part ) => PAINTED.flatMap( ( p ) => candidates( db, block, p, 'hover' ) ).filter( ( r ) => r.css_element === part ).map( ( r ) => r.attr_name );
const PAINTED = [ 'color', 'background-color', 'border-color', 'border-top-color', 'box-shadow' ];

// The slot of the block's look where a part's hover settings paint the changed properties, or null where they name none or
// more than one.
function paintedSlot( { db, cal, block, part, paint } ) {
	const changed = [ ...new Set( Object.values( paint ).flatMap( ( at ) => at[ 'transition-duration' ].groups.flatMap( ( g ) => g.properties ) ) ) ];
	const slots = new Set( changed.flatMap( ( p ) => candidates( db, block, p, 'hover' ).filter( ( r ) => r.css_element === part ).map( ( r ) => cal?.settings?.[ r.attr_name ]?.slot ) ).filter( ( s ) => undefined !== s && null !== s ) );
	return 1 === slots.size ? [ ...slots ][ 0 ] : null;
}

// The paint timing of a located part (a cart panel's Checkout button), written to its motion part's hover layer on every
// node of the block, as a paired target's is (lib/fill-motion-element.mjs::paintOnlyLayer): a change the draft makes at
// once, which the part's default look fades, is written as 0s. `paints`: lib/fill-part-look-modes.mjs's per surface
// { block, parts: { part: { width: paintTimings entry } } }. Returns { writes, unmapped, notes }.
export function partPaintWrites( { paints, rawSnapshot, nodes, flat, refOf, db, calFor, mdb, schema } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const ctx = { types: tokenTypes( schema ), tokens: clientTokens( rawSnapshot ) };
	for ( const block of new Set( ( paints || [] ).map( ( p ) => p.block ) ) ) {
		const targets = new Set( mdb.targetsOf( block ).map( ( t ) => t.target ) );
		for ( const rec of nodes.filter( ( n ) => n.name === block ) ) {
			const node = flat[ rec.index ];
			const read = paints.filter( ( p ) => p.block === block && ( ! p.only || p.only.includes( rec.index ) ) );
			const parts = Object.assign( {}, ...read.map( ( p ) => p.parts ) );
			const doc = structuredClone( node.attributes?.sgsMotion ?? { v: 1, elements: {} } );
			doc.elements ??= {};
			const pending = [];
			for ( const [ part, paint ] of Object.entries( parts ) ) {
				const held = doc.elements[ part ]?.hover?.state?.values;
				const cal = calFor( block );
				// Only a node whose own settings paint the part takes its timing (a header's two basket buttons draw different ones).
				const paints = candidatesOfPart( db, block, part ).some( ( attr ) => node.attributes?.[ attr ] );
				const wanted = held || read.some( ( p ) => ! p.movingOnly && part in p.parts );
				const slot = wanted && targets.has( part ) && paints && undefined === held?.paintDuration ? paintedSlot( { db, cal, block, part, paint } ) : null;
				if ( null === slot ) {
					continue;
				}
				// Under a movement layer the paint runs on transition.fast unset; with none, on the default look.
				const layer = paintLayer( paint, ctx, held ? null : defaultTiming( cal, slot ) );
				if ( ! layer.values ) {
					continue;
				}
				const state = doc.elements[ part ]?.hover?.state ?? { values: {} };
				doc.elements[ part ] = { ...( doc.elements[ part ] || {} ), hover: { ...( doc.elements[ part ]?.hover || {} ), state: { ...state, values: { ...state.values, ...layer.values } } } };
				pending.push( part );
			}
			pending.length && writeNode( rec, doc, pending, { flat, ref: refOf( node ), schema, out, reads: null } );
		}
	}
	return out;
}

// Where the draft's look of a part is read on the live page, where that is not the block's own declared place (the same file
// lib/fill-part-css.mjs writes Custom CSS by).
const LIVE = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) ).beyondSettings;
const classesOfSubject = ( selector ) => String( selector ).split( /[\s>+~]+/ ).pop().match( /\.[\w-]+/g ) ?? [];
// Whether the movement panel's selector for a part (the motion target's element) reaches the element the part's move was read
// on: a part name can stand for two elements, and the panel then moves the wrong one.
function panelReaches( block, part, panel ) {
	const live = LIVE?.[ block ]?.[ part ];
	const selector = 'string' === typeof live ? live : live?.selector;
	const read = classesOfSubject( selector ?? '' );
	return ! selector || ! panel || classesOfSubject( panel ).every( ( c ) => read.includes( c ) );
}

export function partHoverMotionWrites( { looks, records, template, rawSnapshot, draftCss = [], nodes, flat, refOf, mdb, schema, draws = () => true } ) {
	const out = { writes: [], unmapped: [], notes: [], taken: new Set() };
	const ctx = { types: tokenTypes( schema ), tokens: clientTokens( rawSnapshot ), palette: clientPalette( rawSnapshot ), css: draftCss, records, template };
	for ( const block of new Set( ( looks || [] ).map( ( l ) => l.block ) ) ) {
		const targets = new Set( mdb.targetsOf( block ).map( ( t ) => t.target ) );
		const wrappers = new Set( mdb.targetsOf( block ).filter( ( t ) => t.isWrapper ).map( ( t ) => t.target ) );
		const moving = looks.filter( ( l ) => l.block === block && 'hover' === l.state && 'transform' === l.property && ! l.still && targets.has( l.part ) );
		const taken = new Map();
		// The draft draws one look for the surface, so every copy of the block that draws the part takes it (as lib/fill-part-css.mjs does);
		// a read taken for some copies (`only`) reaches those.
		for ( const rec of moving.length ? nodes.filter( ( n ) => n.name === block ) : [] ) {
			const node = flat[ rec.index ];
			const readHere = ( l ) => ( ! l.only || l.only.includes( rec.index ) ) && draws( l, node.attributes || {} );
			const doc = structuredClone( node.attributes?.sgsMotion ?? { v: 1, elements: {} } );
			doc.elements ??= {};
			const pending = [];
			const mine = new Map();
			for ( const target of new Set( moving.filter( readHere ).map( ( l ) => l.part ) ) ) {
				const rows = moving.filter( ( l ) => l.part === target && readHere( l ) );
				const where = `${ refOf( node ) } ${ block } ${ target }`;
				const button = declaredButtons( block ).find( ( b ) => b.part === target );
				if ( button && undefined !== node.attributes?.[ `${ button.prefix }HoverLiftDistance` ] ) {
					out.notes.push( `${ where }: the lift distance ${ button.prefix }HoverLiftDistance holds this button's hover, so no motion hover is written` );
					continue;
				}
				if ( ! panelReaches( block, target, mdb.targetsOf( block ).find( ( t ) => t.target === target )?.cssElement ) ) {
					out.notes.push( `${ where }: the movement panel's selector for this part does not reach the element the move was read on, so the hover move is left to the CSS writer` );
					continue;
				}
				// A wrapper part is the block's own box: a move the node's root already holds is that part's move.
				const onRoot = wrappers.has( target ) && [ 'translateX', 'translateY' ].some( ( k ) => undefined !== doc.elements.root?.hover?.state?.values?.[ k ] );
				if ( doc.elements[ target ]?.hover || onRoot ) {
					rows.forEach( ( r ) => out.taken.add( r ) );
					out.notes.push( `${ where }: the part's motion hover is already written, so the draft's hover move is not written again` );
					continue;
				}
				const move = hoverMoves( rows[ 0 ] );
				// The same move read twice is one move.
				const differ = new Set( rows.map( ( r ) => JSON.stringify( [ r.draft, r.rest ] ) ) ).size > 1;
				if ( differ || move.gap ) {
					out.notes.push( `${ where }: ${ differ ? 'the part has more than one hover move row' : move.gap }, so its hover move is written as CSS` );
					continue;
				}
				const stated = transitionOf( widestRead( looks.find( ( l ) => l.block === block && l.part === target && 'transition' === l.property && 'rest' === l.state && readHere( l ) )?.draft ) );
				// A move the draft does not time takes the site's normal ease.
				const site = siteTiming( ctx.tokens );
				const timing = undefined === stated.duration_ms ? { duration_ms: timeToMs( site.duration ), delay_ms: 0, easing: site.easing } : stated;
				const record = { ...recordOf( `PART-HOVER-${ block }-${ target }`, block, target, move.base, timing ), tiers: Object.fromEntries( Object.entries( move.tiers ).map( ( [ k, to ] ) => [ k, to ? recordOf( `PART-HOVER-${ block }-${ target }-${ k }`, block, target, to, timing ) : null ] ) ) };
				const m = elementMotion( [ record ], { mdb, ctx, sampled: null, target } );
				m.unmapped.forEach( ( u ) => out.unmapped.push( { node: refOf( node ), block, slot: target, property: 'motion', value: u.record, reason: u.reason } ) );
				if ( ! m.element.hover ) {
					continue;
				}
				doc.elements[ target ] = { ...( doc.elements[ target ] || {} ), hover: m.element.hover };
				pending.push( target );
				mine.set( target, rows );
				out.notes.push( `${ where }: the draft's hover move ${ move.base } is the part's motion hover${ Object.keys( move.tiers ).length ? ` (${ Object.keys( move.tiers ).join( ', ' ) } differ)` : '' }` );
			}
			// A part read from the block root's own draft element (a wrapper part is the other way round, above): the move has one holder
			// (lib/hover-move-owner.mjs). The part where it holds it, and the root's move comes off, with everything else it would move;
			// else the root, and no rule repeats on the part what the root already does.
			const own = elementOf( rec.node?.draftRef?.tpl );
			const sharing = own ? [ ...new Set( moving.filter( ( l ) => readHere( l ) && ! wrappers.has( l.part ) && looks.some( ( r ) => r.block === block && r.part === l.part && readHere( r ) && r.at?.some( ( a ) => elementOf( a ) === own ) ) ).map( ( l ) => l.part ) ) ] : [];
			const lifts = ( part ) => undefined !== node.attributes?.[ `${ declaredButtons( block ).find( ( b ) => b.part === part )?.prefix }HoverLiftDistance` ];
			const holder = sharing.find( ( part ) => mine.has( part ) || holdsTranslate( doc.elements[ part ] ) || lifts( part ) );
			const rowsOf = ( part ) => moving.filter( ( l ) => l.part === part && readHere( l ) );
			if ( holder && withoutRootMove( doc ) ) {
				pending.push( 'root' );
				out.notes.push( `${ refOf( node ) } ${ block } root: the ${ holder } part is the same draft element, so the hover move is the part's and the root does not move` );
			}
			for ( const part of holder ? [] : sharing ) {
				const rows = rowsOf( part );
				if ( rootHolds( doc, rows.flatMap( ( r ) => Object.values( r.draft ?? {} ) ) ) ) {
					rows.forEach( ( r ) => out.taken.add( r ) );
					out.notes.push( `${ refOf( node ) } ${ block } ${ part }: the same draft element as the root, whose motion hover already makes this move, so no rule on the part` );
				}
			}
			if ( pending.length ) {
				const before = out.writes.length;
				writeNode( rec, doc, pending, { flat, ref: refOf( node ), schema, out, reads: null } );
				// A document the schema refuses is no hover: its rows stay for the CSS writer.
				if ( out.writes.length > before ) {
					// What a part holds of the root's draft element, so no later rule repeats it (lib/hover-move-owner.mjs::moveHolder).
					if ( holder ) {
						out.writes.at( -1 ).holdsMove = { element: own, part: holder, drafts: rowsOf( holder ).flatMap( ( r ) => Object.values( r.draft ?? {} ) ) };
					}
					mine.forEach( ( rows, target ) => {
						rows.forEach( ( r ) => out.taken.add( r ) );
						taken.set( target, rows );
					} );
				}
			}
		}
		// The resting transition of a part whose only hover look was the move is the hover's own timing now.
		for ( const target of taken.keys() ) {
			const left = looks.some( ( l ) => l.block === block && l.part === target && 'hover' === l.state && ! out.taken.has( l ) );
			! left && looks.filter( ( l ) => l.block === block && l.part === target && 'transition' === l.property && 'rest' === l.state ).forEach( ( l ) => out.taken.add( l ) );
		}
	}
	return out;
}

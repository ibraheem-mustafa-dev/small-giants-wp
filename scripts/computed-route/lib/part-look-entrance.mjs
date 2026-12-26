// The entrances a draft gives the parts a block draws inside itself (a page header, a pair of forms, the content of an open tab), as the entrance
// of the block's own motion parts (block.json supports.sgs.elements, read as the framework database's motion targets). The parts of such a block are
// located by the part-look reader, not paired with nodes, so lib/fill-motion.mjs finds no node for the draft element that moves.
// data/part-entrances.json names, per block, the motion parts that can enter and the located parts each holds (`<part>>picture`: the pictures
// the located part holds, for a motion part that is a frame's picture). A located part's entrance is the
// nearest entrance record on its own draft element or on one round it; every located part of a motion part has to come in the same way.
// A held part whose own draft element moves under the pointer (a gallery photo that grows) gives its motion part that hover the same way, read on
// the element itself only: a hover on an element round it moves more than the part.
import { elementMotion } from './fill-motion-element.mjs';
import { classify } from './motion-layers.mjs';
import { elementKey, writeNode } from './fill-motion.mjs';
import { templateKey } from './fact-key.mjs';
import { clientPalette, clientTokens, tokenTypes } from './motion-tokens.mjs';

const tplsOf = ( r ) => [ r.element?.template_tpl_id ].flat().filter( ( v ) => null !== v && undefined !== v );
const look = ( r ) => JSON.stringify( [ ( r.properties || [] ).map( ( p ) => [ p.property, p.from, p.to, p.duration_ms ?? r.duration_ms, p.easing ?? r.easing, p.delay_ms ?? r.delay_ms ?? 0 ] ) ] );

// { '<component>/<template number>': record } of the records that bring an element in once, however the draft starts them (the page a clone
// serves opens a view where the draft shows it in place).
export function entranceIndex( records, ctx = {} ) {
	const out = new Map();
	for ( const r of records || [] ) {
		if ( 'css-animation' !== r.mechanism || ! [ 'mount', 'route', 'load', 'state' ].includes( r.trigger?.type ) || 'entrance' !== classify( { ...r, trigger: { ...r.trigger, type: 'mount' } }, ctx ).kind ) {
			continue;
		}
		tplsOf( r ).forEach( ( tpl ) => out.set( templateKey( { dc: r.element.dc, tpl } ), r ) );
	}
	return out;
}

const MOVES = [ 'transform', 'translate', 'scale', 'rotate' ];

// { '<component>/<template number>': record } of the hovers that move an element, holding only what moves it (a colour, filter or shadow
// hover is not motion).
export function hoverIndex( records ) {
	const out = new Map();
	for ( const r of records || [] ) {
		const properties = 'hover' === r.trigger?.type ? ( r.properties || [] ).filter( ( p ) => MOVES.includes( p.property ) && 'none' !== p.to ) : [];
		properties.length && tplsOf( r ).forEach( ( tpl ) => out.set( templateKey( { dc: r.element.dc, tpl } ), { ...r, properties } ) );
	}
	return out;
}

// The nearest entrance of a template element or of one round it.
export function entranceRound( key, { index, elements } ) {
	for ( let at = key, guard = 0; at && guard < 100; guard++ ) {
		if ( index.has( at ) ) {
			return { key: at, record: index.get( at ) };
		}
		at = elements?.[ at ]?.parent ?? null;
	}
	return null;
}

const PICTURE = '>picture';
const isPicture = ( e ) => [ 'img', 'video', 'picture' ].includes( e?.tag ) || 'img' === e?.attrs?.role;

// The template elements a held name stands for at its located part's element: the element itself, or for `<part>>picture`
// the pictures inside it (through any `sc-if` round them), whether or not the content read drew one.
function heldElements( key, name, elements ) {
	if ( ! name.endsWith( PICTURE ) ) {
		return [ key ];
	}
	const inside = ( at ) => {
		for ( let up = elements?.[ at ]?.parent ?? null, guard = 0; up && guard < 100; guard++, up = elements?.[ up ]?.parent ?? null ) {
			if ( up === key ) {
				return true;
			}
		}
		return false;
	};
	return Object.keys( elements || {} ).filter( ( k ) => isPicture( elements[ k ] ) && inside( k ) );
}

// The draft template elements the located parts a block's motion parts hold were read from: { part: [ '<component>/<template number>' ] }, one entry
// per copy read at any width, for the parts data/part-entrances.json names. `reads`: { part: { width: [ instance ] } }.
export function entranceHomes( { reads, holds } ) {
	const parts = [ ...new Set( Object.values( holds || {} ).flat().map( ( p ) => p.replace( PICTURE, '' ) ) ) ];
	return Object.fromEntries( parts.map( ( part ) => [ part, [ ...new Set( Object.values( reads?.[ part ] || {} ).flat().filter( ( i ) => i.host && i.tpl ).map( ( i ) => templateKey( { dc: i.host, tpl: i.tpl } ) ) ) ] ] ).filter( ( [ , l ] ) => l.length ) );
}

// `homes` one entranceHomes per surface of the block (signed out, signed in), `holds` { motion part: [ located part ] }, `elements` the fact
// record's template elements, `elsewhere` the keys of draft elements other blocks stand for, which carry their own entrance, `rootComponent` the
// entry draft's component (a draft served on its own names it `Root`). Returns { found: { motion part: record }, notes }.
export function partEntrances( { homes, holds, records, elements, elsewhere = new Set(), rootComponent = null, ctx = {} } ) {
	const index = entranceIndex( records, ctx );
	const moving = hoverIndex( records );
	const named = ( key ) => ( rootComponent ? key.replace( /^Root\//, `${ rootComponent }/` ) : key );
	const found = {};
	const hovers = {};
	const notes = [];
	for ( const [ target, parts ] of Object.entries( holds || {} ) ) {
		const held = homes.flatMap( ( h ) => parts.flatMap( ( name ) => ( h?.[ name.replace( PICTURE, '' ) ] || [] ).flatMap( ( key ) => heldElements( named( key ), name, elements ) ) ) );
		const over = held.map( ( key ) => ( elsewhere.has( key ) ? null : moving.get( key ) ) );
		if ( over.length && over.every( Boolean ) && 1 === new Set( over.map( look ) ).size ) {
			hovers[ target ] = over[ 0 ];
		}
		const ways = held.map( ( key ) => entranceRound( key, { index, elements } ) );
		const own = ways.filter( ( w ) => w && ! elsewhere.has( w.key ) ).map( ( w ) => w.record );
		const looks = new Set( own.map( look ) );
		if ( 1 === looks.size && own.length === ways.length ) {
			found[ target ] = own[ 0 ];
		} else if ( own.length ) {
			notes.push( `${ target }: the draft brings its parts in in ${ looks.size } ways, and ${ ways.length - own.length } of ${ ways.length } not at all, so no entrance is written` );
		}
	}
	return { found, hovers, notes };
}

// Every block's part entrances (`entrances`: lib/fill-part-look-modes.mjs, [ { block, holds, homes } ], one per surface read), each found entrance on
// the one node of its block, beside what the node's motion document holds. Returns { writes, unmapped, notes, used: [ { node, record } ] }.
export function partEntranceWrites( { entrances, records, template, rootComponent, rawSnapshot, draftCss = [], nodes, schema, ...w } ) {
	const out = { writes: [], unmapped: [], notes: [], used: [] };
	const ctx = { types: tokenTypes( schema ), tokens: clientTokens( rawSnapshot ), palette: clientPalette( rawSnapshot ), css: draftCss, records, template };
	for ( const block of new Set( ( entrances || [] ).map( ( e ) => e.block ) ) ) {
		const of = entrances.filter( ( e ) => e.block === block );
		const elsewhere = new Set( nodes.filter( ( n ) => n.name !== block ).flatMap( ( n ) => n.targets.map( ( t ) => elementKey( t.finder, rootComponent ) ) ) );
		const { found, hovers, notes } = partEntrances( { homes: of.map( ( e ) => e.homes ), holds: of[ 0 ].holds, records, elements: template?.elements, elsewhere, rootComponent, ctx } );
		out.notes.push( ...notes.map( ( n ) => `${ block } ${ n }` ) );
		writeOn( { block, found, hovers, nodes, out, schema, ctx, ...w } );
	}
	return out;
}

function writeOn( { block, found, hovers, nodes, out, flat, refOf, mdb, schema, ctx } ) {
	const recs = nodes.filter( ( n ) => n.name === block );
	const targets = new Set( mdb.targetsOf( block ).map( ( t ) => t.target ) );
	if ( 1 !== recs.length || ! ( Object.keys( found ).length + Object.keys( hovers ).length ) ) {
		return;
	}
	const node = flat[ recs[ 0 ].index ];
	const doc = structuredClone( node.attributes?.sgsMotion ?? { v: 1, elements: {} } );
	doc.elements ??= {};
	const pending = [];
	for ( const [ target, r ] of Object.entries( found ) ) {
		if ( ! targets.has( target ) || doc.elements[ target ]?.entrance ) {
			continue;
		}
		const m = elementMotion( [ { ...r, trigger: { ...r.trigger, type: 'mount' } } ], { mdb, ctx, sampled: null, target } );
		m.unmapped.forEach( ( u ) => out.unmapped.push( { node: refOf( node ), block, slot: target, property: 'motion', value: u.record, reason: u.reason } ) );
		if ( m.element.entrance ) {
			doc.elements[ target ] = { ...( doc.elements[ target ] || {} ), entrance: m.element.entrance };
			pending.push( target );
			out.used.push( { node: refOf( node ), record: r.id } );
			out.notes.push( `${ refOf( node ) } ${ block } ${ target }: ${ r.id }, the entrance of the draft element that holds this part` );
		}
	}
	for ( const [ target, r ] of Object.entries( hovers ) ) {
		if ( ! targets.has( target ) || doc.elements[ target ]?.hover ) {
			continue;
		}
		const m = elementMotion( [ r ], { mdb, ctx, sampled: null, target } );
		m.unmapped.forEach( ( u ) => out.unmapped.push( { node: refOf( node ), block, slot: target, property: 'motion', value: u.record, reason: u.reason } ) );
		if ( m.element.hover ) {
			doc.elements[ target ] = { ...( doc.elements[ target ] || {} ), hover: m.element.hover };
			pending.includes( target ) || pending.push( target );
			out.used.push( { node: refOf( node ), record: r.id } );
			out.notes.push( `${ refOf( node ) } ${ block } ${ target }: ${ r.id }, the hover of the draft element that is this part` );
		}
	}
	pending.length && writeNode( recs[ 0 ], doc, pending, { flat, ref: refOf( node ), schema, out, reads: null } );
}

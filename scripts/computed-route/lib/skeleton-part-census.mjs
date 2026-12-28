// The count of a block's parts the proposal paired and did not (Spec 48 section 3.4, FR-48-6). A part with settings of its own that no
// draft element is read for keeps its default look on the clone. Each one is recorded on the proposal (`partPairing`) with its
// reason, counted, and said in the run's summary with its rise or fall since the surface was last proposed. It never stops a run.
// - `unpaired`: the draft draws something that could be the part and the pairing could not tell which; `elements` names them.
// - `absent`: every fitting element under the block is already read as another part, so the draft draws none.
// Nothing here names a block, a part or a client.
import fs from 'node:fs';
import path from 'node:path';
import { partModel, draftKind, templateOf, FITS } from './skeleton-part-pairing.mjs';
import { copylessKey } from './fact-key.mjs';

const visible = ( e ) => ! e.visible || Object.values( e.visible ).some( Boolean );
const idOf = ( key ) => copylessKey( key ) ?? key;

// One node's parts. host: its draft element; kids( element ): children in order; isNode( element ): another node reads it (its subtree
// is that block's); own( key ): the draft element is drawn by this block itself, not removed, unwrapped or another
// block's; calibration: the block's look ({ elements, settings, text, parts }); slots: the node's draftSlots.
// Returns { paired, absent, unpaired: [ { part, elements: [ key ] } ] }.
export function partCensus( { host, kids, isNode = () => false, own: drawnBy = () => true, calibration, slots = {} } ) {
	const out = { paired: 0, absent: 0, unpaired: [] };
	if ( ! host || ! Object.keys( calibration?.elements || {} ).length ) {
		return out;
	}
	const model = partModel( calibration.elements, Object.values( calibration.text || {} ).map( ( x ) => x?.path ).filter( Boolean ), calibration.parts );
	const rests = Object.values( calibration.settings || {} ).filter( ( s ) => s && ( ! s.state || 'current' === s.state ) );
	const groupAt = ( slot ) => model.groups.get( model.headOf.get( templateOf( slot ) ) );
	const own = new Set( rests.flatMap( ( s ) => [ s.slot, ...( s.slots || [] ) ] ).filter( Boolean ).map( groupAt ).filter( ( g ) => g && ! g.root && ! g.pseudo && ! g.hidden ) );
	const heldAt = new Map();
	for ( const [ slot, f ] of Object.entries( slots ) ) {
		const g = groupAt( slot );
		g && 'string' === typeof f?.tpl && ( heldAt.get( idOf( f.tpl ) ) ?? heldAt.set( idOf( f.tpl ), new Set() ).get( idOf( f.tpl ) ) ).add( g );
	}
	const read = new Set( Object.keys( slots ).map( groupAt ).filter( Boolean ) );
	// Each element no slot reads, with the parts of the nearest element round it that one does: it can only be a part inside those.
	const free = [];
	const walk = ( e, within ) => kids( e ).filter( ( k ) => ! isNode( k ) && visible( k ) ).forEach( ( k ) => {
		const held = heldAt.get( idOf( k.key ) );
		held || ! drawnBy( k.key ) || free.push( { key: k.key, kind: draftKind( k, kids ), within } );
		walk( k, held ?? within );
	} );
	walk( host, null );
	for ( const g of own ) {
		if ( read.has( g ) ) {
			out.paired++;
			continue;
		}
		const could = free.filter( ( e ) => FITS[ e.kind ].includes( g.kind ) && ( ! e.within || [ ...e.within ].some( ( w ) => w.inside.has( g.head ) ) ) );
		const elements = [ ...new Map( could.map( ( e ) => [ idOf( e.key ), e.key ] ) ).values() ];
		elements.length ? out.unpaired.push( { part: g.head, elements } ) : out.absent++;
	}
	return out;
}

// A repeated part whose inner parts are read is the draft element round each of them: the item of one position is the child, on the
// way to that position's elements, of the box holding every position's. It takes the part's slot even where a text part already reads
// the same element, so what lays out its children (a gap) is asked of it and not of the words. One position alone names no item.
// byKey: the draft elements by key; finder( element ): the slot value. Returns { <slot>: finder }.
export function repeatedItemSlots( { host, byKey, isNode = () => false, calibration, slots = {}, finder } ) {
	const calibrated = new Set( Object.values( calibration?.settings || {} ).filter( ( s ) => s && ( ! s.state || 'current' === s.state ) ).flatMap( ( s ) => [ s.slot, ...( s.slots || [] ) ] ).filter( Boolean ) );
	const lists = new Map();
	for ( const [ slot, f ] of Object.entries( slots ) ) {
		const e = byKey[ f?.tpl ];
		for ( const step of e ? slot.matchAll( /:nth-of-type\((\d+)\)(?= > )/g ) : [] ) {
			const head = slot.slice( 0, step.index );
			const list = lists.get( head ) ?? lists.set( head, new Map() ).get( head );
			( list.get( step[ 1 ] ) ?? list.set( step[ 1 ], [] ).get( step[ 1 ] ) ).push( e );
		}
	}
	const chain = ( e ) => {
		const up = [];
		for ( let x = e; x && x !== host; x = byKey[ x.parentKey ] ) {
			up.unshift( x );
		}
		return [ host, ...up ];
	};
	const common = ( elements ) => elements.map( chain ).reduce( ( a, b ) => a.slice( 0, a.findIndex( ( x, i ) => x !== b[ i ] ) >>> 0 ) ).at( -1 );
	const out = {};
	for ( const [ head, list ] of lists ) {
		const at = [ ...list ].map( ( [ n, elements ] ) => ( { slot: `${ head }:nth-of-type(${ n })`, elements, box: common( elements ) } ) );
		const holder = at.length > 1 && common( at.map( ( x ) => x.box ) );
		if ( ! holder ) {
			continue;
		}
		const items = at.map( ( x ) => chain( x.box )[ chain( holder ).length ] );
		if ( new Set( items ).size !== at.length || items.some( ( item, i ) => ! item || isNode( item ) || at[ i ].elements.includes( item ) ) ) {
			continue;
		}
		at.forEach( ( x, i ) => calibrated.has( x.slot ) && ! slots[ x.slot ] && ( out[ x.slot ] = finder( items[ i ] ) ) );
	}
	return out;
}

// A surface's record from its nodes' ([ { node, block, census } ]): { paired, absent, unpaired: [ { node, block, part, elements } ] }.
export const surfacePairing = ( nodes ) => ( {
	paired: nodes.reduce( ( n, x ) => n + x.census.paired, 0 ), absent: nodes.reduce( ( n, x ) => n + x.census.absent, 0 ),
	unpaired: nodes.flatMap( ( { node, block, census } ) => census.unpaired.map( ( u ) => ( { node, block, ...u } ) ) ),
} );

// The run summary's line, or null when no surface was proposed. now, before: { surface: partPairing } of this run's proposals and of
// the proposals they replaced. Only surfaces with a record on both sides are compared, so a surface new to the run is no rise.
export function pairingLine( { client, now = {}, before = {} } ) {
	const keys = Object.keys( now ).filter( ( k ) => now[ k ] );
	if ( ! keys.length ) {
		return null;
	}
	const sum = ( of, list ) => list.reduce( ( n, k ) => n + of[ k ].unpaired.length, 0 );
	const total = sum( now, keys );
	const both = keys.filter( ( k ) => before[ k ] );
	const move = sum( now, both ) - sum( before, both );
	const since = ! both.length ? 'no earlier count to compare' : `${ 0 === move ? 'the same as' : `${ Math.abs( move ) } ${ move > 0 ? 'more' : 'fewer' } than` } the previous run${ both.length < keys.length ? ` on the ${ both.length } surfaces it counted` : '' }`;
	const blocks = Object.entries( keys.flatMap( ( k ) => now[ k ].unpaired ).reduce( ( o, u ) => ( { ...o, [ u.block ]: ( o[ u.block ] || 0 ) + 1 } ), {} ) ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] );
	return `parts not paired ${ client }: ${ total } on ${ keys.length } surface${ 1 === keys.length ? '' : 's' } (${ keys.reduce( ( n, k ) => n + now[ k ].paired, 0 ) } paired), ${ since }${ blocks.length ? `; most in ${ blocks.slice( 0, 5 ).map( ( [ b, n ] ) => `${ b } ${ n }` ).join( ', ' ) }` : '' }`;
}

// The record a saved proposal holds, or null (no proposal yet, one saved before proposals recorded it, or one that cannot be read).
export function savedPairing( file ) {
	try {
		return JSON.parse( fs.readFileSync( file, 'utf8' ) ).partPairing ?? null;
	} catch {
		return null;
	}
}

// The slots a saved skeleton holds (the file beside proposal file `file`), one `<block> <slot>` per node that holds it, or null
// (no skeleton yet, or one that cannot be read).
export function savedSlots( file ) {
	const walk = ( n, out ) => {
		Object.keys( n?.draftSlots || {} ).forEach( ( slot ) => out.push( `${ n.name } ${ slot }` ) );
		Object.values( n && 'object' === typeof n ? n : {} ).forEach( ( v ) => v && 'object' === typeof v && walk( v, out ) );
		return out;
	};
	try {
		return walk( JSON.parse( fs.readFileSync( file.replace( /\.proposal\.json$/, '.skeleton.json' ), 'utf8' ) ), [] );
	} catch {
		return null;
	}
}

// The line naming the slots a surface's last skeleton read that this one does not, or null. A slot no longer read means the
// settings at it are no longer taken from the draft, so the clone shows the block's default look there.
export function lostSlotsLine( { surface, before, after } ) {
	const left = ( after || [] ).reduce( ( m, s ) => m.set( s, ( m.get( s ) || 0 ) + 1 ), new Map() );
	const lost = before && after ? before.filter( ( s ) => ! ( left.get( s ) > 0 && left.set( s, left.get( s ) - 1 ) ) ) : [];
	return lost.length ? `slots lost ${ surface }: the last skeleton read ${ lost.length } this one does not: ${ lost.join( '; ' ) }` : null;
}

// What a site run keeps to say its line. propose( surface, file, run ): runs a surface's proposal, which replaces the saved one at
// `file`, and keeps both records (read from the file: a run's proposals are made on another thread); resolves to what `run` does. lines( dir ): the run's line, then the whole client's count from the
// proposals saved in `dir` where that is more surfaces than the run proposed.
export function pairingWatch( client ) {
	const now = {};
	const before = {};
	const lost = {};
	return {
		async propose( surface, file, run ) {
			before[ surface ] = savedPairing( file );
			const slots = savedSlots( file );
			const r = await run();
			lost[ surface ] = lostSlotsLine( { surface, before: slots, after: savedSlots( file ) } );
			now[ surface ] = savedPairing( file );
			return r;
		},
		lines( dir ) {
			const line = pairingLine( { client, now, before } );
			const saved = line && fs.existsSync( dir ) ? fs.readdirSync( dir ).filter( ( f ) => f.endsWith( '.proposal.json' ) ).map( ( f ) => savedPairing( path.join( dir, f ) ) ).filter( Boolean ) : [];
			return [ ...Object.values( lost ), line, saved.length > Object.keys( now ).length ? `parts not paired ${ client }, every surface proposed so far: ${ saved.reduce( ( n, x ) => n + x.unpaired.length, 0 ) } on ${ saved.length } surfaces` : null ].filter( Boolean );
		},
	};
}

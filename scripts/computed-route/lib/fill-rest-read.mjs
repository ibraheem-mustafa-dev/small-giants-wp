// The resting colours of a part whose active look the draft's scroll writer paints (Spec 48 FR-48-8; a pinned timeline's year).
// The writer that slides a pinned track also colours the entry nearest the centre (`y.style.color = i === best ? gold : transparent`),
// and the block holds that look in its own active-year settings (lib/motion-behaviour-settings.mjs::pinnedTimelineOf). The draft is
// read with its first entry active, so its year reads the active colour at the widths the pin runs at and the resting colour where
// it does not: a per-width difference the width ladder wrote as a rule over every entry, so the next years drew filled in the active
// colour. The year's resting colour is the writer's `from` value at every width. This pass, made on the draft reads before Fill
// resolves anything (fill.mjs, beside foldRowSpacing), puts that value into the reads where they read the writer's `to` value, so
// the active look is the motion pass's setting alone and the resting look is one value at every width.
// Mutates `reads`. Solve and the walker compare the year with its own draft element, which Fill reads at the active colour, so the
// resting colour Fill writes is named in the divergence ledger at the widths it replaced. Returns { lines, ledger }: one line per
// target changed and the ledger's new entries (state '*': the year's hover is the writer's colour too, so the state hold in lib/fill-state.mjs
// takes the element's own colour, read here as the resting colour, and Solve compares the hover look against the draft's own).
import { pinnedTimelineOf, templateOfRecord } from './motion-behaviour-settings.mjs';
import { colourHex } from './tokens.mjs';
import { props, nameOf } from './motion-record-text.mjs';
import { templateKeyOf } from './fact-key.mjs';
import { withEnds } from './motion-behaviours.mjs';
import { nextId } from './ledger.mjs';

// The draft's spelling of each colour property, by the name the record gives it (a record may drop the vendor dash).
const PROPS = { color: 'color', '-webkit-text-stroke-color': '-webkit-text-stroke-color', 'webkit-text-stroke-color': '-webkit-text-stroke-color' };

// A colour in the form the draft's computed style reads it: rgb( r, g, b ) or rgba( r, g, b, a ).
export function computedColour( value ) {
	const hex = colourHex( value );
	if ( ! hex ) {
		return null;
	}
	const [ r, g, b, a ] = [ 1, 3, 5, 7 ].map( ( i ) => ( hex.length > i ? parseInt( hex.slice( i, i + 2 ), 16 ) : null ) );
	return null === a || 255 === a ? `rgb(${ r }, ${ g }, ${ b })` : `rgba(${ r }, ${ g }, ${ b }, ${ Math.round( ( a / 255 ) * 1000 ) / 1000 })`;
}

// The colour properties the draft's pinned-track writers paint on an element, by the element's template key:
// Map { key: [ { prop, from, to } ] }. records: the intake motion inventory's records; ctx: { records, template }.
export function activeLooks( { records = [], ctx } ) {
	const out = new Map();
	for ( const record of records ) {
		// The inventory states a writer's colours in its formula (`i === best ? '#D8CA50' : 'transparent'`); withEnds reads them as `to` and `from`.
		const r = withEnds( record );
		const active = pinnedTimelineOf( r, ctx )?.blocks?.[ 'sgs/timeline' ]?.some( ( s ) => s.colour );
		const key = active ? templateOfRecord( r, ctx )?.key : null;
		if ( ! key ) {
			continue;
		}
		const looks = props( r ).filter( ( p ) => PROPS[ nameOf( p ) ] && colourHex( p.from ) && colourHex( p.to ) && colourHex( p.from ) !== colourHex( p.to ) )
			.map( ( p ) => ( { prop: PROPS[ nameOf( p ) ], from: computedColour( p.from ), to: colourHex( p.to ) } ) );
		looks.length && out.set( key, [ ...( out.get( key ) || [] ), ...looks ] );
	}
	return out;
}

// The walk widths each read width stands for (the walker also reads 1920, which no tier sets apart from 1440).
const WALKED = { 1440: [ 1440, 1920 ] };

function ledgerRow( { node, path, state, property, value, widths, scope, entries, date } ) {
	const stated = [ ...new Set( widths.flatMap( ( w ) => WALKED[ w ] ?? [ w ] ) ) ].sort( ( a, b ) => a - b );
	const same = ( e ) => e.scope === scope && e.node === node && ( e.path ?? '' ) === path && e.state === state && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( stated );
	return entries.some( same ) ? [] : [ { id: nextId( entries ), scope, node, path, state, property, widths: stated, expected: { value }, reason: `the draft is read with its first entry active, so the year reads the active colour; the block holds the active colour as its own setting and the year rests at the writer\'s other colour: ${ path || 'the root' } ${ property } is ${ value } at ${ stated.join( ', ' ) }`, decided: `${ date } FR-48-8` } ];
}

// records, template: as pinnedTracks take them; rootComponent: the draft's root component (the key space of the template); flat, refOf:
// the tree's nodes and their refs; scope: the surface; entries: the divergence ledger's; date.
export function restReads( { reads, nodes, records = [], template = null, rootComponent = null, flat = null, refOf = null, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { lines: [], ledger: [] };
	const looks = template ? activeLooks( { records, ctx: { records, template } } ) : new Map();
	if ( ! looks.size ) {
		return out;
	}
	for ( const rec of nodes ) {
		for ( const t of rec.targets ) {
			const key = 'string' === typeof t.finder?.tpl ? templateKeyOf( t.finder.tpl, rootComponent ) : null;
			const mine = key ? looks.get( key ) : null;
			if ( ! mine ) {
				continue;
			}
			const changed = [];
			for ( const { prop, from, to } of mine ) {
				const holds = ( v ) => colourHex( v ) === to;
				const widths = [];
				for ( const w of Object.keys( reads?.widths || {} ) ) {
					const snap = reads.widths[ w ]?.[ t.id ];
					const styles = snap?.styles;
					const declared = reads.declared?.[ w ]?.[ t.id ];
					styles && holds( styles[ prop ] ) && ( styles[ prop ] = from ) && widths.push( Number( w ) ) && changed.push( `${ prop } ${ w }` );
					// The element's own colour is the one a state hold reads as its resting value (lib/fill-state.mjs::restingOf).
					'color' === prop && holds( snap?.ownColour ) && ( snap.ownColour = from );
					declared && holds( declared[ prop ] ) && ( declared[ prop ] = from );
				}
				for ( const swept of reads?.sweep?.[ t.id ]?.[ prop ] || [] ) {
					holds( swept.value ) && ( swept.value = from );
				}
				if ( widths.length && refOf && flat?.[ rec.index ] ) {
					out.ledger.push( ...ledgerRow( { node: refOf( flat[ rec.index ] ), path: t.slot ?? '', state: '*', property: prop, value: from, widths, scope, entries: [ ...entries, ...out.ledger ], date } ) );
				}
			}
			changed.length && out.lines.push( `node ${ rec.index } ${ rec.name } ${ t.slot || 'root' }: ${ [ ...new Set( changed ) ].join( ', ' ) } read at the draft's resting colour, the writer's active colour being the block's active setting` );
		}
	}
	return out;
}

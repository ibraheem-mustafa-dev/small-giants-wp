// Which look-switching values the draft rules out for a node (Spec 48 R-47-5, FR-48-6). A setting found by what its values change
// (the site look's `discovered`) can switch a whole look on: a mega panel's `cards` style is the one value that lays its content
// out as a grid, and it also fixes two columns and draws a border round every group. Such a value was picked from the draft's
// `display: grid` alone, so a panel of four joined tiles became two rows of bordered cards. A value that records a layout effect
// (lib/discovered-layout.mjs::LAYOUT_EFFECTS) is left out of the node's view of its record when the draft contradicts something
// else it draws and no other setting of the block can put that right:
//   columns  it fixes a column count on an element the draft lays out as a grid with another count;
//   border   it draws a border side on an element whose every draft copy has none.
// The elements are the node's own targets and the blocks inside it whose root the path ends on (`.sgs-mega-group`). An element the
// draft was not read at says nothing, so a value stays offered there. A value the node already holds stays too: it is what the page
// paints there, and the passes that ask what is painted already read it. The view is one object per node, for every pass that
// asks the resolver.
import { LOOSE } from './resolve.mjs';
import { LAYOUT_EFFECTS } from './discovered-layout.mjs';
import { readAt, hasValue, valueNames, withoutValues } from './discovered-reads.mjs';
import { paintedProps, reachedBy } from './css-families.mjs';
import { gridTracks } from './skeleton-record.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const BORDER_WIDTH = /^border-(?:top|right|bottom|left)-width$/;
const rootClass = ( block ) => `.${ String( block ).replace( '/', '-' ) }`;

// The draft's readings of the element a block draws at `slot`, at one width: the node's target there, else the root of every
// block inside the node that the path ends on.
function readsAt( { nodes, reads }, rec, slot, w ) {
	const read = ( id ) => reads.widths?.[ w ]?.[ id ];
	const own = rec.targets.filter( ( t ) => LOOSE( t.slot ) === LOOSE( slot ) );
	const last = LOOSE( slot ).split( ' > ' ).at( -1 );
	const inner = own.length ? [] : ( rec.children || [] ).map( ( i ) => nodes[ i ] ).filter( ( c ) => c && rootClass( c.name ) === last ).flatMap( ( c ) => c.targets.filter( ( t ) => '' === t.slot ) );
	return [ ...own, ...inner ].map( ( t ) => read( t.id ) ).filter( ( s ) => s && ! s.missing && s.styles );
}

// Whether the draft contradicts what `value` of the setting draws, on a property no other setting of the block paints there.
export function contradicted( { cal, attr, value, rec, nodes, reads } ) {
	const props = cal.discovered[ attr ];
	const held = ( slot, prop ) => Object.entries( cal.settings || {} ).some( ( [ name, s ] ) => name !== attr && ! s.state && ( s.slots || [ s.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( slot ) ) && paintedProps( s ).some( ( p ) => reachedBy( prop ).includes( p ) ) );
	const differs = ( prop, mine, snap ) => {
		if ( 'grid-template-columns' === prop ) {
			const drawn = String( snap.styles[ prop ] ?? 'none' ).trim();
			return 'none' !== mine && 'none' !== drawn && gridTracks( mine ).length !== gridTracks( drawn ).length;
		}
		return parseFloat( mine ) > 0 && 0 === parseFloat( snap.styles[ prop ] );
	};
	return Object.entries( props ).filter( ( [ p, e ] ) => ! e.state && ( 'grid-template-columns' === p || BORDER_WIDTH.test( p ) ) && hasValue( e, value ) ).some( ( [ p, e ] ) => ( e.slots || [] ).some( ( slot ) => ! held( slot, p ) && WIDTHS.some( ( w ) => {
		const mine = readAt( e, value, slot, LOOSE )?.[ w ];
		const drawn = undefined === mine ? [] : readsAt( { nodes, reads }, rec, slot, w );
		return drawn.length > 0 && drawn.every( ( s ) => differs( p, mine, s ) );
	} ) ) );
}

// The view of a node's record without the values the draft rules out: ( cal, rec ) => cal, the same object for the same record.
export function lookValues( { nodes, reads } ) {
	const views = new WeakMap();
	return ( cal, rec ) => {
		if ( ! cal?.discovered || ! rec ) {
			return cal;
		}
		const byNode = views.get( cal ) ?? views.set( cal, new Map() ).get( cal );
		if ( ! byNode.has( rec.index ) ) {
			const out = {};
			for ( const [ attr, props ] of Object.entries( cal.discovered ) ) {
				const layout = new Set( LAYOUT_EFFECTS.flatMap( ( l ) => ( 'tier_object' === props[ l ]?.tier ? [] : valueNames( props[ l ] ) ) ) );
				const held = String( rec.node?.attributes?.[ attr ] );
				const gone = [ ...layout ].filter( ( value ) => value !== held && contradicted( { cal, attr, value, rec, nodes, reads } ) );
				if ( gone.length ) {
					out[ attr ] = Object.fromEntries( Object.entries( props ).map( ( [ p, e ] ) => [ p, withoutValues( e, gone ) ] ) );
				}
			}
			byNode.set( rec.index, Object.keys( out ).length ? { ...cal, discovered: { ...cal.discovered, ...out } } : cal );
		}
		return byNode.get( rec.index );
	};
}

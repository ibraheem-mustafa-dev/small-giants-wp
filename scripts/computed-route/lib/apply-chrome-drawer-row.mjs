// The nav drawer's top row inside the padding of the draft's drawer root. The draft draws its drawer as one padded panel whose first
// child is the row holding the wordmark and the close button, so the row sits that padding in from the corner. The block draws the
// row as a sibling above the body, and Fill reads the root's padding onto the body (drawerPadding), which leaves the row at the screen
// corner. This rule gives the row the root's top and side padding added to its own (chromeRowPadding) and takes the top back from the
// body, so the menu below stays where it was and the row's wordmark and close button sit where the draft's do. The row is the parent
// of the draft's close button, and only a row that is the root's own child is inside the root's padding; any other shape is left to
// the settings Fill wrote. A width where the draft does not draw the drawer reads no padding and is not written.
import { settle } from './apply-chrome-records.mjs';
import { insideOf, isClose } from './apply-chrome-closeicon.mjs';
import { TIER_WIDTHS } from './fill-prop.mjs';

const TIER_OF = { [ TIER_WIDTHS[ 0 ] ]: 'desktop', [ TIER_WIDTHS[ 1 ] ]: 'tablet', [ TIER_WIDTHS[ 2 ] ]: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];

// The draft's row of the drawer: the parent of its close button, when that parent is a child of the drawer root. Its inventory record or null.
function rowOf( inventory, target ) {
	const within = insideOf( inventory, target );
	const close = inventory.find( ( e ) => 'button' === e.tag && within( e ) && isClose( e ) );
	const row = close && inventory.find( ( e ) => e.key === close.parentKey );
	return row && row.parentKey === target.tpl ? row : null;
}

// The row as an aux element to read beside the drawer ({ key, tpl }), or none.
export function drawerRowAux( { target, clientData } ) {
	const row = target.slot ? null : rowOf( clientData?.inventory ?? [], target );
	return row ? [ { key: `${ target.key ?? target.ref }~${ row.key }`, tpl: row.key } ] : [];
}

const padOf = ( read, side ) => {
	const n = Number.parseFloat( read?.styles?.[ `padding-${ side }` ] );
	return Number.isFinite( n ) ? n : null;
};
const px = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;

export function drawerRowInset( { block, saved, target, draft, aux, clientData } ) {
	if ( 'sgs/nav-drawer' !== block || target.slot ) {
		return [];
	}
	const row = rowOf( clientData?.inventory ?? [], target );
	if ( ! row ) {
		return [];
	}
	const rowRead = aux?.[ row.key ] ?? {};
	const rowBox = {};
	const bodyTop = {};
	let held = null;
	for ( const w of TIER_WIDTHS ) {
		const root = SIDES.map( ( s ) => padOf( draft?.[ w ], s ) );
		const own = SIDES.map( ( s ) => padOf( rowRead[ w ], s ) );
		if ( root.includes( null ) || own.includes( null ) || ! ( root[ 0 ] + root[ 1 ] + root[ 3 ] > 0 ) ) {
			continue;
		}
		const next = { top: px( root[ 0 ] + own[ 0 ] ), right: px( root[ 1 ] + own[ 1 ] ), bottom: px( own[ 2 ] ), left: px( root[ 3 ] + own[ 3 ] ) };
		if ( JSON.stringify( next ) !== JSON.stringify( held ) ) {
			rowBox[ TIER_OF[ w ] ] = next;
			bodyTop[ TIER_OF[ w ] ] = { top: '0px' };
			held = next;
		}
	}
	if ( ! held ) {
		return [];
	}
	return [ settle( {
		prop: 'drawerRowInset',
		why: `${ target.tpl } pads its row (${ row.key }) ${ Object.entries( rowBox ).map( ( [ t, b ] ) => `${ t } ${ b.top } ${ b.right } ${ b.left }` ).join( ', ' ) } in from the panel's edge; the block draws the row above the body, so the row takes that top and side padding and the body gives back the top`,
		saved,
		writes: [ { attr: 'chromeRowPadding', value: rowBox, merge: 'deep' }, { attr: 'drawerPadding', value: bodyTop, merge: 'deep' } ],
	} ) ];
}

// The row a draft marks inside a repeated list (Spec 48 FR-48-81). A loop draws one template for every row and fills each row's colour from
// the draft's data (`color: {{ item.mobColor }}`), so the page on show marks its own row with no aria-current, no condition and no selector:
// a drawer's first row, Home, is gold where the other five are white. Fill pairs a block's part with the first row, so the marked
// row's look was read as every row's. A part of a repeated row whose painted look differs from the one value more than half of the rows share
// is read at rest with that shared value, and what the marked row shows instead is the item's `current` look (lib/fill-state.mjs::fillStates),
// in lib/fill-state-read.mjs::readStates' shape. An open row (aria-expanded true beside closed ones) is read at rest the same way and
// writes no `current` look: its open look is its own state. Only a look the block can hold as a mark is taken off its row: a property no
// `current` (or, for an open row, `open`) setting of the block paints on that part is read as the draft draws it (`markedProps`), or a step
// list's coloured first number would be lost with no setting to carry it.
import { declaredValues } from '../../parity/lib/devtools.mjs';
import { paintedProps } from './css-families.mjs';
import { longhands, INHERITED } from './calibrate-props.mjs';
import { LOOSE } from './slot-key.mjs';

// What marks a row: how it is painted, never its size or place.
export const ROW_PAINT = [ 'color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'font-weight', 'text-decoration-line', 'text-decoration-color', 'box-shadow', 'opacity' ];
const MARK = 'data-sgs-odd-row';

// The ROW_PAINT properties a setting of `state` (a css_state: 'current', 'open') paints on the part `slot` of a block (`cal`: its calibration
// record): on the part itself or its ::before/::after, and for an inherited property also on a part above or below it.
export function markedProps( cal, slot, state ) {
	const at = ( s ) => LOOSE( s ).replace( /::[\w-]+$/, '' );
	const own = at( slot );
	const line = ( a, b ) => a.startsWith( `${ b } > ` ) || b.startsWith( `${ a } > ` );
	const settings = Object.values( cal?.settings || {} ).filter( ( s ) => state === s.state );
	return ROW_PAINT.filter( ( p ) => settings.some( ( s ) =>
		paintedProps( s ).flatMap( longhands ).includes( p ) && ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).map( at ).some( ( t ) => t === own || ( INHERITED.includes( p ) && line( t, own ) ) )
	) );
}
const MIN_ROWS = 3;

// In the page: { base, odd, open } for the element `finder` names when it is the one row painted otherwise, its `base` the value the other
// rows share and its `odd` its own, per property of `props` ({ current, open }: those judged for a marked row and for an open one); null otherwise. The rows are the shown siblings of one template element (`data-dc-tpl`) at the
// nearest ancestor-or-self that has `min` of them, each taken at the element's own child path. The element and one row holding every shared value are marked.
export function oddRowOf( [ finder, resolveSrc, props, mark, min ] ) {
	// eslint-disable-next-line no-new-func
	const el = new Function( `return (${ resolveSrc });` )()( finder );
	document.querySelectorAll( `[${ mark }]` ).forEach( ( e ) => e.removeAttribute( mark ) );
	const tpl = el?.getAttribute?.( 'data-dc-tpl' );
	if ( ! tpl ) {
		return null;
	}
	const shown = ( e ) => e.getClientRects().length > 0;
	const path = [];
	let rows = [];
	for ( let anc = el; anc?.parentElement; anc = anc.parentElement ) {
		const row = anc.getAttribute( 'data-dc-tpl' );
		rows = row ? [ ...anc.parentElement.children ].filter( ( p ) => p.getAttribute( 'data-dc-tpl' ) === row && shown( p ) ) : [];
		if ( rows.length >= min ) {
			break;
		}
		path.unshift( [ ...anc.parentElement.children ].indexOf( anc ) );
	}
	const copies = rows.length < min ? [] : rows.map( ( r ) => path.reduce( ( e, i ) => e?.children[ i ], r ) ).filter( ( e ) => e && e.getAttribute( 'data-dc-tpl' ) === tpl );
	if ( copies.length < min || ! copies.includes( el ) ) {
		return null;
	}
	const others = copies.filter( ( e ) => e !== el );
	const look = new Map( copies.map( ( e ) => [ e, getComputedStyle( e ) ] ) );
	const at = ( e, p ) => look.get( e ).getPropertyValue( p ).trim();
	const base = {};
	const odd = {};
	// A colour no edge or line draws is the text colour's echo (currentColor), never a mark of its own.
	const drawn = ( e, p ) => {
		const side = p.match( /^border-(\w+)-color$/ )?.[ 1 ];
		return side ? 0 < parseFloat( at( e, `border-${ side }-width` ) ) : 'text-decoration-color' !== p || 'none' !== at( e, 'text-decoration-line' );
	};
	const isOpen = ( e ) => !! e.closest( '[aria-expanded="true"]' ) || !! e.querySelector( '[aria-expanded="true"]' );
	const open = isOpen( el ) && others.some( ( e ) => ! isOpen( e ) );
	for ( const p of props[ open ? 'open' : 'current' ].filter( ( x ) => copies.some( ( e ) => drawn( e, x ) ) ) ) {
		const shared = others.map( ( e ) => at( e, p ) ).find( ( v, i, all ) => all.filter( ( x ) => x === v ).length * 2 > copies.length );
		if ( undefined !== shared && shared !== at( el, p ) && ! others.some( ( e ) => at( e, p ) === at( el, p ) ) ) {
			base[ p ] = shared;
			odd[ p ] = at( el, p );
		}
	}
	const peer = Object.keys( base ).length ? others.find( ( e ) => Object.entries( base ).every( ( [ p, v ] ) => at( e, p ) === v ) ) : null;
	if ( ! peer ) {
		return null;
	}
	el.setAttribute( mark, 'odd' );
	peer.setAttribute( mark, 'base' );
	return { base, odd, open };
}

// Reads the marked rows at the width the page is set to, before its states are read: each part's resting snapshot (`widths`) and declared values
// (`declared`) take the shared look. Returns { looks: { [jobId]: [look] }, rows: [ { id, base, odd, open } ], rest }: `rest` is the declared read as
// the page draws it, the marked row's own values in it, which a state entered on that row is compared with. A block's root is never a row of its own block, and a target read in a state (`job.state`: an open item's content) keeps the look it shows. held( job, state ): markedProps for the job's part.
export async function settleOddRows( { page, cdp, jobs, widths, declared, resolveSrc, held } ) {
	const out = { looks: {}, rows: [], rest: { ...declared } };
	for ( const job of jobs ) {
		const snap = widths[ job.id ];
		if ( job.root || job.reveal || job.state || ! snap || snap.missing ) {
			continue;
		}
		const props = { current: held( job, 'current' ) };
		props.open = [ ...new Set( [ ...props.current, ...held( job, 'open' ) ] ) ];
		const row = props.open.length ? await page.evaluate( oddRowOf, [ job.finder, resolveSrc, props, MARK, MIN_ROWS ] ) : null;
		if ( ! row ) {
			continue;
		}
		const peer = await declaredValues( cdp, `[${ MARK }="base"]`, resolveSrc, null, { tokens: true } ).catch( () => null );
		const own = declared[ job.id ];
		out.rest[ job.id ] = own && { ...own };
		for ( const [ p, v ] of Object.entries( row.base ) ) {
			// An element with no words of its own reads the colour most of its words show (lib/fill-read-collect.mjs): the row's only where they inherit it.
			if ( 'color' === p ) {
				snap.ownColour = v;
			}
			if ( snap.styles && p in snap.styles && ( 'color' !== p || snap.textLines || snap.styles.color === row.odd.color ) ) {
				snap.styles[ p ] = v;
			}
			if ( own && peer ) {
				undefined === peer[ p ] ? delete own[ p ] : own[ p ] = peer[ p ];
			}
		}
		out.rows.push( { id: job.id, ...row } );
		if ( ! row.open ) {
			( out.looks[ job.id ] ??= [] ).push( { states: [ 'current' ], family: 'aria', selector: 'the one row of its list painted otherwise', tokens: [ '[aria-current]' ], declared: { ...row.odd }, rendered: { ...row.odd }, read: 'entered' } );
		}
	}
	return out;
}

// Where a draft element is shown, and its value per width. A decision about what a part is, or whether it can be written at all, is
// taken at the widest width the element is shown at, never at 1440 alone (a phone-only bar, a tablet-only button).

export const READ_WIDTHS = [ 1440, 768, 375 ];

// The widest read width an element renders at, else null. `e.visible` is the skeleton inventory's { width: boolean }.
export const shownWidth = ( e ) => READ_WIDTHS.find( ( w ) => e?.visible?.[ w ] ) ?? null;

// The value of a per-width record at the widest width that holds one.
export const widestRead = ( byWidth ) => byWidth?.[ READ_WIDTHS.find( ( w ) => undefined !== byWidth?.[ w ] ) ];

// The width a decision about an inventory element is judged at: the widest it is shown at (1440 where the read holds no `visible`).
export const judgedWidth = ( e ) => shownWidth( e ) ?? READ_WIDTHS[ 0 ];

// A part's read copies ({ width: [ { box? } ] }) are shown at a width where one of them is drawn there: the widest such width, and
// that width's copies. Where none is drawn anywhere, 1440 and whatever it holds.
const drawnCopy = ( copy ) => ! copy?.box || ( copy.box.w > 0 && copy.box.h > 0 );
export const copiesWidth = ( byWidth ) => READ_WIDTHS.find( ( w ) => ( byWidth?.[ w ] || [] ).some( drawnCopy ) ) ?? READ_WIDTHS[ 0 ];
export const judgedCopies = ( byWidth ) => byWidth?.[ copiesWidth( byWidth ) ] || [];

// The width a stamped element of a computed read ({ widths: { width: { id: { styles } } } }) is judged at: the widest it is not
// `display: none` at.
export const readWidth = ( reads, id ) => READ_WIDTHS.find( ( w ) => {
	const at = reads?.widths?.[ w ]?.[ id ];
	return at && 'none' !== at.styles?.display;
} ) ?? READ_WIDTHS[ 0 ];

// The width a paired part ({ width: facts }) is judged at, both sides: the widest read width the draft draws its box at, else 1440.
// Its state reads are taken there and nowhere else.
export const partWidth = ( byWidth ) => READ_WIDTHS.find( ( w ) => byWidth?.[ w ] && drawnCopy( byWidth[ w ] ) ) ?? READ_WIDTHS[ 0 ];

// One part's facts in a surface's per-width reads ({ width: { facts: { key } } }) as { width: facts }, and those at the width
// the part is judged at.
export const partReads = ( reads, key ) => Object.fromEntries( READ_WIDTHS.map( ( w ) => [ w, reads?.[ w ]?.facts?.[ key ] ] ) );
export const judgedFacts = ( reads, key ) => partReads( reads, key )[ partWidth( partReads( reads, key ) ) ];

// The draft draws the part at no read width (a part with no box in any read included).
export const drawnNowhere = ( byWidth ) => ! READ_WIDTHS.some( ( w ) => byWidth?.[ w ] && drawnCopy( byWidth[ w ] ) );

// The draft widths are read side by side, so a part's width is known once each has read it: `read( width, facts, keys )` reports one
// draft read, `widths( keys )` resolves to { key: judged width } when every width in `widths` has reported them. A key outside
// `keys` is judged at 1440; `fail( error )` releases every wait when a draft read cannot finish.
export function widthGate( widths, keys ) {
	const slots = new Map( keys.map( ( key ) => {
		const slot = { facts: {}, left: new Set( widths.map( Number ) ) };
		slot.judged = new Promise( ( resolve, reject ) => Object.assign( slot, { resolve, reject } ) );
		slot.judged.catch( () => {} );
		return [ key, slot ];
	} ) );
	return {
		read( width, facts, list ) {
			for ( const [ key, slot ] of list.filter( ( k ) => slots.has( k ) ).map( ( k ) => [ k, slots.get( k ) ] ) ) {
				slot.facts[ width ] = facts[ key ];
				slot.left.delete( Number( width ) );
				slot.left.size || slot.resolve( partWidth( slot.facts ) );
			}
		},
		widths: async ( list ) => Object.fromEntries( await Promise.all( list.map( async ( key ) => [ key, slots.has( key ) ? await slots.get( key ).judged : READ_WIDTHS[ 0 ] ] ) ) ),
		fail: ( error ) => slots.forEach( ( slot ) => slot.reject( error ) ),
	};
}

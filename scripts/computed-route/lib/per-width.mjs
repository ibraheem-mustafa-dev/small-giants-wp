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

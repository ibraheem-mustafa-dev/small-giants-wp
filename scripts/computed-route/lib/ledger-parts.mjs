// The clone difference ledger's pairs inside a block that draws a whole draft region (WooCommerce's checkout, the account, the buy
// box): no skeleton node stands for one element there, so lib/ledger-pairs.mjs::ledgerTargets has no pair for it. Fill's part reader
// located each part's element in the draft and recorded which one (`located[part][width][i].at`) and where the block draws the part
// (`liveSelectors`), in the Fill run's part-look/report.json. Each located element becomes a target like any other: the ith element
// of a part is compared with the ith shown element of the part's selector. The target's slot is the part's name, the name Fill's own
// rows carry, so a difference finds the row that lost it.
// Pure functions: no browser, no site, no file reads.

// report: the Fill run's part-look report (or null); targets: ledgerTargets' list; keys: the inventory's element keys.
// Returns { targets, unselected: [ part ], unrecorded } where `unselected` names the located parts with no live selector and
// `unrecorded` counts the located elements the report does not name the draft element of (a report written before it did).
export function partTargets( { report, targets, keys } ) {
	const out = [];
	const unselected = new Set();
	let unrecorded = 0;
	const known = new Set( keys );
	const named = new Set( targets.map( ( t ) => t.draftKey ).filter( Boolean ) );
	for ( const r of Object.values( report?.surfaces || {} ) ) {
		const root = targets.find( ( t ) => '' === t.slot && t.block === r.block );
		if ( ! root ) {
			continue;
		}
		for ( const [ part, byWidth ] of Object.entries( r.located || {} ) ) {
			// The width that shows most of the part's elements names them.
			const list = Object.values( byWidth ).reduce( ( a, b ) => ( b.length > a.length ? b : a ), [] );
			const selector = r.liveSelectors?.[ part ];
			if ( list.length && ! selector ) {
				unselected.add( part );
				continue;
			}
			list.forEach( ( inst, i ) => {
				if ( 'string' !== typeof inst.at ) {
					unrecorded += 1;
					return;
				}
				const draftKey = inst.at;
				// Two parts one live selector finds in one draft element are one pair; an element a node or slot names is already paired.
				if ( ! known.has( draftKey ) || named.has( draftKey ) || out.some( ( t ) => t.draftKey === draftKey && t.liveSlot === selector ) ) {
					return;
				}
				out.push( { repeated: list.length > 1, id: `${ root.index }:${ part }${ i ? `#${ i }` : '' }`, index: root.index, ref: root.ref, block: root.block, slot: part, parent: root.index, top: false, draftFinder: { tpl: draftKey }, scope: null, draftKey, liveRoot: root.liveRoot, liveSlot: selector, liveNth: i } );
			} );
		}
	}
	return { targets: out, unselected: [ ...unselected ], unrecorded };
}

// Whether a repeated part's ith pair says nothing about `key`: the ith field of the draft's form and the ith of WooCommerce's can be other
// fields, so their words, kind of element, width and place are the form's order, not a look. A pair holding the same words is the same
// field, and only its place is the form's order.
const ORDER_KEYS = new Set( [ 'text', 'text presence', 'tag', 'w', 'x', 'y', 'width' ] );
export function isFormOrder( target, key, draftText, liveText ) {
	const same = !! String( draftText || '' ).trim() && String( draftText ).trim() === String( liveText || '' ).trim();
	return !! target.repeated && ORDER_KEYS.has( key ) && ( ! same || [ 'x', 'y' ].includes( key ) );
}

// One draft element can be several parts (a field's label element is the label, the field's wrapper and the step's row), each drawn by its
// own live element. A look any of them draws as the draft does is drawn; one none of them does is one difference, on the part a record of
// Fill names it for (`named( row )`), else the first. rows: one width's raw rows; shown: Map draft key -> the target ids compared at that
// width. Rows of other targets pass through. Returns { rows, folded }.
export function oneRowPerPartLook( rows, shown, named = () => false ) {
	const groups = new Map();
	for ( const r of rows ) {
		const ids = shown.get( r.draftKey );
		if ( ids?.has( r.id ) ) {
			const g = JSON.stringify( [ r.draftKey, r.width, r.key, r.pseudo ?? null, r.state ?? null ] );
			( groups.get( g ) || groups.set( g, [] ).get( g ) ).push( r );
		}
	}
	const keep = new Set();
	for ( const list of groups.values() ) {
		if ( list.length === shown.get( list[ 0 ].draftKey ).size ) {
			keep.add( list.find( named ) ?? list[ 0 ] );
		}
	}
	const out = rows.filter( ( r ) => ! shown.get( r.draftKey )?.has( r.id ) || keep.has( r ) );
	return { rows: out, folded: rows.length - out.length };
}

// The stage of a part's draft element the live page shows no element for. `drawn`: how many of the part the block shows. A further
// one of a part the block does draw (a second basket line, a third delivery choice) is the content the two pages hold.
export function partMissing( target, drawn ) {
	const at = { selector: `${ target.liveRoot } ${ target.liveSlot }` };
	return drawn
		? { stage: 'content', proof: { record: 'live page', why: `the block draws ${ drawn } of the part ${ target.slot } and the draft shows more: how many there are is the page's content`, live: at } }
		: { stage: 'block-render', proof: { record: 'live page', why: `the block shows no element of the part ${ target.slot } on this page`, live: at } };
}

// The presence row of a part or slot the live page draws and the draft read found no element for, as a finder gap: the draft's own element may well be there
// (a burger's three bars, an icon's drawing), and the ledger has no finder that names it, so "missing" would say what it did not establish. Any other row,
// and a row of a root target (whose finder is the node's own draft reference), passes through. `target`: a ledgerTargets or partTargets entry.
export const FINDER_GAP = 'not located (no finder names this part in the draft: a finder gap, not a missing element)';
export function finderGap( target, diff ) {
	const named = undefined !== target?.liveNth || !! target?.slot;
	return named && 'presence' === diff.kind && 'element' === diff.key && 'missing' === diff.draft && 'present' === diff.live ? { ...diff, draft: FINDER_GAP } : diff;
}


// A rule written on one part of a loop (Spec 48 FR-48-50, FR-48-14). The skeleton reads a loop's look from its representative, the
// first copy, so a part of it is named by its position (`.x__item:nth-of-type(1)`), and a selector built from that path styles the
// first copy alone. Where the draft draws every copy alike, the rule belongs on every copy's class (`.x__item`): this is the one
// place that decides it, for every writer of selector rules (the width ladder's scoped @media rules, the residual CSS
// writer's rules).
//
// A part is written on its class when all of these hold:
//   - its path counts exactly one position (`:nth-of-type(n)`: one loop level; nested positions keep their own paths);
//   - the draft element behind it is one body of a `sc-for` loop, from the fact record's membership (lib/loop-body.mjs::loopKeyOf),
//     never from the words or the number of copies;
//   - the draft gives the property the same value in every copy at each width (lib/loop-body.mjs::staticAtEachWidth);
//   - the block draws the part on every copy: for a rule that repeats a setting's paint (`paint: 'setting'`, the width ladder) a
//     setting of the block paints the property on the part and its calibration reaches more than one position of the part (its
//     slots); for a rule no setting holds (`paint: 'part'`, the residual writer) the block's calibrated paths hold more than one
//     position of the part (drawsEveryCopy), or the node is in a replacing paint state and the part is one the state draws.
// Otherwise the path is returned as it is. Nothing here names a block, a part or a class.
//
// `alikeSlot` is the second way to the class, for copies the draft writes out one by one (a menu's rows, a list's items): a position in
// a path counts the sample content the site look draws the block with, which is not the site's own rows, so a rule on it can miss.
import fs from 'node:fs';
import { LOOSE } from './resolve.mjs';
import { candidates } from './db.mjs';
import { loopKeyOf, staticAtEachWidth } from './loop-body.mjs';
import { tplKey } from './fill-width-gate.mjs';
import { knownPaths } from './fill-prop.mjs';

const STEP = /:nth-of-type\(\d+\)/g;
// Blocks that draw their entries from a loop themselves (`rules.itemFieldSlots`: a post grid's cards, a timeline's entries): every
// entry carries the same classes, though the site look may hold one sample entry only.
const DRAWS_ENTRIES = new Set( JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).rules.itemFieldSlots.blocks.map( ( b ) => b.block ) );
// The positional steps of a path: a path with one is a part of one loop level; nested positions are left to their own paths.
const stepsIn = ( slot ) => String( slot ?? '' ).match( STEP )?.length ?? 0;

// The positions of the part each candidate setting of the property is calibrated to reach, one list per setting.
const reached = ( cal, db, block, prop, state, slot ) => {
	const loose = LOOSE( slot );
	return candidates( db, block, prop, state ).map( ( r ) => {
		const c = cal?.settings?.[ r.attr_name ];
		return [ ...( c?.slots || ( undefined !== c?.slot ? [ c.slot ] : [] ) ) ].filter( ( p ) => 'string' === typeof p && LOOSE( p ) === loose );
	} );
};

// Whether a calibrated setting of the block reaches the part on more than one copy. cal: the block's calibration.
export function paintsEveryCopy( cal, db, block, prop, state, slot ) {
	return reached( cal, db, block, prop, state, slot ).some( ( slots ) => new Set( slots ).size > 1 && slots.includes( slot ) );
}

// Whether any calibrated setting of the block reaches the part at all. Where none does, a rule holds it alone, and the positions
// the block draws the part at (drawsEveryCopy) say whether it has copies.
export function paintsPart( cal, db, block, prop, state, slot ) {
	return reached( cal, db, block, prop, state, slot ).some( ( slots ) => slots.length > 0 );
}

// Whether the block draws the part at more than one position: its calibrated paths (elements, and the slots and reaches of its
// settings) hold the part, in the position `slot` names and in another. cal: the block's calibration.
export function drawsEveryCopy( cal, slot ) {
	const loose = LOOSE( slot );
	const here = new Set( knownPaths( cal ).filter( ( p ) => 'string' === typeof p && LOOSE( p ) === loose ) );
	return ( here.size > 1 || drawsFormOfKind( cal, slot ) ) && here.has( slot );
}

// A node in a way of drawing that replaces the default's parts (the drawer menu's disclosure rows, `parentRowAction: toggle`) draws that
// form's parts on every row of that kind: the look's sample holds one such row, so the part is known at one position, and the block
// prints it on each row the node draws in that form. cal: the node's view of the look (lib/paint-state.mjs::calibrationForNode).
function drawsFormOfKind( cal, slot ) {
	return Boolean( cal?.paintState && cal.paintStates?.[ cal.paintState ]?.replaces && Object.hasOwn( cal.elements || {}, slot ) );
}

// The path a selector rule for `prop` on `slot` is written at: the part's class on every copy when it is a loop copy that
// every copy shares (see above), else `slot` unchanged. target: the measured element ({ slot, finder }); facts: the fact record
// (null: nothing is proved, the path stays); rootComponent: the draft's root component name (lib/fact-key.mjs::templateKeyOf);
// paint: 'setting' (default) or 'part', as above.
export function copyClassSlot( { slot, target, prop, state = null, rec, cal, db, facts, rootComponent = null, paint = 'setting' } ) {
	if ( ! facts || 1 !== stepsIn( slot ) ) {
		return slot;
	}
	const key = target?.finder ? tplKey( target.finder, rootComponent ) : null;
	if ( ! key || ! loopKeyOf( facts, key ) || ! staticAtEachWidth( facts, key, prop, state ) || ! ( 'part' === paint ? DRAWS_ENTRIES.has( rec.name ) || drawsEveryCopy( cal, slot ) : paintsEveryCopy( cal, db, rec.name, prop, state, slot ) ) ) {
		return slot;
	}
	return slot.replace( STEP, '' );
}

// The path a resting rule for `prop` on `slot` is written at when the draft draws two or more copies of the part, each its own element,
// and every one reads the same value at every width it is drawn at: the part's class, so the rule holds whichever rows the site has.
// Copies that read different values, a part read once and nested positions keep `slot`. targets: the node's measured elements.
export function alikeSlot( { slot, prop, targets, reads, widths } ) {
	if ( 1 !== stepsIn( slot ) ) {
		return slot;
	}
	const loose = LOOSE( slot );
	const copies = ( targets || [] ).filter( ( t ) => LOOSE( t.slot ) === loose && 1 === stepsIn( t.slot ) );
	const values = ( w ) => copies.map( ( t ) => reads.widths?.[ w ]?.[ t.id ] ).filter( ( at ) => at && ! at.missing ).map( ( at ) => at.styles?.[ prop ] );
	const alike = widths.every( ( w ) => values( w ).length === copies.length && values( w ).every( ( v ) => undefined !== v && v === values( w )[ 0 ] ) );
	return new Set( copies.map( ( t ) => t.slot ) ).size > 1 && widths.length && alike ? slot.replace( STEP, '' ) : slot;
}

// A value held only by the block's own default, where the draft steps to another value further up (Spec 48 FR-48-50).
// Fill has the default at the read widths only, so a default that changes between the read width and the draft's step
// (a button that fills the row under 600px, the draft's under 768px) reads as equal and is held by nothing above its own
// change. For each settled `equal` row resting on the calibrated default, the default is measured at the read width and
// just below the draft's next step (the step snapped to its tier, lib/fill-width-gate.mjs::snapThreshold); where the two
// differ, the default does not show the draft's value up to the step, and that value is written for the draft's own range:
// a tier-shaped setting that paints the element where the range is the whole mobile tier, else a scoped `sgsCustomCss`
// @media rule (the width ladder's rungs 2 and 4, lib/fill-width-ladder.mjs).
import { rowTarget, TIER_OF } from './fill-regap.mjs';
import { widthMap } from './fill-row-widths.mjs';
import { mediaRule, scopedCssPuts, snapThreshold } from './fill-width-gate.mjs';
import { safeCss, holdsValue, paints } from './fill-width-ladder.mjs';
import { ownElementSetting, isBoxRow, isBorderObject } from './resolve.mjs';
import { candidates, siblings } from './db.mjs';
import { setAttr } from './tree.mjs';
import { keyOfSlot } from './slot-key.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { copyClassSlot } from './fill-loop-copy.mjs';
import { onRootClass, scopedSelector } from './fill-scoped-selector.mjs';
import { defaultsAt } from './setting-record.mjs';

const MOBILE_END = 768;
const onDefault = ( row, w ) => 'calibrated-default' === ( 'object' === typeof row.baseline ? row.baseline?.[ w ] : row.baseline );

// The settled rows the default alone holds up to a step: one per row and range, { row, w, lo, at, value }.
export function heldUpToStep( settled, steps ) {
	const out = [];
	for ( const row of settled ) {
		if ( 'equal' !== row.reason || row.state ) {
			continue;
		}
		const cuts = steps.filter( ( s ) => s.node === row.node && s.slot === ( row.slot ?? '' ) && s.prop === row.property )
			.map( ( s ) => snapThreshold( s.at )?.tier ?? s.at ).sort( ( a, b ) => a - b );
		const map = widthMap( row );
		for ( const w of ( row.widths || [] ).map( Number ).filter( ( x ) => onDefault( row, x ) ) ) {
			const at = cuts.find( ( c ) => c > w );
			const value = map ? map[ w ] : row.value;
			const lo = [ 0, ...cuts.filter( ( c ) => c <= w ) ].at( -1 );
			// Two read widths under one step share a range; the higher one is nearer the step and replaces the lower.
			const same = out.findIndex( ( x ) => x.row === row && x.at === at );
			if ( undefined !== at && at - 1 > w && undefined !== value ) {
				same < 0 ? out.push( { row, w, lo, at, value } ) : ( out[ same ] = { row, w, lo, at, value } );
			}
		}
	}
	return out;
}

// Returns { writes, notes }. `steps`: lib/fill-values.mjs::sweepSteps, labelled { node, slot }. `measure` stands in for
// lib/setting-record.mjs::defaultsAt (tests).
export function belowStepWrites( { nodes, flat, refOf, db, settled, steps, client, calFor = () => null, facts = null, rootComponent = null, measure = defaultsAt } ) {
	const out = { writes: [], notes: [] };
	const held = heldUpToStep( settled, steps );
	const widthsOf = new Map();
	held.forEach( ( h ) => widthsOf.set( h.row.block, new Set( [ ...( widthsOf.get( h.row.block ) || [] ), h.w, h.at - 1 ] ) ) );
	const looks = new Map( [ ...widthsOf ].map( ( [ block, widths ] ) => [ block, measure( block, client, [ ...widths ].sort( ( a, b ) => a - b ) ) ] ) );
	looks.forEach( ( look ) => look.missing && out.notes.push( `${ look.missing }; a value held by the default there stands unchecked` ) );
	for ( const { row, w, lo, at, value } of held ) {
		const hit = rowTarget( { nodes, flat, refOf }, row );
		const elements = looks.get( row.block ).elements;
		const key = keyOfSlot( elements, row.slot ?? '' );
		const paintAt = ( x ) => ( undefined === key ? undefined : elements[ key ]?.[ x ]?.[ row.property ] );
		const [ here, below ] = [ paintAt( w ), paintAt( at - 1 ) ];
		if ( ! hit || undefined === here || undefined === below || sameCanonical( row.property, here, below ) ) {
			continue;
		}
		const { rec } = hit;
		const node = flat[ rec.index ];
		const slot = row.slot ?? '';
		const cal = calFor( rec.name, rec );
		const why = `${ row.node } ${ rec.name }${ slot ? ` (${ slot })` : '' } ${ row.property }: the block's default is ${ here } at ${ w } and ${ below } at ${ at - 1 }, below the draft's step at ${ at }; the draft's ${ value } is written for ${ lo }-${ at - 1 }px`;
		const put = ( x, label = {} ) => {
			const res = setAttr( node, x );
			out.writes.push( { node: row.node, index: rec.index, block: rec.name, slot: '', ...( slot ? { readSlot: slot } : {} ), prop: row.property, ...label, attr: x.attr, ...res, widths: ( row.widths || [] ).map( Number ).filter( ( x2 ) => x2 >= lo && x2 < at ), how: 'width-gate' } );
		};
		// The mobile tier's own setting covers the range exactly; any other range is a rule.
		const tiered = 0 === lo && MOBILE_END === at ? ownElementSetting( db, rec.name, candidates( db, rec.name, row.property, null )
			.filter( ( r ) => [ 'tier_object', 'flat_sibling' ].includes( r.tier_shape ) && ! isBoxRow( r, cal?.settings?.[ r.attr_name ] ) && ! isBorderObject( r ) && paints( cal, r.attr_name.replace( /(Tablet|Mobile)$/, '' ), slot ) ) )[ 0 ] : null;
		const tier = TIER_OF[ 375 ];
		const attr = 'flat_sibling' === tiered?.tier_shape ? siblings( db, rec.name, tiered.attr_name ).find( ( s ) => s.css_tier === tier )?.attr_name : tiered?.attr_name;
		const after = 'flat_sibling' === tiered?.tier_shape ? value : { [ tier ]: value };
		if ( attr && holdsValue( db, rec.name, attr, after ) ) {
			put( { attr, value: after, merge: 'flat_sibling' === tiered.tier_shape ? 'replace' : 'deep' } );
			out.notes.push( why );
			continue;
		}
		const cssSlot = copyClassSlot( { slot, target: hit.target, prop: row.property, rec, cal, db, facts, rootComponent } );
		if ( ! safeCss( row.property, cssSlot, [ String( value ) ] ) ) {
			out.notes.push( `${ why.split( '; ' )[ 0 ] }; it cannot be written as safe CSS` );
			continue;
		}
		const css = onRootClass( mediaRule( [ lo, at ], `${ scopedSelector( cssSlot, '', { block: rec.name, cal } ) } { ${ row.property }: ${ value }; }` ), rec.name );
		for ( const p of scopedCssPuts( node, { css, index: rec.index, why: `default below the step (${ row.property })`, label: `${ row.property } below ${ at }px` } ) ) {
			put( { attr: p.attr, value: p.value }, { prop: p.prop, covers: row.property } );
		}
		out.notes.push( why );
	}
	return out;
}

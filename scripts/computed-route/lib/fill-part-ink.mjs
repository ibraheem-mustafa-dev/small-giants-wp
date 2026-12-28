// The draft colour of a box of words no calibrated element stands for (Spec 48 FR-48-109): rules.choiceFlow.ink names each by
// the class the block prints. One with a `setting` saves the colour there; one without takes it on that class in the block's
// Custom CSS. A box whose colour differs at tablet or phone width takes that width's own rule.
import fs from 'node:fs';
import { setAttr } from './tree.mjs';
import { snapColour } from './normalise.mjs';
import { tokenised } from './fill-residual-css.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';
import { answer } from './fill-regap.mjs';

export const PASS_PART_INK = 'part-ink';

const RULES = new URL( '../data/skeleton-decisions.json', import.meta.url );
const inkRules = () => JSON.parse( fs.readFileSync( RULES, 'utf8' ) ).rules?.choiceFlow?.ink;

export function partInkWrites( { ink = inkRules(), nodes, flat, refOf, reads, unmapped, snapshot, declares } ) {
	const out = { writes: [], unmapped, answered: [] };
	const rules = Object.values( ink ?? {} );
	const widths = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		for ( const target of rec.targets.filter( ( t ) => ! t.state ) ) {
			const rule = rules.find( ( r ) => r.slot === target.slot );
			const attr = rule?.setting ?? 'sgsCustomCss';
			if ( ! rule || ! declares( rec.name, attr ) ) {
				continue;
			}
			const seen = widths.map( ( w ) => ( { w, colour: reads.widths[ w ]?.[ target.id ]?.missing ? null : reads.widths[ w ]?.[ target.id ]?.styles?.color } ) ).filter( ( s ) => s.colour );
			if ( ! seen.length ) {
				continue;
			}
			const base = seen[ 0 ].colour;
			const write = ( put, note ) => {
				const set = setAttr( node, put );
				out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: target.slot, prop: 'color', attr: put.attr, before: set.before, after: set.after, widths, how: PASS_PART_INK, note } );
			};
			if ( rule.setting ) {
				const hit = snapshot ? snapColour( base, snapshot ) : null;
				write( { attr, value: hit?.value ?? base }, `the draft's ${ base }` );
			} else {
				const paint = ( colour ) => `& ${ target.slot }{color:${ tokenised( 'color', colour, snapshot ).value };}`;
				const narrower = [ [ 'tablet', 768 ], [ 'mobile', 375 ] ].map( ( [ tier, w ] ) => [ tier, seen.find( ( s ) => s.w === w )?.colour ] ).filter( ( [ , c ] ) => c && c !== base );
				const css = [ paint( base ), ...narrower.map( ( [ tier, c ] ) => mediaRule( TIER_RANGES[ tier ], paint( c ) ) ) ].join( ' ' );
				for ( const put of scopedCssPuts( node, { css, label: `${ target.slot }: the draft's colour of these words`, index: rec.index, why: PASS_PART_INK } ) ) {
					write( { attr: put.attr, value: put.value, merge: 'replace' }, put.prop );
				}
			}
			const done = ( u ) => u.node === refOf( node ) && u.slot === target.slot && '(element)' === u.property;
			out.answered.push( ...out.unmapped.filter( done ).map( ( u ) => ( { ...answer( u, widths ), settledDetail: `lib/fill-part-ink.mjs saved its colour (was: ${ u.reason })` } ) ) );
			out.unmapped = out.unmapped.filter( ( u ) => ! done( u ) );
		}
	}
	return out;
}

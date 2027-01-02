// The residual Custom CSS writer and a size held as the block's own (lib/fill-residual-css.mjs): the block's size was measured in
// the block's own box, so where the same run sizes a box holding the element, the draft's size is written. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const real = JSON.parse( readFileSync( new URL( './fixtures/resized-box/badge-symbol.json', import.meta.url ), 'utf8' ) );
const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const blocks = [ 'sgs/trust-bar', 'sgs/card' ];
const db = openDb( fixtureDb( { blocks: blocks.map( ( slug ) => ( { slug, title: slug, category: 'sgs', type: 'dynamic' } ) ), block_attributes: blocks.flatMap( ext ) } ) );
const W = [ 375, 768, 1440 ];
// The block's calibration as measured: a setting sizes the box, none sizes anything inside it, and the symbol draws at 20px.
const calFor = () => ( { settings: { iconCircleSize: { slot: real.writes[ 0 ].slot, slots: [ real.writes[ 0 ].slot ], property: 'width', state: null, reachedAt: W, effects: [] } },
	elements: { [ real.rows[ 0 ].slot ]: Object.fromEntries( W.map( ( w ) => [ w, { width: '20px', height: '20px' } ] ) ) } } );

// One block whose root is read and the run's writes and held rows. A real run reads one copy of a part the block draws from its
// own list (`copies` [1]: the first badge's symbol); a draft written copy by copy reads each on its own element.
function run( { block, node, slot, writes, rows }, { copies = [ 1 ], sizes = () => '20px' } = {} ) {
	const flat = [ { name: block, attributes: {}, ref: node } ];
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets: copies.map( ( n ) => ( { id: `t${ n }`, index: 0, slot: slot.replace( ':nth-of-type(1)', `:nth-of-type(${ n })` ), finder: `a${ n }` } ) ) } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( nodes[ 0 ].targets.map( ( t ) => [ t.id, { rect: { x: 0, y: 0, w: 20, h: 20 }, styles: { display: 'block', width: sizes( t.slot ), height: sizes( t.slot ) }, layoutDisplay: 'block' } ] ) ) ] ) );
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: rows,
		// The run's writes, moved onto the one node of this tree (index 0).
		writes: writes.map( ( w ) => ( { ...w, index: w.index === real.writes[ 0 ].index ? 0 : w.index } ) ), calFor, scope: 'home', date: '2027-01-02' } );
	return { css: flat[ 0 ].attributes.sgsCustomCss ?? '', out };
}
const reported = () => ( { block: 'sgs/trust-bar', node: real.rows[ 0 ].node, slot: real.rows[ 0 ].slot, writes: real.writes, rows: real.rows } );

test( 'MUST FAIL WITHOUT THE RULE: a size held as the default is written where this run resizes the box holding the element', () => {
	const { css, out } = run( reported() );
	// On the class: the circle is sized by a setting, so every badge's symbol sits in a resized circle.
	assert.match( css, /\.sgs-trust-bar__badge > \.sgs-trust-bar__circle > svg \{[^}]*width: 20px;[^}]*height: 20px/ );
	assert.doesNotMatch( css, /nth-of-type/ );
	assert.equal( out.unmapped.length, 0 );
} );

test( 'an invented draft: six copies read and alike take one rule on the class, and copies that differ are not written as one', () => {
	const copies = [ 1, 2, 3, 4, 5, 6 ];
	assert.match( run( reported(), { copies } ).css, /\.sgs-trust-bar__badge > \.sgs-trust-bar__circle > svg \{[^}]*width: 20px/ );
	const differ = run( reported(), { copies, sizes: ( slot ) => ( /nth-of-type\(1\)/.test( slot ) ? '20px' : '26px' ) } );
	assert.doesNotMatch( differ.css, /\.sgs-trust-bar__badge > /, 'the first copy’s size never goes on every copy while the others read differently' );
} );

test( 'the opposite: with no size written on a holding box, the held size stays the block default', () => {
	// The same rows beside a write that sizes no box holding the symbol: the badge's gap, and a size on a sibling.
	for ( const writes of [ [ { ...real.writes[ 0 ], prop: 'gap' } ], [ { ...real.writes[ 0 ], slot: '.sgs-trust-bar__label' } ], [ { ...real.writes[ 0 ], index: 99 } ] ] ) {
		const at = reported();
		const { css } = run( { ...at, writes, rows: at.rows } );
		assert.equal( css, '' );
	}
} );

test( 'an invented block: a height written two levels up frees the held height below it, and a sibling combinator does not', () => {
	const row = ( slot ) => ( { ...real.rows[ 1 ], block: 'sgs/card', node: 'n7', slot, value: '34px' } );
	const writes = [ { ...real.writes[ 0 ], node: 'n7', block: 'sgs/card', prop: 'height', slot: '.c__disc' } ];
	const deep = run( { block: 'sgs/card', node: 'n7', slot: '.c__disc .c__ring img', writes, rows: [ row( '.c__disc .c__ring img' ) ] } );
	assert.match( deep.css, /height: 34px/ );
	for ( const slot of [ '.c__disc + .c__glyph', '.c__disc ~ .c__glyph', '.c__disc-note svg' ] ) {
		assert.equal( run( { block: 'sgs/card', node: 'n7', slot, writes, rows: [ row( slot ) ] } ).css, '' );
	}
} );

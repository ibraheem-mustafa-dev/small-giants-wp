// runningLineWrites (lib/fill-running-line.mjs): a draft line of running words that the block prints as a wrapping row.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runningLineWrites, wrapsAsRow } from '../lib/fill-running-line.mjs';

const PART = '.sgs-card__footer';
const SHEET = () => [ { selectors: [ '.sgs-card__footer--review' ], body: ' display: flex; flex-wrap: wrap; ' } ];
const run = ( { styles = {}, directText = true, piece = 'inline', sheet = SHEET } = {} ) => {
	const flat = [ { name: 'sgs/card', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/card', targets: [ { id: 'p', slot: PART, finder: 'line' }, { id: 'n', slot: `${ PART } > .sgs-card__name`, finder: 'name' }, { id: 'd', slot: `${ PART } > .sgs-card__date`, finder: 'line' } ] } ];
	const reads = { widths: { 1440: { p: { directText, styles: { display: 'block', 'line-height': 'normal', ...styles } }, n: { styles: { display: piece } }, d: { styles: { display: 'block' } } } } };
	runningLineWrites( { nodes, flat, refOf: () => 'cr-ref-x-0', reads, sheet, declares: () => true } );
	return flat[ 0 ].attributes.sgsCustomCss || '';
};

test( 'a running line the block prints as a wrapping row goes back to running text', () => {
	const css = run();
	assert.match( css, /& \.sgs-card__footer\{display:block !important;line-height:normal !important;\}/ );
	assert.match( css, />\*\+\*::before\{content:" ";\}/ );
} );

test( 'a draft row, a part with no words of its own, a boxed piece and a block that does not wrap are left alone', () => {
	assert.equal( run( { styles: { display: 'flex' } } ), '' );
	assert.equal( run( { directText: false } ), '' );
	assert.equal( run( { piece: 'block' } ), '' );
	assert.equal( run( { sheet: () => [ { selectors: [ '.sgs-card__footer' ], body: 'display:flex;' } ] } ), '' );
	assert.equal( wrapsAsRow( 'sgs/card', PART, SHEET() ), true );
} );

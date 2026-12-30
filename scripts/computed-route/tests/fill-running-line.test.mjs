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

test( 'MUST FAIL: the box that holds the line takes the draft line\'s own font size, and its family where the block reads another', () => {
	const flat = [ { name: 'sgs/card', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/card', targets: [ { id: 'r', slot: '', finder: 'card' }, { id: 'p', slot: PART, finder: 'line' }, { id: 'n', slot: `${ PART } > .sgs-card__name`, finder: 'name' } ] } ];
	const at = ( size, family = 'Inter' ) => ( { r: { styles: { 'font-family': 'Inter' } }, p: { directText: true, styles: { display: 'block', 'line-height': 'normal', 'font-size': size, 'font-family': family } }, n: { styles: { display: 'inline' } } } );
	runningLineWrites( { nodes, flat, refOf: () => 'cr-ref-x-0', reads: { widths: { 1440: at( '14px' ), 768: at( '14px' ), 375: at( '13px', 'Lora' ) } }, sheet: SHEET, declares: () => true } );
	const css = flat[ 0 ].attributes.sgsCustomCss;
	assert.match( css, /& \.sgs-card__footer\{font-size:14px !important;\}/ );
	assert.match( css, /@media \(max-width: \d+px\) \{ & \.sgs-card__footer\{font-size:13px !important;font-family:Lora !important;\} \}/ );
	assert.equal( ( css.match( /font-family/g ) || [] ).length, 1 );
	assert.equal( ( css.match( /font-size/g ) || [] ).length, 2 );
} );

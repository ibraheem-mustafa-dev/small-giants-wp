// A credit link's hover colour reaches the block's own sweep (Spec 48 FR-48-81, G183 and G152). The attribution display of
// `sgs/business-info` paints a text sweep and an underline in SGS's own gold until `attributionHoverColourFallback` (the sweeping text)
// and `attributionHoverColour` (the underline) are set; a draft whose credit link turns another colour on hover left both unset, so the
// gold showed under the draft's colour. Against the real framework DB, with a small planted calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { attributionSweep } from '../lib/fill-hover-cover.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const cal = () => ( { elements: { '': {} }, settings: {
	textColourHover: { slot: '', slots: [ '' ], property: 'color', state: 'hover', forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ] },
} } );
const reads = ( declared ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, { root: { tag: 'a', styles: { color: 'rgb(255, 255, 255)' } } } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { root: [ { states: [ 'hover' ], declared, rendered: declared } ] } } ] ) ),
} );
const run = ( { displayType = 'attribution', declared = { color: 'rgb(216, 202, 80)' }, attributes = {}, slot = '' } = {} ) => {
	const tree = [ { name: 'sgs/business-info', attributes: { className: 'cr-ref-x-0', displayType, textColourHover: 'brand-gold', ...attributes }, innerBlocks: [] } ];
	const result = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/business-info', targets: [ { id: 'root', slot } ] } ], reads: reads( declared ), calFor: () => cal(), db, snapshot } );
	return { ...result, attrs: tree[ 0 ].attributes };
};

test( 'the framework DB names the credit link\'s two sweep settings by the property each paints', () => {
	assert.deepEqual( attributionSweep( db, 'sgs/business-info' ), { underline: 'attributionHoverColour', text: 'attributionHoverColourFallback' } );
	assert.equal( attributionSweep( db, 'sgs/quote' ), null, 'the quote\'s attribution colours are not a sweep pair' );
	assert.equal( attributionSweep( db, 'sgs/button' ), null );
} );

test( 'MUST FAIL: a credit link that turns a colour on hover sets the underline and the sweeping text to that colour', () => {
	const r = run();
	assert.equal( r.attrs.textColourHover, '#D8CA50', 'the main pass wrote the hover colour' );
	assert.equal( r.attrs.attributionHoverColour, '#D8CA50' );
	assert.equal( r.attrs.attributionHoverColourFallback, '#D8CA50' );
	assert.equal( r.writes.filter( ( w ) => /^attributionHoverColour/.test( w.attr ) ).every( ( w ) => 'fill-state-cover' === w.how ), true );
} );

test( 'negative control: a phone or email link of the same block is left to its own hover', () => {
	const r = run( { displayType: 'phone' } );
	assert.equal( r.attrs.attributionHoverColour, undefined );
	assert.equal( r.attrs.attributionHoverColourFallback, undefined );
} );

test( 'MUST FAIL: a credit link whose hover keeps its colour holds the sweep at that colour, not the block\'s gold', () => {
	const r = run( { declared: { 'text-decoration-line': 'underline' }, attributes: { textColourHover: 'mm-cocoa' } } );
	assert.equal( r.attrs.attributionHoverColour, 'mm-cocoa' );
	assert.equal( r.attrs.attributionHoverColourFallback, 'mm-cocoa' );
} );

test( 'negative control: a link with no hover colour set has nothing to pass on', () => {
	const r = run( { declared: { 'text-decoration-line': 'underline' }, attributes: { textColourHover: '' } } );
	assert.equal( r.attrs.attributionHoverColour, undefined );
} );

test( 'negative control: a sweep colour already on the node is left as it is', () => {
	const r = run( { attributes: { attributionHoverColour: 'ink' } } );
	assert.equal( r.attrs.attributionHoverColour, 'ink' );
	assert.equal( r.attrs.attributionHoverColourFallback, '#D8CA50' );
} );

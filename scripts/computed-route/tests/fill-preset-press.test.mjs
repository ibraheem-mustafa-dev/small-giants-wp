// The button style's own pressed look on an element the draft leaves alone while it is pressed: Fill turns it off on that button
// (lib/fill-preset.mjs::presetWrites, `builtInPress`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetWrites } from '../lib/fill-preset.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const PRESSES = { background: '#0a7ea8', text: '#ffffff', 'active-transform': 'matrix(1, 0, 0, 1, 3, 3)' };
const PRESS = { states: [ 'active' ], declared: { transform: 'translate(3px, 3px)' }, rendered: { transform: 'matrix(1, 0, 0, 1, 3, 3)' } };

// looks: the state looks at each read width (one list for all, or a list per width); statesAt: the widths read with their states.
function press( { presets = { primary: PRESSES }, attributes = {}, looks = [], statesAt = W, missingAt = [], unreached = [], filled = false, name = 'sgs/button' } = {} ) {
	const styles = filled ? { 'background-color': 'rgb(10, 126, 168)', color: 'rgb(255, 255, 255)', transform: 'none' } : { 'background-color': 'rgba(0, 0, 0, 0)', color: 'rgb(58, 42, 34)', transform: 'none' };
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, { t: missingAt.includes( w ) ? { missing: true } : { styles } } ] ) ),
		states: Object.fromEntries( statesAt.map( ( w ) => [ w, { looks: { t: Array.isArray( looks ) ? looks : looks[ w ] ?? [] }, unreached } ] ) ),
	};
	const flat = [ { name, attributes: { ...attributes }, ref: 'r0' } ];
	const out = presetWrites( { nodes: [ { index: 0, name, targets: [ { id: 't', slot: '' } ] } ], flat, refOf: ( n ) => n.ref, reads, rawSnapshot: { settings: { custom: { buttonPresets: presets } } }, snapshot: { palette: [], spacing: [], fontSizes: [] }, writes: [], db } );
	return { attr: flat[ 0 ].attributes.builtInPress, writes: out.writes.filter( ( w ) => 'builtInPress' === w.attr ) };
}

test( 'MUST FAIL: a plain link that holds the default style and has no pressed look in the draft gets builtInPress off', () => {
	const r = press();
	assert.equal( r.attr, false );
	assert.equal( r.writes.length, 1 );
	assert.equal( r.writes[ 0 ].after, false );
	assert.equal( press( { looks: [ { states: [ 'hover' ], declared: { color: 'red' } } ] } ).attr, false, 'a hover look is not a pressed one' );
} );

test( 'MUST FAIL: a button whose look matches the pressing style but which the draft keeps still gets it off too', () => {
	assert.equal( press( { filled: true } ).attr, false );
} );

test( 'a draft that presses the element, at any width or with hover, keeps the style\'s press', () => {
	assert.equal( press( { filled: true, looks: [ PRESS ] } ).attr, undefined );
	assert.equal( press( { looks: { 375: [ PRESS ] } } ).attr, undefined );
	assert.equal( press( { looks: [ { ...PRESS, states: [ 'hover', 'active' ] } ] } ).attr, undefined );
} );

test( 'nothing is written where the draft\'s press is not known', () => {
	assert.equal( press( { statesAt: [] } ).attr, undefined, 'no width read with its states' );
	assert.equal( press( { missingAt: W } ).attr, undefined, 'drawn at no width' );
	assert.equal( press( { unreached: [ { id: 't', selector: '.row:active .link', why: 'x' } ] } ).attr, undefined, 'a pressed rule the read could not enter' );
	assert.equal( press( { unreached: [ { id: 'other', selector: '.row:active .link', why: 'x' }, { id: 't', selector: 'a:visited', why: 'x' } ] } ).attr, false, 'another element, or another state' );
} );

test( 'a pressed look of the element\'s own pseudo-element is not the element\'s', () => {
	assert.equal( press( { looks: [ { ...PRESS, pseudo: '::after' } ] } ).attr, false );
} );

test( 'nothing is written where the button\'s style has no pressed look, or the block has no such switch', () => {
	assert.equal( press( { presets: { primary: { background: '#0a7ea8' }, secondary: PRESSES } } ).attr, undefined );
	assert.equal( press( { attributes: { inheritStyle: 'link' }, presets: { primary: PRESSES, default: PRESSES } } ).attr, undefined );
	assert.equal( press( { attributes: { builtInPress: false } } ).writes.length, 0 );
	assert.equal( press( { presets: { default: PRESSES, primary: {} } } ).attr, false, 'the site-wide default press counts' );
} );

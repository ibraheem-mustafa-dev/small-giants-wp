// The timeline's rail (sgs/timeline): the gradient the draft paints it with (connectorColourGradient), the widths it is not drawn at
// (connectorHidden, the process steps' shape) and the draw-in when it scrolls into view (connectorDrawIn with the record's time and
// delay), read from the aux line the draw record names. Run: SGS_NO_SITE=1 node --test tests/apply-chrome-timeline-rail.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const target = { ref: 'cr-ref-x-1', key: 'cr-ref-x-1', tpl: 'Root/9#0', owns: [], reach: [ 5, 6 ] };
const CLEAR = 'rgba(0, 0, 0, 0)';
const NONE = { 'border-top-width': '0px', 'border-top-style': 'none', 'border-bottom-width': '0px', 'border-bottom-style': 'none' };
const GRADIENT = 'linear-gradient(90deg, rgb(216, 202, 80), rgb(46, 173, 226))';
const rail = ( styles = {} ) => ( { styles: { display: 'block', height: '2px', 'background-color': CLEAR, 'background-image': GRADIENT, ...NONE, ...styles }, box: { w: 690, h: 2, x: 0, y: 27 } } );
const row = { styles: { display: 'flex' }, box: { w: 800, h: 200, x: 0, y: 0 } };
const draw = ( over = {} ) => ( { id: 'A-08', mechanism: 'waapi', status: 'active', element: { dc: 'D', template_tpl_id: [ '5', '99' ] }, trigger: { type: 'scroll-into-view', detail: 'IntersectionObserver callback' }, properties: [ { property: 'transform', from: 'scaleX(0)', to: 'scaleX(1)' } ], duration_ms: 1400, delay_ms: 200, easing: 'cubic-bezier(.16,.84,.32,1)', ...over } );
const run = ( { line = {}, saved = { orientation: 'horizontal' }, records = [ draw() ], widths = [ 1440 ] } = {} ) => {
	const drawn = rail( line );
	const at = ( w ) => widths.includes( w ) ? drawn : undefined;
	const aux = { 'Root/5#0': { 1440: at( 1440 ), 768: at( 768 ), 375: at( 375 ) } };
	return chrome.decide( {
		target, block: 'sgs/timeline', saved, recordsIndex: recordIndex( records, 'D' ), clientData: {},
		draft: { 1440: row, 768: row, 375: row }, live: { 1440: row, 768: row, 375: row }, snapshot: { palette: [] }, aux,
	} );
};
const item = ( items, prop ) => items.find( ( i ) => prop === i.prop && 'no-setting' !== i.status );
const attrs = ( items, prop ) => Object.fromEntries( ( item( items, prop )?.writes ?? [] ).map( ( w ) => [ w.attr, w.unset ? undefined : w.value ] ) );

test( 'MUST FAIL on old code: a rail drawn in gold to blue only at desktop writes the gradient with hex stops, the hidden widths and the draw-in time and delay', () => {
	const items = run();
	assert.equal( attrs( items, 'connectorColourGradient' ).connectorColourGradient, 'linear-gradient(90deg, #D8CA50, #2EADE2)' );
	assert.deepEqual( attrs( items, 'connectorHidden' ).connectorHidden, { tablet: true, mobile: true } );
	assert.deepEqual( attrs( items, 'connectorDrawIn' ), { connectorDrawIn: true, connectorDrawMs: 1400, connectorDrawDelayMs: 200 } );
} );

test( 'a rail drawn at every width hides at none, and a stale hidden setting is cleared', () => {
	const every = run( { widths: [ 1440, 768, 375 ] } );
	assert.equal( item( every, 'connectorHidden' ), undefined );
	const stale = run( { widths: [ 1440, 768, 375 ], saved: { orientation: 'horizontal', connectorHidden: { mobile: true } } } );
	assert.ok( item( stale, 'connectorHidden' )?.writes.some( ( w ) => 'connectorHidden' === w.attr && w.unset ) );
} );

test( 'negative control: a flat rail with no draw record writes no gradient, no hidden width and no draw-in, and clears a stale gradient', () => {
	const flat = run( { line: { 'background-image': 'none', 'background-color': 'rgb(216, 202, 80)' }, records: [], widths: [ 1440, 768, 375 ] } );
	assert.equal( item( flat, 'connectorColourGradient' ), undefined );
	assert.equal( item( flat, 'connectorDrawIn' ), undefined );
	const stale = run( { line: { 'background-image': 'none', 'background-color': 'rgb(216, 202, 80)' }, records: [], widths: [ 1440, 768, 375 ], saved: { orientation: 'horizontal', connectorColourGradient: GRADIENT } } );
	assert.ok( item( stale, 'connectorColourGradient' )?.writes.some( ( w ) => w.unset ) );
} );

test( 'negative control: a draw record of another element, or one that is not a scroll-into-view, writes no draw-in', () => {
	assert.equal( item( run( { records: [ draw( { element: { dc: 'D', template_tpl_id: [ '77' ] } } ) ] } ), 'connectorDrawIn' ), undefined );
	assert.equal( item( run( { records: [ draw( { trigger: { type: 'load', detail: 'on mount' } } ) ] } ), 'connectorDrawIn' ), undefined );
} );

test( 'a sideways draw on a vertical timeline, or a downward one on a horizontal timeline, names its angle; the matching axis names none', () => {
	assert.equal( attrs( run( { saved: {} } ), 'connectorDrawIn' ).connectorDrawAngle, 90 );
	assert.equal( attrs( run( { records: [ draw( { properties: [ { property: 'transform', from: 'scaleY(0)', to: 'scaleY(1)' } ] } ) ] } ), 'connectorDrawIn' ).connectorDrawAngle, 180 );
	assert.ok( ! ( 'connectorDrawAngle' in attrs( run(), 'connectorDrawIn' ) ) );
	assert.ok( ! ( 'connectorDrawAngle' in attrs( run( { saved: {}, records: [ draw( { properties: [ { property: 'transform', from: 'scaleY(0)', to: 'scaleY(1)' } ] } ) ] } ), 'connectorDrawIn' ) ) );
} );

test( 'the draft easing the block does not draw with is a named gap; a plain ease is not', () => {
	assert.ok( run().some( ( i ) => 'no-setting' === i.status && 'connectorDrawIn' === i.prop && /cubic-bezier/.test( i.why ) ) );
	assert.ok( ! run( { records: [ draw( { easing: 'ease' } ) ] } ).some( ( i ) => 'no-setting' === i.status && 'connectorDrawIn' === i.prop ) );
} );

test( 'settings already saved at the same values give no op', () => {
	const saved = { orientation: 'horizontal', connectorColourGradient: 'linear-gradient(90deg, #D8CA50, #2EADE2)', connectorHidden: { tablet: true, mobile: true }, connectorDrawIn: true, connectorDrawMs: 1400, connectorDrawDelayMs: 200 };
	const items = run( { saved } ).filter( ( i ) => [ 'connectorColourGradient', 'connectorHidden', 'connectorDrawIn' ].includes( i.prop ) && 'no-setting' !== i.status );
	assert.ok( items.length >= 3 && items.every( ( i ) => 'equal' === i.status ) );
} );

test( 'MUST FAIL on old code: a line that grows from its right (or bottom) edge names the reverse angle, one that grows from its left or top names none', () => {
	const from = ( origin, scale = 'scaleX' ) => attrs( run( { line: { 'transform-origin': origin }, records: [ draw( { properties: [ { property: 'transform', from: `${ scale }(0)`, to: `${ scale }(1)` } ] } ) ] } ), 'connectorDrawIn' );
	assert.equal( from( '690px 1px' ).connectorDrawAngle, 270, 'the right edge, a horizontal row' );
	assert.ok( ! ( 'connectorDrawAngle' in from( '0px 1px' ) ), 'the left edge is the block\'s own sweep' );
	assert.equal( run( { saved: {}, line: { 'transform-origin': '1px 0px' }, records: [ draw( { properties: [ { property: 'transform', from: 'scaleY(0)', to: 'scaleY(1)' } ] } ) ] } ).find( ( i ) => 'connectorDrawIn' === i.prop && 'no-setting' !== i.status ).writes.find( ( w ) => 'connectorDrawAngle' === w.attr ), undefined, 'the top edge of a vertical line is the default' );
	assert.equal( from( '1px 690px', 'scaleY' ).connectorDrawAngle, 0, 'the bottom edge of a line the horizontal block draws downward' );
} );

test( 'MUST FAIL on old code: a rail drawn only at the narrower widths still writes the width it is not drawn at, with the look it has there', () => {
	const items = run( { widths: [ 768, 375 ] } );
	assert.deepEqual( attrs( items, 'connectorHidden' ).connectorHidden, { desktop: true } );
	assert.equal( attrs( items, 'connectorColourGradient' ).connectorColourGradient, 'linear-gradient(90deg, #D8CA50, #2EADE2)' );
	assert.equal( item( run( { widths: [] } ), 'connectorHidden' ), undefined, 'a rail drawn at no width is not the draft\'s rail (nothing located)' );
} );

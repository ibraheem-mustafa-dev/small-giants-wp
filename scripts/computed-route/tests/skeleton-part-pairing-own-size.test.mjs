// A part a block draws at a fixed size of its own, with no setting for it, is read at its slot so Fill compares its size
// (lib/skeleton-part-pairing.mjs::drawsOwnSize): the WhatsApp card's circle, which the block's stylesheet draws at 38px.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';
import { calPartsFor } from '../lib/skeleton-context.mjs';

const RECORDS = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'records', 'eye-care-ward-end' );
const BADGE = '.sgs-whatsapp-cta__icon-badge';
const card = () => calPartsFor( 'eye-care-ward-end', RECORDS )( 'sgs/whatsapp-cta', { name: 'sgs/whatsapp-cta', attributes: { variant: 'card' } } );

// The draft's circle: a span that states `style` and holds `words` and the app's mark, inside the card's link.
const drawn = ( w ) => Object.fromEntries( [ '375', '768', '1440' ].map( ( at ) => [ at, { x: 0, y: 0, w, h: w } ] ) );
const pair = ( style, { words = '', calibration = card() } = {} ) => {
	const host = { key: 'Root/1#0', tag: 'a', attrs: {}, words: '', allText: words, box: drawn( 300 ) };
	const circle = { key: 'Root/2#0', parentKey: host.key, tag: 'span', attrs: { style }, words, allText: words, box: drawn( 36 ) };
	const mark = { key: 'Root/3#0', parentKey: circle.key, tag: 'img', attrs: { src: 'mark.svg' }, words: '', allText: '', box: drawn( 19 ) };
	const kids = ( x ) => ( x === host ? [ circle ] : x === circle ? [ mark ] : [] );
	return pairAbsorbed( { host, absorbed: [ { element: circle, looks: [ 'background', 'radius', 'width' ] } ], kids, finder: ( e ) => ( { tpl: e.key } ), calibration, attributes: { variant: 'card' } } );
};
const CIRCLE = 'width:36px;height:36px;border-radius:50%;background:#25D366;display:inline-flex';

test( 'a circle of another size than the block\'s own is read at the circle\'s slot', () => {
	const r = pair( CIRCLE );
	assert.deepEqual( r.slots[ BADGE ], { tpl: 'Root/2#0' } );
	assert.deepEqual( r.unpainted, [] );
} );

test( 'another fixed size of its own is read the same way, a part that is not square among them', () => {
	const calibration = card();
	calibration.elements = { ...calibration.elements, [ BADGE ]: Object.fromEntries( Object.entries( calibration.elements[ BADGE ] ).map( ( [ w, v ] ) => [ w, { ...v, width: '48px', height: '64px' } ] ) ) };
	assert.deepEqual( pair( 'width:40px;height:50px;border-radius:8px;background:#25D366', { calibration } ).slots[ BADGE ], { tpl: 'Root/2#0' } );
} );

test( 'a draft element that states no size of its own stays unread', () => {
	const r = pair( 'border-radius:50%;background:#25D366;padding:8px' );
	assert.equal( r.slots[ BADGE ], undefined );
	assert.equal( r.unpainted.length, 1 );
} );

test( 'a draft element that holds words stays unread', () => {
	assert.equal( pair( CIRCLE, { words: 'Chat' } ).slots[ BADGE ], undefined );
} );

test( 'a part whose own size changes with the screen stays unread', () => {
	const calibration = card();
	calibration.elements = { ...calibration.elements, [ BADGE ]: { ...calibration.elements[ BADGE ], 375: { ...calibration.elements[ BADGE ][ 375 ], width: '30px' } } };
	const r = pair( CIRCLE, { calibration } );
	assert.equal( r.slots[ BADGE ], undefined );
	assert.equal( r.unpainted.length, 1 );
} );

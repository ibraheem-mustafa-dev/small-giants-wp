// A link the block builds from several settings (lib/fill-presence.mjs::heldPart, lib/link-shape.mjs): sgs/whatsapp-cta's
// address is `https://wa.me/<phoneNumber>?text=<message>`, and both settings reach the same link. The draft's whole address goes
// to the number; the message is the draft's own prefilled text, or none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkDecisions, heldPart } from '../lib/fill-presence.mjs';
import { linkShape } from '../lib/link-shape.mjs';

const WA = { link: { phoneNumber: { path: '', attr: 'href' }, message: { path: '', attr: 'href' } } };
const writes = ( calibration, href, attributes = {} ) => Object.fromEntries( linkDecisions( { calibration, attributes, slots: { '': href }, origin: 'http://127.0.0.1:5' } ).writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: a WhatsApp link with no prefilled text writes no message, never its own address', () => {
	assert.deepEqual( writes( WA, 'https://wa.me/4479605978' ), { phoneNumber: 'https://wa.me/4479605978', message: '' } );
} );

test( 'MUST FAIL: the draft\'s prefilled text is the message, and the number takes the address without it', () => {
	assert.deepEqual( writes( WA, 'https://wa.me/4479605978?text=Hello%20there' ), { phoneNumber: 'https://wa.me/4479605978', message: 'Hello there' } );
} );

test( 'several query values leave the part setting alone, with a note', () => {
	const d = linkDecisions( { calibration: WA, attributes: {}, slots: { '': 'https://wa.me/1?text=a&lang=b' }, origin: 'http://x' } );
	assert.deepEqual( d.writes.map( ( w ) => w.attr ), [ 'phoneNumber' ] );
	assert.match( d.notes.join( ' ' ), /message holds a part of the address/ );
} );

test( 'negative controls: a setting that alone reaches its link holds the whole address, whatever its name', () => {
	for ( const attr of [ 'link', 'cta2Url', 'mediaLink', 'url' ] ) {
		const cal = { link: { [ attr ]: { path: '', attr: 'href' } } };
		assert.deepEqual( writes( cal, 'https://example.org/p?a=1' ), { [ attr ]: 'https://example.org/p?a=1' }, attr );
	}
	assert.deepEqual( writes( { link: { link: { path: '', attr: 'href' }, moreUrl: { path: '.more', attr: 'href' } } }, 'https://example.org/p?a=1' ), { link: 'https://example.org/p?a=1' }, 'an address setting on another link builds nothing of this one' );
	assert.equal( heldPart( 'message', 'https://wa.me/1?text=a', [ 'caption' ] ), 'https://wa.me/1?text=a', 'a sibling that is itself a part builds no address' );
} );

test( 'the shapes: a target, a number, a whole address and a part', () => {
	assert.deepEqual( [ 'linkTarget', 'phoneNumber', 'buttonUrl', 'href', 'message' ].map( ( n ) => linkShape( n ) ), [ 'target', 'phone', 'address', 'address', 'part' ] );
	assert.equal( linkShape( 'opens', '_blank' ), 'target' );
} );

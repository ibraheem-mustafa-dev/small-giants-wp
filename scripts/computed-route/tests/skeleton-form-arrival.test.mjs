// Where a draft's form opener lands the reader (Spec 48 FR-48-57): the box that holds a linked form takes its anchor, with the gap
// the opener leaves under the header, and links follow a box that already has an id of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { anchorFormBoxes, formArrivalOf } from '../lib/skeleton-form-prefill.mjs';

const form = ( slug ) => ( { name: 'sgs/form', attributes: { formIsLinked: true, formId: slug }, innerBlocks: [] } );
const box = ( children, attributes = {} ) => ( { name: 'sgs/container', draftRef: 'Root/1#0', attributes, innerBlocks: children } );

test( 'MUST FAIL: the box holding a linked form takes the anchor and the gap', () => {
	const card = box( [ form( 'careers' ) ] );
	anchorFormBoxes( [ box( [ card ] ) ], { arrivalOf: () => ( { gap: 24, ring: null } ) } );
	assert.equal( card.attributes.anchor, 'careers' );
	assert.equal( card.attributes.sgsCustomCss, '& { scroll-margin-top: 24px; }' );
} );

test( 'MUST FAIL: the ring the opener draws is the box\'s Custom CSS, played while the form\'s arrived state is on', () => {
	const card = box( [ form( 'careers' ) ] );
	anchorFormBoxes( [ card ], { arrivalOf: () => ( { gap: null, ring: { colour: 'rgba(1,2,3,.75)', width: 8, duration: 1600, delay: 650, easing: 'ease-out' } } ) } );
	assert.match( card.attributes.sgsCustomCss, /&:has\(\[data-sgs-motion-state~="arrived"\]\) \{ animation: arrival-ring 1600ms ease-out 650ms; \}/ );
	assert.match( card.attributes.sgsCustomCss, /@keyframes arrival-ring \{.*40% \{ box-shadow: 0 0 0 8px rgba\(1,2,3,\.75\); \} \}/ );
	assert.equal( card.innerBlocks[ 0 ].attributes.arrivalRingColour, undefined );
} );

test( 'no gap drawn: the anchor alone; a form that is not linked is left as it is', () => {
	const card = box( [ form( 'careers' ) ] );
	const plain = box( [ { name: 'sgs/form', attributes: { formId: 'inline' }, innerBlocks: [] } ] );
	anchorFormBoxes( [ card, plain ], { arrivalOf: () => ( { gap: null, ring: null } ) } );
	assert.deepEqual( card.attributes, { anchor: 'careers' } );
	assert.deepEqual( plain.attributes, {} );
} );

test( 'a box with an id of its own keeps it, and the links follow', () => {
	const card = box( [ form( 'careers' ) ], { anchor: 'apply' } );
	const link = { name: 'sgs/button', attributes: { url: '?role=Driver#careers' } };
	anchorFormBoxes( [ link, card ], { arrivalOf: () => ( { gap: null, ring: null } ) } );
	assert.equal( card.attributes.anchor, 'apply' );
	assert.equal( link.attributes.url, '?role=Driver#apply' );
} );

test( 'MUST FAIL: the gap and the ring are read from the opener, and none is made up', () => {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'arrival-' ) );
	const script = ( body ) => `class Site { open() { const form = this.root.querySelector('form'); const card = form.parentElement; ${ body } } nudge() {} renderVals() { return { go: () => this.open() }; } }`;
	const files = {};
	const write = ( name, body ) => {
		const text = `<x-dc name="${ name }"><div></div></x-dc>\n<script data-dc-script>\n${ script( body ) }\n</script>\n`;
		fs.writeFileSync( path.join( folder, `${ name }.dc.html` ), text );
		files[ `${ name }.dc.html` ] = crypto.createHash( 'sha256' ).update( text ).digest( 'hex' );
	};
	write( 'Ringed', `window.scrollTo({ top: card.getBoundingClientRect().top - (this.header.offsetHeight || 84) + 24 }); card.animate([{ boxShadow: '0 0 0 0 rgba(1,2,3,0)' }, { boxShadow: '0 0 0 8px rgba(1,2,3,.75)', offset: 0.4 }, { boxShadow: '0 0 0 0 rgba(1,2,3,0)' }], { duration: 1600, delay: 650, easing: 'ease-out' });` );
	write( 'Bare', `window.scrollTo({ top: card.offsetTop });` );
	const record = { sources: { files } };
	assert.deepEqual( formArrivalOf( { folder, record, component: 'Ringed' } ), { gap: 24, ring: { colour: 'rgba(1,2,3,.75)', width: 8, duration: 1600, delay: 650, easing: 'ease-out' } } );
	assert.deepEqual( formArrivalOf( { folder, record, component: 'Bare' } ), { gap: null, ring: null } );
	fs.rmSync( folder, { recursive: true, force: true } );
} );

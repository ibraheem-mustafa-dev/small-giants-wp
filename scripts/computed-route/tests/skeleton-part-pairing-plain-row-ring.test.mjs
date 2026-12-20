// The wordless ring the draft draws round a plain menu row's arrow, and the rows a per-site decision keeps:
// - lib/skeleton-part-pairing.mjs::pairAbsorbed reads that ring at the block's trailing-icon box (the box that holds only the arrow's icon),
//   where the loop's other copies of the ring are the accordion rows' caret circles; a block with no such box leaves it unmatched.
// - lib/skeleton-propose.mjs::absorbedIntoHost lists a conservation row the block's part is paired for: unread, or kept by a per-site decision.
// Tests marked MUST FAIL fail without the code they name. Planted draft elements and calibration; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';
import { absorbedIntoHost } from '../lib/skeleton-propose.mjs';

const el = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: extra.w ?? 100, h: extra.h ?? 40 } }, position: { 1440: 'static' }, words: extra.words ?? '', attrs: extra.attrs ?? {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );
const flat = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: '100px', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const ROW = ( k ) => `.bar > .item:nth-of-type(${ k })`;
const TRAIL = `${ ROW( 3 ) } > .link > .trail`;
const ROTATING = 'display: flex; transform: rotate(0deg); transition: transform 0.45s;';
// Two accordion rows (a button holding words and a ring that holds the turning caret) and a plain row (a link holding words and the loop's
// copy of that ring, which opens nothing). The block draws an accordion row's summary and caret, and a plain row's link with a trailing box.
const calibration = ( withTrailing ) => ( {
	elements: {
		'': flat( 'nav' ), '.bar': flat( 'ul' ),
		...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [
			[ ROW( k ), flat( 'li' ) ], [ `${ ROW( k ) } > .row`, flat( 'div' ) ], [ `${ ROW( k ) } > .row > .link`, flat( 'a' ) ], [ `${ ROW( k ) } > .row > .link > .text`, flat( 'span' ) ],
			[ `${ ROW( k ) } > .row > .summary`, flat( 'summary', { _position: 'absolute' } ) ], [ `${ ROW( k ) } > .row > .summary > .caret`, flat( 'span', { width: '40px', 'background-color': 'rgb(1, 2, 3)' } ) ],
		] ) ),
		[ ROW( 3 ) ]: flat( 'li' ), [ `${ ROW( 3 ) } > .link` ]: flat( 'a' ), [ `${ ROW( 3 ) } > .link > .text` ]: flat( 'span' ),
		...( withTrailing ? { [ TRAIL ]: flat( 'span', { width: '24px' } ), [ `${ TRAIL } > svg` ]: flat( 'svg', { width: '16px' } ), [ `${ TRAIL } > svg > path:nth-of-type(1)` ]: flat( 'path', { width: '10px' } ) } : {} ),
	},
	settings: { ringBg: { slot: TRAIL, property: 'background-color' }, linkColour: { slot: `${ ROW( 3 ) } > .link`, property: 'color' } },
	text: {},
} );
const draft = () => {
	const accordion = [ 0, 1 ].map( ( i ) => el( `Root/3#${ i }`, 'div', [ el( `Root/4#${ i }`, 'button', [ el( `Root/5#${ i }`, 'span', [], { words: `Sector ${ i }` } ), el( `Root/6#${ i }`, 'span', [ el( `Root/7#${ i }`, 'span', [], { w: 16, h: 16, attrs: { style: ROTATING } } ) ], { w: 40, h: 40 } ) ], { w: 400, h: 72 } ) ], { w: 400, h: 72 } ) );
	const ring = el( 'Root/6#2', 'span', [], { w: 40, h: 40 } );
	const link = el( 'Root/4#2', 'a', [ el( 'Root/5#2', 'span', [], { words: 'Home' } ), ring ], { w: 400, h: 72 } );
	return { host: el( 'Root/2#0', 'nav', [ ...accordion, el( 'Root/3#2', 'div', [ link ], { w: 400, h: 72 } ) ] ), ring, link };
};
const pair = ( withTrailing, extra = {} ) => {
	const d = draft();
	const cal = calibration( withTrailing );
	cal.elements = { ...cal.elements, ...extra };
	return pairAbsorbed( { host: d.host, absorbed: [ { element: d.link, looks: null }, { element: d.ring, looks: [ 'background' ] } ], kids, calibration: cal, finder, summaryRows: true } );
};

test( 'MUST FAIL: a plain row\'s wordless ring is read at the block\'s trailing-icon box, beside the row\'s link', () => {
	const out = pair( true );
	assert.deepEqual( out.slots[ TRAIL ], { tpl: 'Root/6#2' } );
	assert.deepEqual( out.slots[ `${ ROW( 3 ) } > .link` ], { tpl: 'Root/4#2' }, 'the link keeps its own part' );
} );

test( 'negative controls: no trailing-icon box leaves the ring unmatched; a box that holds a picture is never its part', () => {
	const bare = pair( false );
	assert.deepEqual( Object.keys( bare.slots ), [ `${ ROW( 3 ) } > .link` ] );
	assert.deepEqual( bare.unmatched.map( ( u ) => u.key ), [ 'Root/6#2' ] );
	assert.ok( ! Object.keys( pair( true, { [ `${ TRAIL } > img` ]: flat( 'img', { width: '16px' } ) } ).slots ).includes( TRAIL ), 'a box that holds a picture is the row\'s photo' );
	// A second box on the row that holds words as well as an icon is no arrow's box: the ring is still read at the one box that holds only its icon.
	const badge = { [ `${ ROW( 3 ) } > .link > .badge` ]: flat( 'span', { width: '24px' } ), [ `${ ROW( 3 ) } > .link > .badge > .label` ]: flat( 'span', { width: '10px' } ), [ `${ ROW( 3 ) } > .link > .badge > svg` ]: flat( 'svg', { width: '16px' } ) };
	assert.deepEqual( pair( true, badge ).slots[ TRAIL ], { tpl: 'Root/6#2' } );
} );

test( 'MUST FAIL: a row a per-site decision keeps is paired the same as an unread one; a row with no host, or a read one, is not', () => {
	assert.ok( absorbedIntoHost( { class: 'host-unread', host: 'Root/2#0' } ) );
	assert.ok( absorbedIntoHost( { class: 'site-decision', was: 'host-unread', host: 'Root/2#0' } ) );
	assert.ok( ! absorbedIntoHost( { class: 'site-decision', was: 'removed', host: 'Root/2#0' } ), 'a kept decision that was never an absorbed row' );
	assert.ok( ! absorbedIntoHost( { class: 'handover', was: 'host-unread', host: 'Root/2#0' } ), 'a row handed to an effect (a cursor field\'s layer) stays with that effect' );
	assert.ok( ! absorbedIntoHost( { class: 'host-unread', host: null } ), 'no host block' );
	assert.ok( ! absorbedIntoHost( { class: 'absorbed', host: 'Root/2#0' } ) );
} );

// A part the block prints as an image that the draft draws as an inline drawing is not absent (lib/fill-resolve.mjs::drawingForImage).
// Indus Foods' header logo: the draft's logo is a custom element whose script writes an svg into it, where the block prints an
// image inside its link; the image part read as missing and `linkToHome` was written false (IN-227). The same file pins the
// switch-OFF writes a leaf-only skeleton must keep (a burger the draft lacks, a home crumb the draft lacks): the evidence of a
// part's absence counts even when the part around it was never named. Tests marked MUST FAIL fail on the version of
// lib/fill-presence.mjs::margin that dropped an absence under an unread wrapper (04ee7795c) or before drawingForImage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { presenceDecisions } from '../lib/fill-presence.mjs';
import { drawingForImage, fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const W = '.sgs-nav-bar-menu__toggle-wrap';
const B = `${ W } > .sgs-nav-bar-menu__burger`;
const I = `${ B } > .sgs-nav-bar-menu__burger-icon`;

test( 'MUST FAIL: a burger the draft lacks, named only by its inner parts, is switched off', () => {
	const bar = ( n ) => `${ I } > .sgs-nav-bar-menu__burger-bar:nth-of-type(${ n })`;
	const calibration = { presence: { showBurger: { shows: [], hides: [ W, B, I, bar( 1 ), bar( 2 ) ] } } };
	const r = presenceDecisions( { calibration, schema: { showBurger: { type: 'boolean', default: true } }, attributes: {}, evidence: { [ B ]: false, [ bar( 1 ) ]: false, [ bar( 2 ) ]: false } } );
	assert.deepEqual( r.writes, [ { attr: 'showBurger', value: false, merge: 'replace' } ] );
} );

test( 'MUST FAIL: a home crumb the draft lacks, named only by its link, is switched off', () => {
	const L = '.sgs-breadcrumbs__list';
	const item = `${ L } > .sgs-breadcrumbs__item:nth-of-type(1)`;
	const calibration = { presence: { showHome: { shows: [ `${ L } > .sgs-breadcrumbs__item` ], hides: [ item, `${ item } > a` ] } } };
	const schema = { showHome: { type: 'boolean', default: true } };
	const off = presenceDecisions( { calibration, schema, attributes: {}, evidence: { [ `${ item } > a` ]: false } } );
	assert.deepEqual( off.writes, [ { attr: 'showHome', value: false, merge: 'replace' } ] );
	const on = presenceDecisions( { calibration, schema, attributes: {}, evidence: { [ `${ item } > a` ]: true } } );
	assert.deepEqual( on.writes, [] );
} );

const LINK = '.sgs-responsive-logo__link';
const IMG = `${ LINK } > .sgs-responsive-logo__picture > .sgs-media-el`;
const box = { styles: { display: 'block' }, pseudo: {}, rect: { x: 0, y: 0, w: 120, h: 30 }, inFlow: true, words: '', href: null };
const CAL = { block: 'sgs/responsive-logo', elements: {}, settings: {}, discovered: {}, presence: { linkToHome: { shows: [ '.sgs-responsive-logo__picture', '.sgs-responsive-logo__picture > .sgs-media-el' ], hides: [ LINK, `${ LINK } > .sgs-responsive-logo__picture`, IMG ] } } };
const db = openDb();

function run( glyphs ) {
	const skeleton = [ { name: 'sgs/responsive-logo', draftRef: '.logo', draftSlots: { [ IMG ]: '.logo-img' }, attributes: {} } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const nodes = skeletonNodes( skeleton );
	const imgId = nodes[ 0 ].targets.find( ( t ) => IMG === t.slot ).id;
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': { ...box, glyphs }, [ imgId ]: { missing: true } } ] ) );
	fillTree( { tree, nodes, reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes;
}

test( 'MUST FAIL: the logo drawn as an inline svg where the block prints an image keeps its link', () => {
	assert.notEqual( run( 1 ).linkToHome, false );
} );

test( 'a logo the draft draws with no drawing and no image is still unlinked', () => {
	assert.equal( run( 0 ).linkToHome, false );
} );

test( 'drawingForImage names only an image part missing at every width under a root that holds a drawing', () => {
	const targets = [ { slot: '', id: 'r' }, { slot: IMG, id: 'i' }, { slot: LINK, id: 'l' } ];
	const reads = ( rootGlyphs, imgMissing ) => ( t ) => ( 'r' === t.id ? { glyphs: rootGlyphs } : 'i' === t.id ? ( imgMissing ? { missing: true } : { glyphs: 0 } ) : { missing: true } );
	assert.deepEqual( drawingForImage( { targets, readAt: reads( 1, true ) } ), [ IMG ] );
	assert.deepEqual( drawingForImage( { targets, readAt: reads( 0, true ) } ), [] );
	assert.deepEqual( drawingForImage( { targets, readAt: reads( 1, false ) } ), [] );
	// Present at 375 only: still drawn there, so not an image replaced by a drawing.
	const narrowOnly = ( t, w ) => ( 'r' === t.id ? { glyphs: 1 } : 'i' === t.id && 375 === w ? { glyphs: 0 } : { missing: true } );
	assert.deepEqual( drawingForImage( { targets, readAt: narrowOnly } ), [] );
} );

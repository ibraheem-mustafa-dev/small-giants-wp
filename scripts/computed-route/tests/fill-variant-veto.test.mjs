// A card's display never picks the variant that drops a part the draft draws (lib/fill-presence.mjs::hidingValues, the resolver's
// `vetoed`): the review card's draft is a flex column holding a row of text stars, and the only variant calibration measured as
// display:flex (minimal-quote) prints no stars, no date line and no summary. The fixture is the block's real variant presence and
// display rows, trimmed (tests/fixtures/testimonial-variant/calibration.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { hidingValues } from '../lib/fill-presence.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { resolveDiscovered } from '../lib/resolve.mjs';

const TRIMMED = JSON.parse( readFileSync( new URL( './fixtures/testimonial-variant/calibration.json', import.meta.url ), 'utf8' ) );
const CAL = TRIMMED;
const QUOTE = CAL.text.quote.path;
const NAME = CAL.text.reviewerName.path;
const THREE = [ 375, 768, 1440 ];
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const FLEX = Object.fromEntries( THREE.map( ( w ) => [ w, 'flex' ] ) );
const EVIDENCE = { [ QUOTE ]: true, [ NAME ]: true };

test( 'MUST FAIL: a row of five hidden glyphs the draft holds vetoes the variants that hide the stars; the names the other variants show elsewhere veto none', () => {
	assert.deepEqual( hidingValues( { calibration: CAL, evidence: EVIDENCE, glyphs: 5 } ), { variant: [ 'case-study-media', 'minimal-quote' ] } );
} );

test( 'negative controls: fewer glyphs than the hidden row, an unread count, or no calibration presence veto nothing', () => {
	assert.deepEqual( hidingValues( { calibration: CAL, evidence: EVIDENCE, glyphs: 4 } ), {} );
	assert.deepEqual( hidingValues( { calibration: CAL, evidence: EVIDENCE, glyphs: 0 } ), {} );
	assert.deepEqual( hidingValues( { calibration: CAL, evidence: EVIDENCE, glyphs: null } ), {} );
	assert.deepEqual( hidingValues( { calibration: { ...CAL, presence: {} }, evidence: EVIDENCE, glyphs: 5 } ), {} );
} );

test( 'a part the draft draws at the path a variant hides vetoes that variant, unless the variant shows the part elsewhere', () => {
	const cal = { presence: { 'variant=a': { shows: [], hides: [ '.x__rating' ] }, 'variant=b': { shows: [ '.x__foot > .x__rating' ], hides: [ '.x__rating' ] }, 'variant=c': { shows: [], hides: [ '.x__other' ] } } };
	assert.deepEqual( hidingValues( { calibration: cal, evidence: { '.x__rating': true, '.x__other': false } } ), { variant: [ 'a' ] } );
} );

test( 'a single hidden icon is not a row: a draft holding a glyph does not veto the value that hides one icon', () => {
	const cal = { presence: { 'variant=plain': { shows: [], hides: [ '.x__icon', '.x__icon > svg' ] } } };
	assert.deepEqual( hidingValues( { calibration: cal, evidence: {}, glyphs: 3 } ), {} );
} );

test( 'the resolver answers the root display with the flex variant only when it is not vetoed', () => {
	const input = { slot: '', prop: 'display', perWidth: FLEX, siblings: {} };
	assert.deepEqual( resolveDiscovered( input, CAL )?.writes, [ { attr: 'variant', value: 'minimal-quote', merge: 'replace' } ] );
	assert.equal( resolveDiscovered( { ...input, vetoed: { variant: [ 'case-study-media', 'minimal-quote' ] } }, CAL ), null );
	assert.deepEqual( resolveDiscovered( { ...input, vetoed: { other: [ 'minimal-quote' ] } }, CAL )?.writes, [ { attr: 'variant', value: 'minimal-quote', merge: 'replace' } ] );
} );

const db = openDb();
const PAINT = { color: 'rgb(20, 20, 20)', 'font-size': '16px', 'background-color': 'rgba(0, 0, 0, 0)' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT, ...paint } ] ) );
const DRAWN = { ...TRIMMED, elements: { '': tiers( { display: 'block' } ), [ QUOTE ]: tiers( { display: 'block' } ), [ NAME ]: tiers( { display: 'block' } ) } };
function fillCard( { stars } ) {
	const skeleton = [ { name: 'sgs/testimonial', draftRef: 'main', draftSlots: { [ QUOTE ]: 'q', [ NAME ]: 'n' }, attributes: {} } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'tt' );
	const read = ( words, display ) => ( { styles: { ...PAINT, display }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 100 }, inFlow: true, words, href: null, glyphs: 0 } );
	const root = read( stars ? '\u2605\u2605\u2605\u2605\u2605 Healthy and filling snack' : 'Healthy and filling snack', 'flex' );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': root, [ `0:${ QUOTE }` ]: read( 'Lovely and filling', 'block' ), [ `0:${ NAME }` ]: read( 'A. Reviewer', 'block' ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': { display: 'flex' }, [ `0:${ QUOTE }` ]: {}, [ `0:${ NAME }` ]: {} } ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes: skeletonNodes( skeleton ), reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/testimonial' === b ? DRAWN : null ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, ...out };
}

test( 'MUST FAIL: a flex card holding a row of text stars is not given the variant that prints none', () => {
	const r = fillCard( { stars: true } );
	assert.equal( r.tree[ 0 ].attributes.variant, undefined );
	assert.deepEqual( r.writes.filter( ( w ) => 'display' === w.prop ), [] );
	assert.ok( r.unmapped.some( ( u ) => 'display' === u.property && '' === u.slot ), JSON.stringify( r.unmapped.map( ( u ) => [ u.property, u.slot ] ) ) );
} );

test( 'negative control: a flex card that draws no stars keeps the variant its display answers', () => {
	const r = fillCard( { stars: false } );
	assert.equal( r.tree[ 0 ].attributes.variant, 'minimal-quote' );
} );

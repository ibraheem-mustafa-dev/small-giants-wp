// MM-168 (register G10): the band setting's cap is border-box (it carries the band's side padding), but a cap the generic path writes from a
// draft wrapper is the wrapper's content-box `max-width`, written beside the padding the draft puts round it. Mama's footer row: the draft's
// 1240px wrapper inside 40px of root padding was written `contentWidth 1240px` + padding 40, so the clone drew 1160px of content from x=140
// where the draft starts at x=100 (the hand-built row writes 1320px). lib/fill-band.mjs::fillBorderBoxBand rewrites such a cap to the
// wrapper's content width plus the side padding the same node's padding setting paints on the band, at each tier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { borderBoxCap, fillBorderBoxBand } from '../lib/fill-band.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const wrapper = ( w, extra = {} ) => ( { rect: { x: 100, y: 0, w, h: 300 }, styles: { 'padding-left': '0px', 'padding-right': '0px', 'border-left-width': '0px', 'border-right-width': '0px', ...extra } } );
const pad = ( left, right = left ) => ( { desktop: { top: '80px', left: `${ left }px`, right: `${ right }px` } } );

test( 'MUST FAIL before the fix: a 1240px wrapper inside 40px side padding is a 1320px band cap', () => {
	assert.equal( borderBoxCap( { read: wrapper( 1240 ), written: '1240px', padding: pad( 40 ), tier: 'desktop' } ), 1320 );
} );

test( 'MUST FAIL before the fix: a wrapper with its own padding counts its content width once, then the band padding', () => {
	// The wrapper draws 1240px of border box with 20px of its own side padding (content 1200); the node paints 60px each side on the band.
	assert.equal( borderBoxCap( { read: wrapper( 1240, { 'padding-left': '20px', 'padding-right': '20px' } ), written: '1240px', padding: pad( 60 ), tier: 'desktop' } ), 1320 );
	assert.equal( borderBoxCap( { read: wrapper( 1240, { 'padding-left': '20px', 'padding-right': '20px' } ), written: '1200px', padding: pad( 60 ), tier: 'desktop' } ), 1320 );
} );

test( 'a tier takes its padding from the next larger tier where it holds none, per side', () => {
	const padding = { desktop: { left: '40px', right: '40px' }, mobile: { top: '48px' } };
	assert.equal( borderBoxCap( { read: wrapper( 335 ), written: '335px', padding, tier: 'mobile' } ), 415 );
} );

test( 'controls: no padding, a value the wrapper does not show, a preset and an already border-box cap change nothing', () => {
	assert.equal( borderBoxCap( { read: wrapper( 1240 ), written: '1240px', padding: undefined, tier: 'desktop' } ), null, 'no padding on the band' );
	assert.equal( borderBoxCap( { read: wrapper( 1240 ), written: '1000px', padding: pad( 40 ), tier: 'desktop' } ), null, 'the cap is not the wrapper\'s' );
	assert.equal( borderBoxCap( { read: wrapper( 1240 ), written: 'wide', padding: pad( 40 ), tier: 'desktop' } ), null, 'a preset' );
	assert.equal( borderBoxCap( { read: wrapper( 1240 ), written: 'full', padding: pad( 40 ), tier: 'desktop' } ), null, 'full' );
	assert.equal( borderBoxCap( { read: { missing: true }, written: '1240px', padding: pad( 40 ), tier: 'desktop' } ), null, 'no read' );
} );

test( 'MUST FAIL before the fix: a side padding set as a token, rem or var() leaves the cap alone, never a partial sum', () => {
	const read = wrapper( 1240 );
	assert.equal( borderBoxCap( { read, written: '1240px', padding: { desktop: { left: 'var(--wp--preset--spacing--40)', right: '40px' } }, tier: 'desktop' } ), null, 'a token on the left' );
	assert.equal( borderBoxCap( { read, written: '1240px', padding: { desktop: { left: '40px', right: '2.5rem' } }, tier: 'desktop' } ), null, 'rem on the right' );
	assert.equal( borderBoxCap( { read, written: '335px', padding: { desktop: { left: '40px', right: '40px' }, mobile: { left: 'var(--x)' } }, tier: 'mobile' } ), null, 'a token at the tier itself' );
	assert.equal( borderBoxCap( { read, written: '1240px', padding: { desktop: { left: '0', right: '40px' } }, tier: 'desktop' } ), 1280, 'a plain 0 is a px length' );
} );

// Through the real record of the block: the node's cap and padding setting, the band target's read.
function node( attributes, read ) {
	const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/site-footer-row', 'eye-care-ward-end' );
	const st = { db, out: { writes: [], notes: [] }, flat: [ { name: 'sgs/site-footer-row', attributes } ], reads: { widths: { 1440: { band: read }, 768: {}, 375: {} } } };
	const rec = { index: 0, name: 'sgs/site-footer-row', targets: [ { slot: '', id: 'root' }, { slot: '.sgs-container__inner', id: 'band' } ] };
	return { st, rec, cal };
}

test( 'MUST FAIL before the fix: a footer row\'s generic cap beside its padding is rewritten to the border-box cap and reported', () => {
	const { st, rec, cal } = node( { contentWidth: { desktop: '1240px' }, padding: pad( 40 ) }, wrapper( 1240 ) );
	assert.equal( fillBorderBoxBand( st, rec, 'r0', cal ), 'contentWidth' );
	assert.deepEqual( st.flat[ 0 ].attributes.contentWidth, { desktop: '1320px' } );
	assert.equal( st.out.writes.at( -1 ).how, 'band-border-box' );
	assert.deepEqual( st.out.writes.at( -1 ).before, { desktop: '1240px' } );
} );

test( 'control: a band pass cap (how band) is never counted twice', () => {
	const { st, rec, cal } = node( { contentWidth: { desktop: '1240px' }, padding: pad( 40 ) }, wrapper( 1240 ) );
	st.out.writes.push( { index: 0, attr: 'contentWidth', how: 'band' } );
	assert.equal( fillBorderBoxBand( st, rec, 'r0', cal ), null, 'a cap equal to the wrapper\'s width would be rewritten but for the band pass\'s own' );
	assert.deepEqual( st.flat[ 0 ].attributes.contentWidth, { desktop: '1240px' } );
} );

test( 'control: a node with no band target, no cap or no padding writes nothing', () => {
	const a = node( { padding: pad( 40 ) }, wrapper( 1240 ) );
	assert.equal( fillBorderBoxBand( a.st, a.rec, 'r0', a.cal ), null );
	const b = node( { contentWidth: { desktop: '1240px' } }, wrapper( 1240 ) );
	assert.equal( fillBorderBoxBand( b.st, b.rec, 'r0', b.cal ), null );
	const c = node( { contentWidth: { desktop: '1240px' }, padding: pad( 40 ) }, wrapper( 1240 ) );
	c.rec.targets = [ { slot: '', id: 'root' } ];
	assert.equal( fillBorderBoxBand( c.st, c.rec, 'r0', c.cal ), null );
} );

test( 'MUST FAIL before the fix: the generic path\'s write of the narrower cap is dropped, leaving one write for the attribute', () => {
	const { st, rec, cal } = node( { contentWidth: { desktop: '1240px' }, padding: pad( 40 ) }, wrapper( 1240 ) );
	st.out.writes.push( { index: 0, attr: 'contentWidth', how: 'written', before: undefined, after: { desktop: '1240px' } }, { index: 0, attr: 'padding', how: 'written' }, { index: 1, attr: 'contentWidth', how: 'written' } );
	fillBorderBoxBand( st, rec, 'r0', cal );
	const caps = st.out.writes.filter( ( w ) => 0 === w.index && 'contentWidth' === w.attr );
	assert.equal( caps.length, 1, JSON.stringify( caps ) );
	assert.equal( caps[ 0 ].how, 'band-border-box' );
	assert.deepEqual( caps[ 0 ].after, { desktop: '1320px' } );
	assert.equal( st.out.writes.length, 3, 'another attribute and another node keep their writes' );
} );

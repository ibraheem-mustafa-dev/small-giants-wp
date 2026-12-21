// A header row that shrinks on scroll is timed by its own settings (rowShrinkDuration, rowShrinkEasing and its custom curve), which
// the scroll-shrink pass writes from the draft's own record. The draft's resting `transition-duration` and `transition-timing-function`
// of that row (`padding 0.35s cubic-bezier(0.2, 0.7, 0.2, 1)`) were raised as `timing-no-home` rows although the setting held them.
// block.json's `sgs.ownsCss` on those settings (stored in `block_attributes.owns_css`) makes the setting answer the row, and
// lib/fill-motion-settle.mjs::motionSettled settles a timing row only where the setting's value is the draft's.
// A shrinking logo's own time and curve (sgs/responsive-logo shrinkDuration and shrinkEasing, written from the logo's own
// transition record) settle the logo's rows the same way.
// Real rows: Eye Care header, node cr-ref-header-3 (sgs/site-header-row, rowShrinkDuration 350, easing custom) and node
// cr-ref-header-6 (sgs/responsive-logo, shrinkDuration 350, shrinkEasing ease).
// Run: node tools/run-tests.mjs tests/fill-shrink-timing-settle.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { motionSettled } from '../lib/fill-motion-settle.mjs';
import { seededDb } from './fixtures/owns-css-seeded-db.mjs';

const db = seededDb();
test.after( () => db.close() );
const W = [ 375, 768, 1440 ];
const at3 = ( v ) => JSON.stringify( Object.fromEntries( W.map( ( w ) => [ w, v ] ) ) );
const CURVE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
const nodes = [ { index: 0, name: 'sgs/site-header-row', targets: [ { id: '0:', slot: '' } ] } ];
const row = ( property, value, extra = {} ) => ( { node: 'cr-ref-header-3', block: 'sgs/site-header-row', slot: '', property, value, state: null, reason: `timing-no-home: sgs/site-header-row has no setting that holds the resting ${ property } of this element (no-setting)`, ...extra } );
const rows = () => [ row( 'transition-duration', at3( '0.35s' ) ), row( 'transition-timing-function', at3( CURVE ) ) ];
const run = ( attributes, unmapped = rows(), withDb = db ) => motionSettled( { unmapped, writes: [], nodes, flat: [ { ref: 'cr-ref-header-3', attributes } ], refOf: ( x ) => x.ref, mdb: { targetsOf: () => [] }, db: withDb, calFor: () => null, reads: null, rawSnapshot: null } );
const SHRINK = { rowShrink: { desktop: 'on' }, rowShrinkDuration: 350, rowShrinkEasing: 'custom', rowShrinkEasingCustom: CURVE };

test( 'MUST FAIL: the shrinking row\'s resting duration and easing are settled by the settings that time the shrink, not raised as timing-no-home', () => {
	const r = run( SHRINK );
	assert.deepEqual( r.unmapped.map( ( x ) => x.property ), [], 'both rows answered' );
	assert.deepEqual( r.answered.map( ( a ) => a.property ).sort(), [ 'transition-duration', 'transition-timing-function' ] );
	assert.match( r.answered.find( ( a ) => 'transition-duration' === a.property ).settledDetail, /rowShrinkDuration is set .*owns transition-duration/ );
	assert.match( r.answered.find( ( a ) => 'transition-timing-function' === a.property ).settledDetail, /rowShrinkEasing is set .*owns transition-timing-function/ );
	assert.deepEqual( r.answered[ 0 ].widths, W );
} );

test( 'the ownership is block.json\'s: the header row and the footer row each own the two timings through their shrink settings', () => {
	const owned = ( block ) => db.prepare( 'SELECT attr_name, owns_css FROM block_attributes WHERE block_slug = ? AND owns_css IS NOT NULL ORDER BY attr_name' ).all( block ).map( ( o ) => [ o.attr_name, JSON.parse( o.owns_css ) ] );
	for ( const block of [ 'sgs/site-header-row', 'sgs/site-footer-row' ] ) {
		assert.deepEqual( owned( block ), [ [ 'rowShrinkDuration', [ 'transition-duration' ] ], [ 'rowShrinkEasing', [ 'transition-timing-function' ] ] ], block );
	}
} );

test( 'a named easing the row holds is the draft\'s when it is the same CSS keyword', () => {
	const r = run( { rowShrinkDuration: 200, rowShrinkEasing: 'ease-in-out' }, [ row( 'transition-duration', '0.2s' ), row( 'transition-timing-function', 'ease-in-out' ) ] );
	assert.equal( r.unmapped.length, 0 );
} );

test( 'negative controls: a timing the setting does not hold is still raised', () => {
	assert.deepEqual( run( { ...SHRINK, rowShrinkDuration: 200 } ).unmapped.map( ( x ) => x.property ), [ 'transition-duration' ], 'a different duration' );
	assert.deepEqual( run( { ...SHRINK, rowShrinkEasingCustom: 'cubic-bezier(0.4, 0, 0.2, 1)' } ).unmapped.map( ( x ) => x.property ), [ 'transition-timing-function' ], 'a different curve' );
	assert.equal( run( { rowShrink: { desktop: 'on' } } ).unmapped.length, 2, 'the shrink settings are not saved' );
	assert.equal( run( { ...SHRINK, rowShrinkDuration: 0, rowShrinkEasing: '' } ).unmapped.length, 2, 'duration 0 and no easing hold nothing' );
	assert.deepEqual( run( { ...SHRINK, rowShrinkEasing: 'standard' } ).unmapped.map( ( x ) => x.property ), [ 'transition-timing-function' ], 'a theme-named curve cannot be compared, so the row stays raised' );
	const mixed = run( SHRINK, [ row( 'transition-duration', JSON.stringify( { 375: '0.35s', 768: '0.35s', 1440: '0.5s' } ) ) ] );
	assert.equal( mixed.unmapped.length, 1, 'one width states another time' );
	assert.equal( run( SHRINK, [ row( 'transition-duration', at3( '0.35s' ), { state: 'hover' } ) ] ).unmapped.length, 1, 'a state rule is not the resting timing' );
	assert.equal( run( SHRINK, [ row( 'transition-delay', at3( '0.35s' ) ) ] ).unmapped.length, 1, 'a delay is not owned' );
	assert.equal( run( SHRINK, rows(), null ).unmapped.length, 2, 'no DB, nothing owned' );
	const other = run( SHRINK, [ row( 'transition-duration', at3( '0.35s' ), { block: 'sgs/container' } ) ] );
	assert.equal( other.unmapped.length, 1, 'another block with no such setting keeps its row' );
} );

const LOGO_NODES = [ { index: 0, name: 'sgs/responsive-logo', targets: [ { id: '0:', slot: '' } ] } ];
const logoRow = ( property, value, extra = {} ) => ( { ...row( property, value ), node: 'cr-ref-header-6', block: 'sgs/responsive-logo', ...extra } );
const runLogo = ( attributes, unmapped ) => motionSettled( { unmapped, writes: [], nodes: LOGO_NODES, flat: [ { ref: 'cr-ref-header-6', attributes } ], refOf: ( x ) => x.ref, mdb: { targetsOf: () => [] }, db, calFor: () => null, reads: null, rawSnapshot: null } );
const MEDIA = '.sgs-responsive-logo__link > .sgs-responsive-logo__picture > .sgs-media-el';

test( 'MUST FAIL: a shrinking logo\'s resting duration and easing, on the logo and on its picture, are settled by shrinkDuration and shrinkEasing', () => {
	const r = runLogo( { shrinkWidth: { desktop: '40px' }, shrinkDuration: 350, shrinkEasing: 'ease' }, [
		logoRow( 'transition-duration', at3( '0.35s' ) ), logoRow( 'transition-duration', at3( '0.35s' ), { slot: MEDIA } ),
		logoRow( 'transition-timing-function', at3( 'ease' ) ), logoRow( 'transition-timing-function', at3( 'ease' ), { slot: MEDIA } ),
	] );
	assert.equal( r.unmapped.length, 0 );
	assert.deepEqual( r.answered.map( ( a ) => `${ a.property } ${ a.slot }` ).sort(), [ `transition-duration `, `transition-duration ${ MEDIA }`, `transition-timing-function `, `transition-timing-function ${ MEDIA }` ] );
} );

test( 'negative controls: a logo timed for something else (a bounce for its hover turn) keeps its rows, with the shrink time and curve unwritten or different', () => {
	const bounce = [ logoRow( 'transition-duration', at3( '0.6s' ) ), logoRow( 'transition-timing-function', at3( 'cubic-bezier(0.3, 1.6, 0.5, 1)' ) ) ];
	assert.equal( runLogo( {}, bounce ).unmapped.length, 2, 'no shrink timing written' );
	assert.equal( runLogo( { shrinkWidth: { desktop: '40px' }, shrinkDuration: 350, shrinkEasing: 'ease' }, bounce ).unmapped.length, 2, 'the draft times it 0.6s, the setting holds 350ms' );
	assert.equal( runLogo( { shrinkDuration: 0 }, [ logoRow( 'transition-duration', at3( '0s' ) ) ] ).unmapped.length, 1, 'a 0s time is no settled timing: shrinkDuration 0 is a held value only where saved as 0, which holds nothing' );
} );

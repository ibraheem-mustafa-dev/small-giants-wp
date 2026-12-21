// The breakpoint half of the group sweep (lib/sweep-breakpoints.mjs): where a draft's layout flips, how that stands against SGS's switch points, how the
// route handled it, and whether the clone flips with the draft one pixel either side. It reports and verifies; it changes no handling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flipWidth, alignment, conditionLeaves, draftFlips, mediaFlips, handledBy, flipReadWidths, flipVerdict, surfaceScIfKeys, bisectFlip } from '../lib/sweep-breakpoints.mjs';

test( 'a flip is the first whole pixel at which the condition has changed', () => {
	assert.equal( flipWidth( '<', 768 ), 768 );
	assert.equal( flipWidth( '<=', 767 ), 768 );
	assert.equal( flipWidth( '>=', 768 ), 768 );
	assert.equal( flipWidth( '>', 1023 ), 1024 );
	assert.equal( flipWidth( '<=', 1023.98 ), 1024 );
	assert.equal( flipWidth( '>=', 1059.5 ), 1060 );
	assert.equal( flipWidth( '==', 768 ), null, 'an equality is no switch' );
	assert.equal( flipWidth( '<', 'wide' ), null );
} );

test( 'alignment names the nearest device switch point and the distance from it', () => {
	assert.deepEqual( alignment( 768, [ 768, 1024 ] ), { aligned: true, tier: 768, distance: 0 } );
	assert.deepEqual( alignment( 1060, [ 768, 1024 ] ), { aligned: false, tier: 1024, distance: 36 } );
	assert.deepEqual( alignment( 760, [ 768, 1024 ] ), { aligned: false, tier: 768, distance: -8 } );
} );

test( 'width conditions are read to their leaves, through all, any and a breakpoint wrapper', () => {
	assert.deepEqual( conditionLeaves( { all: [ { w: '>=', n: 1060 }, { any: [ { w: '<', n: 1260 } ] }, { bp: 'm', is: true, when: { w: '<', n: 768 } } ] } ), [ { w: '>=', n: 1060 }, { w: '<', n: 1260 }, { w: '<', n: 768 } ] );
	assert.deepEqual( conditionLeaves( null ), [] );
} );

const INTAKE = [ { draft: 'SiteHeader.dc.html', basis: 'window', thresholds: [ { value: 768, operator: '<', variable: 'w', location: 'SiteHeader.dc.html:9', expression: 'w < 768' } ] }, { draft: 'Other.dc.html', thresholds: [ { value: 500, operator: '<' } ] } ];

test( 'draft flips join the logic\'s thresholds, the value sweep and the sc-if width bounds; a sweep interval holding an exact flip joins it', () => {
	const rows = draftFlips( {
		intake: INTAKE, drafts: [ 'SiteHeader.dc.html' ],
		steps: [ { node: 'n1', slot: '', prop: 'padding-left', from: '8px', to: '20px', between: [ 752, 768 ], at: 768 }, { node: 'n2', slot: '', prop: 'gap', from: '0', to: '4px', between: [ 1040, 1056 ], at: 1056 } ],
		facts: { 'SiteHeader/16': { logic: { width: { w: '>=', n: 1060 } } }, 'Other/3': { logic: { width: { w: '>=', n: 900 } } } }, scIfKeys: new Set( [ 'SiteHeader/16' ] ),
	} );
	assert.deepEqual( rows.map( ( r ) => r.flip ), [ 768, 1056, 1060 ], 'the Other draft and the sc-if of another surface are left out' );
	assert.deepEqual( rows[ 0 ].sources.map( ( s ) => s.kind ).sort(), [ 'js', 'sweep' ] );
	assert.equal( rows[ 0 ].aligned, true );
	assert.equal( rows[ 1 ].aligned, false );
	assert.equal( rows[ 1 ].distance, 32 );
	assert.deepEqual( rows[ 2 ].sources.map( ( s ) => s.kind ), [ 'sc-if' ] );
} );

test( 'a scoped media rule\'s conditions are the flips it makes', () => {
	assert.deepEqual( mediaFlips( '@media (max-width: 767px) { & .a { x: 1 } } @media (min-width: 768px) { & .a { x: 2 } }' ), [ 768, 768 ] );
	assert.deepEqual( mediaFlips( '@media (min-width: 1024px) and (max-width: 1167px) { & { gap: 0 } }' ), [ 1024, 1168 ] );
	assert.deepEqual( mediaFlips( '& { gap: 0 }' ), [] );
} );

const flipRow = ( flip ) => ( { flip, range: [ flip - 1, flip ] } );
const GATE = ( attr, after ) => ( { how: 'width-gate', node: 'n', block: 'sgs/x', attr, after } );

test( 'handledBy names how the route handled a flip: exact setting, snap, scoped rule, tier flags, device tier', () => {
	assert.equal( handledBy( flipRow( 1100 ), { writes: [ GATE( 'collapsePoint', '1100' ) ] } ).how, 'exact-setting' );
	assert.equal( handledBy( flipRow( 1100 ), { writes: [ GATE( 'collapsePoint', 1099 ) ] } ).how, 'exact-setting', 'a maximum of 1099 flips at 1100' );
	const snap = handledBy( flipRow( 1072 ), { divergences: [ { id: 'D-1', scope: 'header', property: 'breakpoint', snap: { draft: 1072, tier: 1024, distance: 48 } } ], surface: 'header' } );
	assert.equal( snap.how, 'snap' );
	assert.match( snap.evidence, /D-1/ );
	assert.equal( handledBy( flipRow( 1168 ), { writes: [ { attr: 'sgsCustomCss', node: 'n', block: 'b', after: '@media (min-width: 1024px) and (max-width: 1167px) { & { gap: 0 } }' } ] } ).how, 'scoped-media' );
	assert.equal( handledBy( flipRow( 768 ), { writes: [ { attr: 'sgsHideOnMobile', how: 'width-gate' } ] } ).how, 'tier-flags' );
	assert.equal( handledBy( flipRow( 1024 ), { writes: [] } ).how, 'device-tier' );
} );

test( 'MUST FAIL: a flip no setting, snap, rule or tier names is reported not handled; another surface\'s snap does not count', () => {
	assert.equal( handledBy( flipRow( 1060 ), { writes: [ GATE( 'collapsePoint', '900' ) ] } ).how, 'not-handled' );
	assert.equal( handledBy( flipRow( 1072 ), { divergences: [ { id: 'D-1', scope: 'footer', property: 'breakpoint', snap: { draft: 1072, tier: 1024, distance: 48 } } ], surface: 'header' } ).how, 'not-handled' );
	assert.equal( handledBy( flipRow( 1060 ), { writes: [ { attr: 'sgsCustomCss', after: '@media (min-width: 900px) { & { gap: 0 } }' } ] } ).how, 'not-handled' );
} );

test( 'the flip widths are one pixel either side of each switch, inside the sweep\'s range', () => {
	assert.deepEqual( flipReadWidths( [ flipRow( 768 ), flipRow( 1024 ), flipRow( 768 ) ] ), [ 767, 768, 1023, 1024 ] );
	assert.deepEqual( flipReadWidths( [ flipRow( 5000 ), flipRow( 100 ) ] ), [] );
} );

test( 'the flip verdict compares what changes on each side between the two widths', () => {
	const at = ( d, l ) => ( { draft: d, live: l } );
	assert.equal( flipVerdict( at( [ 'a', 'b' ], [ 'a', 'b' ] ), at( [ 'a', 'X' ], [ 'a', 'Y' ] ) ).verdict, 'match' );
	assert.equal( flipVerdict( at( [ 'a', 'b' ], [ 'a', 'b' ] ), at( [ 'X', 'b' ], [ 'a', 'Y' ] ) ).verdict, 'partial' );
	assert.equal( flipVerdict( at( [ 'a', 'b' ], [ 'a', 'b' ] ), at( [ 'a', 'X' ], [ 'a', 'b' ] ) ).verdict, 'clone-misses' );
	assert.equal( flipVerdict( at( [ 'a', 'b' ], [ 'a', 'b' ] ), at( [ 'a', 'b' ], [ 'a', 'Y' ] ) ).verdict, 'clone-extra' );
	assert.equal( flipVerdict( at( [ 'a', 'b' ], [ 'a', 'b' ] ), at( [ 'a', 'b' ], [ 'a', 'b' ] ) ).verdict, 'no-layout-change' );
	assert.equal( flipVerdict( null, at( [], [] ) ).verdict, null, 'a width not read gives no verdict' );
} );

test( 'the sc-ifs round a surface\'s drawn elements are its template keys', () => {
	const inv = { elements: [ { key: 'Root>SiteHeader@7#0/17#0', membership: [ { kind: 'sc-if', value: '{{ x }}', tpl: '16' }, { kind: 'sc-for', tpl: '9' } ] } ] };
	assert.deepEqual( [ ...surfaceScIfKeys( inv ) ], [ 'SiteHeader/16' ] );
} );

test( 'a bracketed interval is halved to the first whole pixel at which the layout has changed, reading as few widths as the interval needs', async () => {
	for ( const flip of [ 321, 327, 335, 336 ] ) {
		const asked = [];
		const r = await bisectFlip( { lo: 320, hi: 336, edge: 'a', at: async ( w ) => { asked.push( w ); return w < flip ? 'a' : 'b'; } } );
		assert.equal( r.flip, flip, `the layout changes at ${ flip }` );
		assert.ok( asked.length <= 4, `16 pixels take at most four reads, not ${ asked.length }` );
		assert.ok( asked.every( ( w ) => w > 320 && w < 336 ), 'the edges were read already' );
	}
	const adjacent = await bisectFlip( { lo: 335, hi: 336, edge: 'a', at: async () => { throw new Error( 'nothing lies between adjacent widths' ); } } );
	assert.equal( adjacent.flip, 336 );
	const asked = [];
	await bisectFlip( { lo: 320, hi: 336, edge: 'a', at: async ( w ) => { asked.push( w ); return 'a'; } } );
	assert.equal( asked.length, 4, 'negative control: an interval whose middle never changes is still narrowed to its top, not skipped' );
} );

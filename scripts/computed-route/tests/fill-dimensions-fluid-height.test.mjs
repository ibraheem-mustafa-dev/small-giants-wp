// A height the draft declares as a length expression (Eye Care's hero: `min(84vh, 820px)` from the tablet up, `82vh` on a phone) where
// the block has no height setting but a minimum (lib/fill-dimensions.mjs rule 2, lib/length-expression.mjs). The expression is held as
// the block's min-height when the sanitiser keeps it whole and it agrees with the rendered size in the draft's own viewport (812px
// tall at 375, 900px above); a disagreeing, unsafe, unevaluable or number-stored case leaves the row with its reason, and a plain
// px height is written as before. The generic resolver is stood in for by a fixture that records what it is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';

const calls = [];
const resolver = ( { prop, draft, block } ) => {
	calls.push( { prop, draft, block } );
	if ( 'min-height' !== prop || 'sgs/plain' === block ) {
		return { status: 'gap', gap: 'no-setting', detail: `no ${ prop } setting` };
	}
	const tiers = {};
	let carried = null;
	for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
		if ( undefined !== draft[ w ] && draft[ w ] !== carried ) {
			tiers[ tier ] = draft[ w ];
			carried = draft[ w ];
		}
	}
	return { status: 'written', writes: [ { attr: 'minHeight', value: tiers, merge: 'deep' } ], included: draft };
};

const EC = { 375: '82vh', 768: 'min(84vh, 820px)', 1440: 'min(84vh, 820px)' };
const EC_RENDERED = { 375: 665.84, 768: 756, 1440: 756 };
function world( { declared = EC, rendered = EC_RENDERED, tag = 'section', attributes = {}, block = 'sgs/hero', kid = 300 } = {} ) {
	const flat = [ { name: block, attributes, ref: 'n0' }, { name: 'sgs/x', attributes: {}, ref: 'k0' } ];
	const nodes = [
		{ index: 0, name: block, parent: null, node: flat[ 0 ], children: [ 1 ], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] },
		{ index: 1, name: 'sgs/x', parent: 0, node: flat[ 1 ], children: [], targets: [ { id: '1:', index: 1, slot: '', finder: 'x' } ] },
	];
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, {
		'0:': { rect: { x: 0, y: 100, w, h: rendered[ w ] }, tag, href: 'a' === tag ? '/x' : null, styles: { 'font-size': '16px' } },
		'1:': { rect: { x: 0, y: 100, w: 50, h: kid }, inFlow: true, styles: {} },
	} ] ) );
	return { flat, nodes, reads: { widths, declared: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': { height: declared[ w ] } } ] ) ) }, refOf: ( n ) => n.ref };
}
const rowsFor = ( declared, block = 'sgs/hero' ) => [ 375, 1440 ].map( ( w ) => ( { node: 'n0', block, slot: '', property: 'height', value: declared[ w ], reason: `not-plain: the code declares ${ declared[ w ] } at ${ w }px, which no setting holds as a length (the rendered pixels are a layout result)` } ) );
const run = ( w, rows, o = {} ) => dimensionWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: null, unmapped: rows, calFor: () => null, scope: 'home', resolver, date: '2026-12-13', ...o } );
const attrs = ( w ) => w.flat[ 0 ].attributes;

test( 'MUST FAIL WITHOUT THE EXPRESSION RULE: Eye Care\'s hero height min(84vh, 820px) / 82vh is held as the block\'s min-height expression', () => {
	calls.length = 0;
	const w = world();
	const r = run( w, rowsFor( EC ) );
	assert.deepEqual( r.unmapped, [], 'both rows are answered' );
	assert.deepEqual( attrs( w ).minHeight, { desktop: 'min(84vh, 820px)', mobile: '82vh' }, 'the tablet equals the desktop, so only two tiers are held' );
	assert.equal( r.writes[ 0 ].how, 'dimension' );
	assert.match( r.notes[ 0 ], /declares height 82vh \/ min\(84vh, 820px\) \/ min\(84vh, 820px\) \(a length expression/ );
	assert.match( r.notes[ 0 ], /a length expression, held as written/ );
	assert.deepEqual( calls.find( ( c ) => 'min-height' === c.prop ).draft, { 375: '665.84px', 768: '756px', 1440: '756px' }, 'the resolver is asked at the evaluated px, as for any size' );
} );

test( 'a width the block stores beside the node\'s own tier is written whole: the hero\'s default mobile 360px does not survive an expression that equals the desktop one', () => {
	const same = { 375: 'min(84vh, 820px)', 768: 'min(84vh, 820px)', 1440: 'min(84vh, 820px)' };
	const w = world( { declared: same, rendered: { 375: 682.08, 768: 756, 1440: 756 }, attributes: { minHeight: { mobile: '360px' } } } );
	const r = run( w, rowsFor( same ) );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( attrs( w ).minHeight, { desktop: 'min(84vh, 820px)', mobile: 'min(84vh, 820px)' } );
} );

test( 'NEGATIVE CONTROL: an expression that disagrees with the rendered height is not written and the row says why', () => {
	const w = world( { rendered: { 375: 665.84, 768: 700, 1440: 700 } } );
	const r = run( w, rowsFor( EC ) );
	assert.equal( undefined, attrs( w ).minHeight );
	assert.equal( r.writes.length, 0 );
	assert.equal( r.unmapped.length, 2 );
	assert.match( r.unmapped[ 0 ].reason, /min\(84vh, 820px\) at 768, which is 756px in the draft's 900px-tall viewport against the rendered 700px/ );
	assert.match( r.unmapped[ 0 ].reason, /not written/ );
} );

test( 'NEGATIVE CONTROL: an expression the sanitiser refuses is not written', () => {
	const bad = { 375: 'calc(100vh - 80px; color:red)', 768: 'calc(100vh - 80px; color:red)', 1440: 'calc(100vh - 80px; color:red)' };
	const w = world( { declared: bad } );
	const r = run( w, rowsFor( bad ) );
	assert.equal( undefined, attrs( w ).minHeight );
	assert.match( r.unmapped[ 0 ].reason, /cannot be held: .*is not a value the length sanitiser keeps/ );
} );

test( 'NEGATIVE CONTROL: a percentage, a var() and an unread function are not evaluated and not written', () => {
	for ( const text of [ 'min(50%, 400px)', 'var(--hero-h)', 'round(up, 33.3vh, 10px)', 'min(84vh, 820px) min(1px, 2px)' ] ) {
		const d = { 375: text, 768: text, 1440: text };
		const w = world( { declared: d } );
		const r = run( w, rowsFor( d ) );
		assert.equal( undefined, attrs( w ).minHeight, text );
		assert.equal( r.unmapped.length, 2, text );
	}
	const v = { 375: 'var(--hero-h)', 768: 'var(--hero-h)', 1440: 'var(--hero-h)' };
	assert.match( run( world( { declared: v } ), rowsFor( v ) ).unmapped[ 0 ].reason, /which is not a plain length/, 'a run-time token is no expression this reads' );
} );

test( 'a phone height declared in px beside the tablet and desktop expression: the plain width keeps its px and the expression is held above it', () => {
	const mixed = { 375: '600px', 768: 'min(84vh, 820px)', 1440: 'min(84vh, 820px)' };
	const w = world( { declared: mixed, rendered: { 375: 600, 768: 756, 1440: 756 } } );
	const r = run( w, [ ...rowsFor( mixed ).slice( 1 ), { node: 'n0', block: 'sgs/hero', slot: '', property: 'height', value: '600px', reason: 'no-setting: sgs/hero has no setting for height' } ] );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( attrs( w ).minHeight, { desktop: 'min(84vh, 820px)', mobile: '600px' } );
} );

test( 'NEGATIVE CONTROL: a plain px height is written as before, with no expression note', () => {
	const px = { 375: '600px', 768: '600px', 1440: '600px' };
	const w = world( { declared: px, rendered: { 375: 600, 768: 600, 1440: 600 } } );
	const r = run( w, [ { node: 'n0', block: 'sgs/hero', slot: '', property: 'height', value: '600px', reason: 'no-setting: sgs/hero has no setting for height' } ] );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '600px' } );
	assert.doesNotMatch( r.notes[ 0 ], /length expression/ );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'NEGATIVE CONTROL: a not-plain row on a block that HAS a height setting is left to that setting', () => {
	const w = world();
	const withHeight = ( ctx ) => ( 'height' === ctx.prop ? { status: 'written', writes: [ { attr: 'height', value: { desktop: '756px' }, merge: 'deep' } ], included: {} } : resolver( ctx ) );
	const r = run( w, rowsFor( EC ), { resolver: withHeight } );
	assert.equal( undefined, attrs( w ).minHeight );
	assert.equal( r.unmapped.length, 2 );
	assert.doesNotMatch( r.unmapped[ 0 ].reason, /dimension:/ );
} );

test( 'NEGATIVE CONTROL: a setting that stores a number of px, or a unit beside it, cannot print an expression', () => {
	const w = world();
	const numeric = ( ctx ) => ( 'min-height' === ctx.prop ? { status: 'written', writes: [ { attr: 'minHeight', value: 756 } ], included: ctx.draft } : resolver( ctx ) );
	const r = run( w, rowsFor( EC ), { resolver: numeric } );
	assert.equal( undefined, attrs( w ).minHeight );
	assert.match( r.unmapped[ 0 ].reason, /stores a number or a unit beside it/ );
	const w2 = world();
	const withUnit = ( ctx ) => ( 'min-height' === ctx.prop ? { status: 'written', writes: [ { attr: 'minHeight', value: { desktop: '756' } }, { attr: 'minHeightUnitPartner', value: 'px', unit: true } ], included: ctx.draft } : resolver( ctx ) );
	const r2 = run( w2, rowsFor( EC ), { resolver: withUnit } );
	assert.equal( undefined, attrs( w2 ).minHeight );
	assert.match( r2.unmapped[ 0 ].reason, /stores a number or a unit beside it/ );
} );

test( 'NEGATIVE CONTROL: an interactive element whose expression is under the touch target is not raised to 24px behind the expression\'s back', () => {
	const tiny = { 375: 'min(2vh, 20px)', 768: 'min(2vh, 20px)', 1440: 'min(2vh, 20px)' };
	const w = world( { declared: tiny, rendered: { 375: 16.24, 768: 18, 1440: 18 }, tag: 'a', kid: 10 } );
	const r = run( w, rowsFor( tiny ) );
	assert.equal( undefined, attrs( w ).minHeight );
	assert.match( r.unmapped[ 0 ].reason, /touch-target floor/ );
} );

test( 'NEGATIVE CONTROL: content taller than the expression keeps the minimum from growing the box the draft overflows', () => {
	const w = world();
	w.reads.widths[ 1440 ][ '1:' ].rect.h = 900;
	const r = run( w, rowsFor( EC ) );
	assert.equal( undefined, attrs( w ).minHeight );
	assert.match( r.unmapped[ 0 ].reason, /the content is 900px at 1440 against a declared height of 756px/ );
} );

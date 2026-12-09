// The header menu's mega placement from the draft (lib/fill-mega-align.mjs): a draft panel at `left: 0; right: 0` inside the sticky
// header spans the header, and a header as wide as the viewport at every read width makes the menu's megaAlign full-width.
import test from 'node:test';
import assert from 'node:assert/strict';
import { megaAlignWrites, spannedBy } from '../lib/fill-mega-align.mjs';

const el = ( css, parentChain = [] ) => ( { template: { style: { static: Object.entries( css ) }, parentChain } } );
function facts( { panel = { position: 'absolute', left: '0px', right: '0px' }, parent = 'S-03' } = {} ) {
	return {
		surfaces: { 'S-03': { kind: 'header', name: 'Header', roots: [ 'App/13' ] }, 'S-04': { kind: 'menu', name: 'Mega menu', parent, roots: [ 'App/51' ] }, 'S-09': { kind: 'page', name: 'Elsewhere', roots: [ 'App/90' ] } },
		elements: { 'App/51': el( panel, [ 'App/14', 'App/13', 'App/6' ] ), 'App/14': el( {} ), 'App/13': el( { position: 'sticky', top: '0px' } ), 'App/6': el( { position: 'relative' } ) },
	};
}
function run( { header = { 375: 375, 768: 768, 1440: 1440 }, set = {}, ...f } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/site-header', targets: [ { id: 't0', slot: '', finder: { tpl: 'Root/13#0' } } ] }, { index: 1, name: 'sgs/nav-bar-menu', targets: [ { id: 't1', slot: '', finder: { tpl: 'Root/15#0' } } ] } ];
	const flat = [ { ref: 'h', attributes: {} }, { ref: 'n', attributes: { ...set } } ];
	const reads = { widths: Object.fromEntries( Object.entries( header ).map( ( [ w, x ] ) => [ w, { t0: { rect: { x: 0, y: 0, w: x, h: 80 } } } ] ) ) };
	const out = megaAlignWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, facts: facts( f ), rootComponent: 'App', declares: ( b, a ) => 'sgs/nav-bar-menu' === b && 'megaAlign' === a } );
	return { out, menu: flat[ 1 ].attributes };
}

test( 'MUST FAIL: a panel spanning a header as wide as the viewport places the menu full width', () => {
	const { out, menu } = run();
	assert.deepEqual( menu.megaAlign, { desktop: 'full-width' } );
	assert.equal( out.writes.length, 1 );
	assert.match( out.writes[ 0 ].note, /spans App\/13, as wide as the viewport at 375, 768, 1440/ );
} );

test( 'a fixed panel spans the viewport, and so does one with no positioned ancestor', () => {
	assert.equal( spannedBy( facts( { panel: { position: 'fixed', left: '0', right: '0' } } ), 'App/51' ), 'viewport' );
	const bare = { elements: { 'App/51': el( { position: 'absolute', inset: '0px' }, [ 'App/5' ] ), 'App/5': el( {} ) } };
	assert.equal( spannedBy( bare, 'App/51' ), 'viewport' );
} );

test( 'negative controls: a narrower header, a panel that does not span, a placement already set and another surface\'s panel write nothing', () => {
	const narrow = run( { header: { 375: 375, 768: 768, 1440: 1200 } } );
	assert.equal( narrow.menu.megaAlign, undefined );
	assert.match( narrow.out.notes[ 0 ], /narrower than the viewport at 1440 \(1200px\)/ );
	assert.equal( run( { panel: { position: 'absolute', left: '0px', right: 'auto' } } ).menu.megaAlign, undefined );
	assert.equal( run( { panel: { position: 'static', left: '0px', right: '0px' } } ).menu.megaAlign, undefined );
	assert.deepEqual( run( { set: { megaAlign: { desktop: 'center' } } } ).menu.megaAlign, { desktop: 'center' } );
	assert.deepEqual( run( { parent: 'S-09' } ).out, { writes: [], notes: [] } );
	assert.equal( run( { header: { 375: 375, 768: 760, 1440: 1440 } } ).menu.megaAlign, undefined, 'one narrower width is enough' );
	assert.equal( run( { header: {} } ).menu.megaAlign, undefined, 'a header read at no width is no evidence' );
} );

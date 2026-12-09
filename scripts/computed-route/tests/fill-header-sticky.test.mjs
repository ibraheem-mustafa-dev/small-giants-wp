// A header the draft pins by its own CSS (lib/fill-header-sticky.mjs): the draft's header element computes `position: sticky`
// with no script behind it (an inline `position:sticky;top:0` on the header), so no motion record speaks for it and the
// scroll-shadow reading never fires; before, Fill never wrote the header's sticky setting and the clone's header scrolled away.
// Now the setting is written per tier from the computed positions read on the header node's own element. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stickyHeaderWrites } from '../lib/fill-header-sticky.mjs';

const W = [ 375, 768, 1440 ];
const setup = ( positions, block = 'sgs/site-header' ) => {
	const node = { name: block, attributes: { ref: 'cr-ref-h' } };
	return {
		nodes: [ { index: 0, name: block, targets: [ { id: 'h', slot: '' }, { id: 'h-inner', slot: '.inner' } ] } ],
		flat: [ node ],
		refOf: ( n ) => n.attributes.ref,
		reads: { widths: Object.fromEntries( W.map( ( w ) => [ w, { h: { position: positions[ w ], styles: { position: positions[ w ] } }, 'h-inner': { position: 'sticky' } } ] ) ) },
		node,
	};
};

test( 'MUST FAIL: a header the draft pins at every read width is sticky from the desktop down', () => {
	const s = setup( { 375: 'sticky', 768: 'sticky', 1440: 'sticky' } );
	const out = stickyHeaderWrites( s );
	assert.deepEqual( s.node.attributes.headerSticky, { desktop: 'on' } );
	assert.equal( out.writes.length, 1 );
	assert.equal( out.writes[ 0 ].how, 'header-sticky' );
} );

test( 'MUST FAIL: a header pinned on the desktop only is on at desktop and off on each tier below', () => {
	const s = setup( { 375: 'relative', 768: 'static', 1440: 'fixed' } );
	stickyHeaderWrites( s );
	assert.deepEqual( s.node.attributes.headerSticky, { desktop: 'on', tablet: 'off', mobile: 'off' } );
} );

test( 'negative controls: a header in the flow at every width writes nothing; another block, or a header already given the setting, is left alone', () => {
	const flowing = setup( { 375: 'relative', 768: 'relative', 1440: 'static' } );
	assert.equal( stickyHeaderWrites( flowing ).writes.length, 0 );
	assert.equal( flowing.node.attributes.headerSticky, undefined, 'a part that pins (the inner target) does not make the header sticky' );
	const other = setup( { 375: 'sticky', 768: 'sticky', 1440: 'sticky' }, 'sgs/container' );
	assert.equal( stickyHeaderWrites( other ).writes.length, 0 );
	const given = setup( { 375: 'sticky', 768: 'sticky', 1440: 'sticky' } );
	assert.equal( stickyHeaderWrites( { ...given, writes: [ { index: 0, attr: 'headerSticky' } ] } ).writes.length, 0 );
	const unread = setup( {} );
	assert.equal( stickyHeaderWrites( unread ).writes.length, 0, 'a header never read writes nothing' );
} );

// A header drawn as its own component and read through its mount on the page (`Root>Bar@7#0/13#0`): the mount's style pins it.
const mounted = ( own, host = {}, { name = 'Bar', holes = {} } = {} ) => {
	const s = setup( own );
	s.nodes[ 0 ].targets[ 0 ].finder = { tpl: 'Root>Bar@7#0/13#0' };
	const bound = Object.keys( holes ).length > 0;
	const facts = { elements: {
		'Front/7': {
			template: { tag: 'dc-import', own: { name }, style: { static: Object.entries( host ) }, holes: bound ? [ { id: 'style:top#0', where: 'style:top' }, { id: 'style:position#1', where: 'style:position' } ] : [] },
			logic: { holes: { 'style:top#0': {}, 'style:position#1': Object.fromEntries( Object.entries( holes ).map( ( [ w, v ] ) => [ w, { v: [ { t: 'string', v } ], n: 1, loop: false } ] ) ) } },
		},
		'Other/7': { template: { tag: 'dc-import', own: { name: 'Bar' }, style: { static: [ [ 'position', 'fixed' ] ] }, holes: [] } },
	} };
	return { ...s, facts, rootComponent: 'Front' };
};
const flow = { 375: 'static', 768: 'static', 1440: 'static' };

test( 'MUST FAIL: a header in the flow of its own component, pinned by the element that mounts it on the page, is sticky', () => {
	const s = mounted( flow, { position: 'sticky', top: '-32px' } );
	const out = stickyHeaderWrites( s );
	assert.deepEqual( s.node.attributes.headerSticky, { desktop: 'on' } );
	assert.equal( out.writes[ 0 ].how, 'header-sticky' );
	assert.match( out.notes[ 0 ], /pinned by its mount Front\/7 at 375, 768, 1440/ );
} );

test( 'MUST FAIL: a mount whose position the draft binds to its code pins the header only at the widths the binding pins', () => {
	const s = mounted( flow, {}, { holes: { 375: 'static', 768: 'static', 1440: 'sticky' } } );
	const out = stickyHeaderWrites( s );
	assert.match( out.notes[ 0 ], /at 1440[)] computes/ );
	assert.doesNotMatch( out.notes[ 0 ], /375, 768, 1440/ );
	assert.deepEqual( s.node.attributes.headerSticky, { desktop: 'on', tablet: 'off', mobile: 'off' } );
} );

test( 'a header that pins itself at a width stays pinned there when its mount is in the flow', () => {
	const s = mounted( { 375: 'static', 768: 'static', 1440: 'fixed' }, { position: 'relative' } );
	stickyHeaderWrites( s );
	assert.deepEqual( s.node.attributes.headerSticky, { desktop: 'on', tablet: 'off', mobile: 'off' } );
} );

test( 'negative controls: an unpinned mount, a mount with no position, the mount of another component and a header never read write nothing', () => {
	for ( const s of [ mounted( flow, { position: 'relative' } ), mounted( flow, { top: '0px' } ), mounted( flow, { position: 'sticky' }, { name: 'Promo' } ), mounted( {}, { position: 'sticky' } ) ] ) {
		assert.equal( stickyHeaderWrites( s ).writes.length, 0 );
		assert.equal( s.node.attributes.headerSticky, undefined );
	}
} );

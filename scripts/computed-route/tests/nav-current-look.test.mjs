import assert from 'node:assert/strict';
import test from 'node:test';
import { markedByLook, readNavCurrent } from '../lib/nav-current-item.mjs';
import { withDataRows } from '../lib/nav-current-run.mjs';

const item = ( text, look, extra = {} ) => ( { text, tag: 'BUTTON', href: null, current: false, visible: true, look, ...extra } );
const header = ( on, extra = [] ) => [ ...[ 'Home', 'About', 'Contact' ].map( ( t ) => item( t, t === on ? 'teal|1' : 'navy|0' ) ), ...extra ];
const pagesOf = ( lists ) => {
	const targets = lists.map( ( _, i ) => ( { kind: 'pages', key: `p${ i }`, address: `p${ i }` } ) );
	return readNavCurrent( { targets, open: ( a ) => ( { evaluate: () => lists[ Number( a.slice( 1 ) ) ] } ) } );
};

test( 'a draft with no aria-current is read by the item that looks different from its usual look', async () => {
	const out = await pagesOf( [ header( 'Home' ), header( 'About' ), header( 'About' ), header( 'Contact' ), header( null ) ] );
	assert.deepEqual( out.pages, { p0: 'Home', p1: 'About', p2: 'About', p3: 'Contact' } );
} );

test( 'a call to action that always looks different marks nothing, and a header restyled as a whole marks nothing', () => {
	const cta = item( 'Apply', 'gold|0' );
	const whole = header( null, [ cta ] ).map( ( l ) => ( { ...l, look: `white:${ l.text }` } ) );
	assert.deepEqual( markedByLook( [ header( null, [ cta ] ), header( null, [ cta ] ), header( null, [ cta ] ), whole ] ), [ null, null, null, null ] );
} );

test( 'a draft that says aria-current keeps to it: a look that differs on an unmarked page marks nothing', async () => {
	const said = [ item( 'Shop', 'navy|0', { tag: 'A', href: 'Shop.html', current: true } ) ];
	const out = await pagesOf( [ said, header( 'About' ), header( null ), header( null ) ] );
	assert.deepEqual( out.pages, { p0: 'Shop' } );
} );

test( 'two pages are too few to say what an item usually looks like', () => {
	assert.deepEqual( markedByLook( [ header( 'About' ), header( null ) ] ), [ null, null ] );
} );

test( 'a data row of a hash draft is opened as a hash; a file, a routed page and a files draft keep their address', () => {
	const addresses = new Map( [ [ 'about', 'Site.dc.html?#/about' ] ] );
	const hash = { adapter: 'hash', entry: 'Site.dc.html' };
	assert.equal( withDataRows( addresses, 'post-post-1', hash ), 'Site.dc.html?#/post-post-1' );
	assert.equal( withDataRows( addresses, 'about', hash ), 'Site.dc.html?#/about' );
	assert.equal( withDataRows( addresses, 'Product.dc.html?id=a', hash ), 'Product.dc.html?id=a' );
	assert.equal( withDataRows( new Map(), 'Shop', { adapter: 'files', entry: 'Home.dc.html' } ), 'Shop' );
} );

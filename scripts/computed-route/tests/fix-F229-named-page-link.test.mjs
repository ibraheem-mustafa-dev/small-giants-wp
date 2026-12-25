// A `#` link with no handler whose words name one page of the page map links to it (lib/draft-link.mjs::namedPage).
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkContext, siteLinkResolver } from '../lib/draft-link.mjs';

const ctx = linkContext( { rows: [ { route: 'privacy', slug: 'privacy-policy', title: 'Privacy', postType: 'page' }, { route: 'terms', slug: 'terms', title: 'Terms & conditions', postType: 'page' }, { route: 'help', slug: 'help', title: 'Help', postType: 'page' } ] } );
const el = ( words, extra = '', tag = 'a', href = '#' ) => ( { tag, template: 'Store', words, attrs: { href }, snippet: `<${ tag } href="${ href }"${ extra }>${ words }</${ tag }>` } );
const resolve = ( e ) => siteLinkResolver( ctx )( null, e );

test( 'a # link takes the address of the page its words name, by title or slug', () => {
	assert.equal( resolve( el( 'Privacy' ) ).value, '/privacy-policy/' );
	assert.equal( resolve( el( 'Terms' ) ).value, '/terms/' );
	assert.equal( resolve( el( 'Terms and conditions' ) ).value, '/terms/' );
} );

test( 'MUST FAIL: words naming no page, a handler, a wrapper or a hover opener stay empty', () => {
	assert.equal( resolve( el( 'Cookies' ) ).kind, 'none' );
	assert.equal( resolve( el( 'Help', ' sc-camel-on-click="{{ toggleHelp }}"' ) ).kind, 'none' );
	assert.equal( resolve( el( 'Help', '', 'div' ) ).kind, 'none' );
	assert.equal( resolve( el( 'Help', ' aria-expanded="false"' ) ).kind, 'none' );
} );

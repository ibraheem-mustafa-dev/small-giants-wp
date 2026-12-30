// A content page's own filtered list: the words its draft builds round the chosen term and the number of results become
// the heading's shop setting and {count} words (lib/draft-shop-heading.mjs::listWordsOf, lib/site-build-shop-blocks.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { listWordsOf } from '../lib/draft-shop-heading.mjs';
import { withListWords } from '../lib/site-build-shop-blocks.mjs';

const draft = ( vals ) => `<!doctype html>
<x-dc>
<h2>{{ resultTitle }}</h2>
<a href="#results">{{ findLabel }}</a>
<p>{{ other }}</p>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
  state = { occ: 'born' };
  renderVals() {
    const S = this.state, O = window.M.occasions;
    const results = window.M.products.filter(p => p.occ.includes(S.occ));
    const cur = O.find(o => o.id === S.occ);
    return ${ vals };
  }
}
</script>
`;

const GIFTS = `{ resultTitle: cur ? 'Gifts for “' + cur.name.toLowerCase() + '”' : 'Gifts', findLabel: 'Show ' + results.length + (results.length === 1 ? ' gift' : ' gifts') + ' ↓', other: 'You have ' + O.length + ' choices' }`;
const FACETS = [ { key: 'occ', slug: 'moment', terms: [ { name: 'Baby shower' }, { name: 'Just had a baby' } ] } ];

function site( vals ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'list-words-' ) );
	const at = path.join( repo, 'sites', 'c' );
	fs.mkdirSync( path.join( at, 'handoff' ), { recursive: true } );
	fs.mkdirSync( path.join( at, 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( at, 'handoff', 'Gifts.dc.html' ), draft( vals ) );
	fs.writeFileSync( path.join( at, 'build', 'catalogue.json' ), JSON.stringify( { facets: FACETS } ) );
	return repo;
}

const node = ( name, attributes, innerBlocks = [] ) => ( { name, attributes, innerBlocks } );
const page = ( filterable = true ) => [
	node( 'woocommerce/product-collection', { query: { filterable, inherit: false } }, [
		node( 'sgs/heading', { content: 'Gifts she will eat' } ),
		node( 'sgs/button', { label: 'Show 4 gifts ↓' } ),
		node( 'sgs/heading', { content: 'Gifts for “just had a baby”' } ),
	] ),
];
const run = ( repo, tree ) => withListWords( tree, { route: 'Gifts.dc.html' }, { repo, client: 'c' } );

test( 'MUST FAIL: the heading follows the chosen term and the button counts the list, one gift singular', () => {
	const tree = page();
	const got = run( site( GIFTS ), tree ).tree[ 0 ].innerBlocks;
	assert.equal( got[ 0 ].attributes.content, 'Gifts she will eat' );
	assert.equal( got[ 1 ].attributes.label, 'Show {count} gift{s} ↓' );
	assert.equal( got[ 2 ].attributes.content, 'Gifts' );
	assert.deepEqual( got[ 2 ].attributes.sgsShopHeadingFilters, [ { taxonomy: 'pa_moment', words: 'Gifts for “{term_lower}”' } ] );
	assert.equal( tree[ 0 ].innerBlocks[ 2 ].attributes.content, 'Gifts for “just had a baby”', 'the given tree is left as it was' );
} );

test( 'a page with no filterable list is left as it is', () => {
	const tree = page( false );
	assert.equal( run( site( GIFTS ), tree ).tree, tree );
} );

test( 'a template literal with the name as written is read; a count of something that is not the filtered list is not', () => {
	const repo = site( '{ resultTitle: cur ? `${ cur.name } picks` : \'All picks\', findLabel: `${ results.length } found`, other: \'You have \' + O.length + \' choices\' }' );
	const words = listWordsOf( { folder: path.join( repo, 'sites', 'c', 'handoff' ), file: 'Gifts.dc.html', keys: [ 'occ' ] } );
	assert.deepEqual( words.headings, [ { key: 'occ', before: '', after: ' picks', lower: false, own: 'All picks' } ] );
	assert.deepEqual( words.counts, [ { words: '{count} found' } ] );
} );

test( 'a choice on the length that is no plain plural is left as the draft words', () => {
	const repo = site( `{ resultTitle: 'Gifts', findLabel: results.length + (results.length === 1 ? ' box' : ' boxes'), other: '' }` );
	assert.deepEqual( listWordsOf( { folder: path.join( repo, 'sites', 'c', 'handoff' ), file: 'Gifts.dc.html', keys: [ 'occ' ] } ), { headings: [], counts: [] } );
} );

// A site run builds a page from its Filled tree, which holds the words of the draft's one drawn choice; the site build placed the list's words on the
// same page, and the run then posted the page without them.
test( 'MUST FAIL: a site run places the list words on the page tree it posts, and the site build finds nothing more to place on it', () => {
	const run1 = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.match( run1, /const listed = slug \|\| ! ctx\.row \? \{ tree: bare, notes: \[\] \} : withListWords\( bare, ctx\.row, \{ repo: REPO, client \} \);/ );
	const posted = run1.indexOf( 'JSON.stringify( listed.tree, null, 2 )' );
	assert.ok( posted > 0 && posted < run1.indexOf( 'const builder = builderArgs( entry, tree );' ), 'the words are in the file the builder is given' );
	const repo = site( GIFTS );
	const once = run( repo, page() ).tree;
	assert.deepEqual( run( repo, once ).tree, once, 'a second pass changes nothing, so the run and the site build record one tree' );
} );

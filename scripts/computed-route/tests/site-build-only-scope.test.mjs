// site-build.mjs --only (each MUST FAIL when its rule breaks): a build limited to some rows stops only on the problems of
// those rows, so a header or template a person edited elsewhere on the site never stops adding new pages, while a
// problem of a row it does build still stops it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { problemsInScope } from '../lib/site-build-plan.mjs';

const problems = [
	'sgs_drawer:drawer-menu: post 180 was edited after the site build saved it',
	'template: the site\'s search template was edited after the site build saved it',
	'page:cart: the site\'s cart template was edited after the site build saved it',
	'page:blog: an unmarked post already holds type page and slug blog',
];

test( 'a limited build keeps only the problems of its own rows', () => {
	assert.deepEqual( problemsInScope( problems, [ 'page:blog', 'page:blog-post' ] ), [ problems[ 3 ] ] );
} );

test( 'a limited build never stops on a saved template or another row', () => {
	assert.deepEqual( problemsInScope( problems.slice( 0, 3 ), [ 'page:blog' ] ), [] );
} );

test( 'a row key that only starts like another row is not that row', () => {
	assert.deepEqual( problemsInScope( [ 'page:blog-search: x' ], [ 'page:blog' ] ), [] );
} );

test( 'a whole build keeps every problem', () => {
	assert.deepEqual( problemsInScope( problems, null ), problems );
} );

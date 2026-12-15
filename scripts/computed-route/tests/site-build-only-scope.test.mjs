// site-build.mjs --only (each MUST FAIL when its rule breaks): a build limited to some rows stops only on the problems of
// those rows, so a header or template a person edited elsewhere on the site never stops adding new pages, while a
// problem of a row it does build still stops it; it then builds from the actions the plan kept aside, and a plan that
// stopped before planning any post stops it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planInScope, problemsInScope } from '../lib/site-build-plan.mjs';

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

test( 'a limited build stops on a problem that names its row inside the sentence', () => {
	const both = 'page:blog and page:news could both be the posts page; page_for_posts takes one page, so keep one row for that role';
	const count = '2 header rows (sgs_header:main, page:blog); a page map holds one site-wide header';
	assert.deepEqual( problemsInScope( [ both, count ], [ 'page:blog' ] ), [ both, count ] );
	assert.deepEqual( problemsInScope( [ both ], [ 'page:blog-post' ] ), [] );
} );

test( 'a whole build keeps every problem', () => {
	assert.deepEqual( problemsInScope( problems, null ), problems );
} );

const create = { phase: 'posts', type: 'create', key: 'page:blog' };
const stoppedLate = { problems: [ problems[ 0 ] ], actions: [], options: [], planned: { actions: [ create ], options: [ { name: 'x' } ] } };

test( 'a limited build whose rows have no problem takes the actions the plan kept aside', () => {
	assert.deepEqual( planInScope( stoppedLate, [ 'page:blog' ] ), { problems: [], actions: [ create ], options: [ { name: 'x' } ] } );
} );

test( 'a limited build stops on its own row\'s problem', () => {
	assert.deepEqual( planInScope( { ...stoppedLate, problems: problems.slice( 2 ) }, [ 'page:blog' ] ), { problems: [ problems[ 3 ] ] } );
} );

test( 'a plan that stopped before the posts step stops a limited build on every problem', () => {
	assert.deepEqual( planInScope( { problems: [ problems[ 0 ] ], actions: [], options: [] }, [ 'page:blog' ] ), { problems: [ problems[ 0 ] ] } );
} );

test( 'a plan with no problem is run as it is, limited or whole', () => {
	const clean = { problems: [], actions: [ create ], options: [], planned: { actions: [], options: [] } };
	assert.deepEqual( planInScope( clean, [ 'page:blog' ] ), { problems: [], actions: [ create ], options: [] } );
	assert.deepEqual( planInScope( clean, null ), { problems: [], actions: [ create ], options: [] } );
} );

test( 'a whole build stops on every problem even when the plan kept its actions aside', () => {
	assert.deepEqual( planInScope( stoppedLate, null ), { problems: [ problems[ 0 ] ] } );
} );

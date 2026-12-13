// R054: a part only a paint state draws gets the state's own paths (lib/setting-record.mjs::partPaths). sgs/testimonial draws its
// title and date only in the review-card variant, a paint state of the record fixture; with no path for them the settings that
// paint them (summaryFontSize, reviewDateColour) stayed `unplaced`, so a review slide's title and date were read nowhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { partPaths } from '../lib/setting-record.mjs';

const tag = ( t ) => ( { 375: { _tag: t } } );
const look = {
	elements: { '': tag( 'div' ), '.t__quote': tag( 'blockquote' ), '.t__footer': tag( 'footer' ), '.t__footer > .t__name': tag( 'cite' ) },
	pathClasses: { '': [ 'sgs-t' ], '.t__quote': [ 't__quote' ], '.t__footer': [ 't__footer' ], '.t__footer > .t__name': [ 't__name' ] },
	paintStates: {
		'review-card': {
			when: { equals: { variant: 'review-card' } },
			elements: { '': tag( 'div' ), '.t__summary': tag( 'p' ), '.t__quote': tag( 'blockquote' ), '.t__footer': tag( 'footer' ), '.t__footer > .t__date': tag( 'span' ), '.t__footer > .t__name': tag( 'cite' ) },
			pathClasses: { '': [ 'sgs-t' ], '.t__summary': [ 't__summary' ], '.t__quote': [ 't__quote' ], '.t__footer': [ 't__footer' ], '.t__footer > .t__date': [ 't__date' ], '.t__footer > .t__name': [ 't__name' ] },
		},
	},
};

test( 'R054: a part only the review-card state draws is placed at that state\'s path', () => {
	assert.deepEqual( partPaths( 't__summary', look ), [ '.t__summary' ] );
	assert.deepEqual( partPaths( 't__date', look ), [ '.t__footer > .t__date' ] );
} );

test( 'R054 negative controls: a part the default look draws keeps its default paths; a part no state draws has none', () => {
	assert.deepEqual( partPaths( 't__name', look ), [ '.t__footer > .t__name' ] );
	assert.deepEqual( partPaths( 't__quote', look ), [ '.t__quote' ] );
	assert.deepEqual( partPaths( 't__rating', look ), [] );
	assert.deepEqual( partPaths( 't__summary', { ...look, paintStates: undefined } ), [] );
} );

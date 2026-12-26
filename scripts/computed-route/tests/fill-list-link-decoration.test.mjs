import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkDecoration, listDecisions, itemLinkRules } from '../lib/fill-list-content.mjs';

const SHEET = '<html><helmet><style>a{color:inherit;text-decoration:none}a:hover{color:red}@media (max-width:600px){a{text-decoration:underline}}</style></helmet></html>';
const link = ( over = {} ) => ( { style: 'color:#1A73E8', snippet: '<a href="x" style="color:#1A73E8">', classed: false, ...over } );

test( 'a link the draft never underlines is read as none at rest and hovered', () => {
	assert.deepEqual( linkDecoration( link(), SHEET ), { rest: 'none', hover: 'none' } );
} );

test( 'a link underlined when pointed at states both, and one with no rule takes the browser underline', () => {
	assert.deepEqual( linkDecoration( link( { snippet: '<a style-hover="text-decoration:underline">' } ), SHEET ), { rest: 'none', hover: 'underline' } );
	assert.deepEqual( linkDecoration( link(), '<style>a:hover{text-decoration:none}</style>' ), { rest: 'underline', hover: 'none' } );
	assert.deepEqual( linkDecoration( link(), '<p></p>' ), { rest: 'underline', hover: 'underline' } );
} );

test( 'nothing is told without the draft file, for a classed link or a cut start tag', () => {
	assert.equal( linkDecoration( link(), null ), null );
	assert.equal( linkDecoration( link( { classed: true } ), SHEET ), null );
	assert.equal( linkDecoration( link( { snippet: '<a href="x" style="colo' } ), SHEET ), null );
} );

test( 'the list writes the hold with the link switch, and not for a link that changes when pointed at', () => {
	const rules = itemLinkRules();
	const block = 'sgs/google-reviews';
	const run = ( draft ) => listDecisions( {
		block,
		target: { kind: 'attr', attr: 'reviews', keys: [ { key: 'text', role: 'text-content', type: 'string' }, { key: 'url', role: 'technical', type: 'string' } ] },
		node: { attributes: {} },
		list: { source: 'reviews', fields: [ { name: 'text', text: true }, { name: '(link)', literal: 'link', words: 'Read more', draft } ], items: [ { text: 'a' }, { text: 'b', '(link)': 'https://example.com/r' } ] },
		linkRules: rules,
		sheet: SHEET,
	} ).writes.filter( ( w ) => w.attr === rules[ block ].hold );
	assert.deepEqual( run( link() ), [ { attr: 'reviewLinkTextDecoration', value: 'none' } ] );
	assert.deepEqual( run( link( { snippet: '<a style-hover="text-decoration:underline">' } ) ), [] );
} );

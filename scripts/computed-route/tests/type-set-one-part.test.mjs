// A type set's settings sit on one part (EC-187). The account's label type set (labelFontSize, labelFontFamily, ...) paints the labels of
// WooCommerce's forms, but its size and line height were classified onto the form wrapper (css_element wc) while every other member
// sat on fieldLabel, so the shop look found no setting of the labels' part for the draft's 13px: `plugins/sgs-blocks/scripts/
// attr-classification-overrides.json` now places the whole set on the part its colour is on. The check reads that file against the block's
// own block.json: where one member of a type set (same prefix, a size, line height, family, weight, spacing, transform or decoration
// attribute) is placed on a named part by an override, every member the block declares is placed on the same part.
// Run: SGS_NO_SITE=1 node --test tests/type-set-one-part.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const SCRIPTS = new URL( '../../../plugins/sgs-blocks/scripts/', import.meta.url );
const SRC = new URL( '../../../plugins/sgs-blocks/src/blocks/', import.meta.url );
const SUFFIXES = [ 'FontSize', 'FontFamily', 'FontWeight', 'FontStyle', 'LineHeight', 'LetterSpacing', 'TextTransform', 'TextDecoration' ];

// The type sets an override list places: `${ slug } ${ prefix }` -> { elements by attribute, the block's declared members }.
export function typeSets( overrides, blockAttrs ) {
	const sets = {};
	for ( const o of overrides ) {
		const suffix = SUFFIXES.find( ( s ) => o.attr?.endsWith( s ) );
		if ( ! suffix || ! o.fields?.css_element ) {
			continue;
		}
		const prefix = o.attr.slice( 0, -suffix.length );
		const key = `${ o.slug } ${ prefix }`;
		sets[ key ] ??= { placed: {}, declared: SUFFIXES.map( ( s ) => `${ prefix }${ s }` ).filter( ( a ) => blockAttrs( o.slug ).has( a ) ) };
		sets[ key ].placed[ o.attr ] = o.fields.css_element;
	}
	return sets;
}

const overrides = () => JSON.parse( fs.readFileSync( new URL( 'attr-classification-overrides.json', SCRIPTS ), 'utf8' ) ).entries;
const attrsOf = ( slug ) => new Set( Object.keys( JSON.parse( fs.readFileSync( new URL( `${ slug.split( '/' )[ 1 ] }/block.json`, SRC ), 'utf8' ) ).attributes || {} ) );

test( 'MUST FAIL: every member of a type set the overrides place on a part is placed on that same part (the account labels\' size and line height)', () => {
	const sets = typeSets( overrides().filter( ( o ) => 'sgs/account' === o.slug ), attrsOf );
	const label = sets[ 'sgs/account label' ];
	assert.ok( label, 'the account label type set is placed by overrides' );
	for ( const attr of label.declared ) {
		assert.equal( label.placed[ attr ], 'fieldLabel', `${ attr } sits on the labels' part` );
	}
} );

test( 'negative control: a set with a member left on the wrapper is named, and a set placed whole is not', () => {
	const attrs = () => new Set( [ 'xFontSize', 'xFontFamily' ] );
	const half = typeSets( [ { slug: 'sgs/a', attr: 'xFontFamily', fields: { css_element: 'part' } } ], attrs )[ 'sgs/a x' ];
	assert.deepEqual( half.declared.filter( ( a ) => half.placed[ a ] !== 'part' ), [ 'xFontSize' ] );
	const whole = typeSets( [ { slug: 'sgs/a', attr: 'xFontFamily', fields: { css_element: 'part' } }, { slug: 'sgs/a', attr: 'xFontSize', fields: { css_element: 'part' } } ], attrs )[ 'sgs/a x' ];
	assert.deepEqual( whole.declared.filter( ( a ) => whole.placed[ a ] !== 'part' ), [] );
} );

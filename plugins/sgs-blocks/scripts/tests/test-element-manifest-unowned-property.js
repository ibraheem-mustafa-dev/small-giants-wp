// Run: node scripts/tests/test-element-manifest-unowned-property.js
const assert = require( 'assert' );
const path = require( 'path' );
const { analyseBlock } = require( '../check-element-manifest-conformance' );
const clusterSets = require( path.join( __dirname, '..', 'consistency', 'cluster-member-sets.json' ) );

const orphansOf = ( property ) => {
	const findings = [];
	analyseBlock(
		'sgs/fixture',
		{
			name: 'sgs/fixture',
			attributes: { linkLineColour: {}, linkLineColourHover: {} },
			supports: {
				sgs: {
					elements: {
						link: {
							clusters: [],
							attrMap: { [ property ]: 'linkLineColour' },
							states: { hover: { attrMap: { [ property ]: 'linkLineColourHover' } } },
						},
					},
				},
			},
		},
		clusterSets,
		findings,
		{}
	);
	return findings.filter( ( f ) => f.status === 'orphan' ).map( ( f ) => f.attr );
};

// No cluster models one side's border colour: the attrMap entry places it.
assert.deepStrictEqual( orphansOf( 'css:border-bottom-color' ), [] );
// A cluster does model this one, and the element does not declare it.
assert.ok( orphansOf( 'css:border-color' ).includes( 'linkLineColour' ) );
console.log( 'OK' );

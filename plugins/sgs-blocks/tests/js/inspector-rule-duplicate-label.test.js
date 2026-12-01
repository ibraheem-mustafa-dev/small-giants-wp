/**
 * Inspector rule 29 (a label painted twice) follows what `ResponsiveOverride` does at runtime: while the component hides
 * an inner control's repeat of its label (`useHideDuplicateLabels`), a repeat inside it is no defect; without that
 * component source, it is.
 *
 * @jest-environment node
 */
const fs = require( 'fs' );
const os = require( 'os' );
const path = require( 'path' );
const rule = require( '../../scripts/inspector-scan/rules/29-duplicate-visible-label' );
const { SourceCache } = require( '../../scripts/inspector-scan/core/sources' );

const BLOCK = `import { RangeControl } from '@wordpress/components';
export default function Edit() {
	return (
		<>
			<ResponsiveOverride label="Gap">{ () => <RangeControl label="Gap" /> }</ResponsiveOverride>
			<ResponsiveControl label="Size">{ () => <RangeControl label="Size" /> }</ResponsiveControl>
		</>
	);
}
`;

function labelsFlagged( componentsDir ) {
	const tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'rule29-' ) );
	try {
		fs.mkdirSync( path.join( tmp, 'demo' ) );
		fs.writeFileSync( path.join( tmp, 'demo', 'edit.js' ), BLOCK );
		const findings = rule.run( {
			cache: new SourceCache(),
			blocksDir: tmp,
			componentsDir: componentsDir || path.join( tmp, '_components' ),
			extensionsDir: path.join( tmp, '_extensions' ),
		} );
		return findings
			.filter( ( f ) => f.file.startsWith( tmp ) )
			.map( ( f ) =>
				f.detail.includes( '<ResponsiveOverride>' )
					? 'override'
					: 'control'
			)
			.sort();
	} finally {
		fs.rmSync( tmp, { recursive: true, force: true } );
	}
}

describe( "inspector rule 29 and ResponsiveOverride's own hiding", () => {
	it( 'flags only the wrapper that does not hide a repeat, with the real shared components', () => {
		expect(
			labelsFlagged( path.resolve( __dirname, '../../src/components' ) )
		).toEqual( [ 'control' ] );
	} );

	it( 'flags both when no ResponsiveOverride that hides is there', () => {
		expect( labelsFlagged( null ) ).toEqual( [ 'control', 'override' ] );
	} );
} );

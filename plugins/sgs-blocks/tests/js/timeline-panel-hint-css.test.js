/**
 * @jest-environment node
 */
/**
 * The pinned timeline's hint on the swipe layout: a timeline with hint words written for tablet or mobile
 * (`.sgs-timeline--hint-narrow`, horizontal-panel.php) shows its header row below the switch width with only the hint in it.
 * The rules live in the timeline's switch groups (group 10), so the stylesheet and the `collapsePoint` template carry them.
 */
const path = require( 'path' );
const sass = require( 'sass' );

describe( 'the hint on the swipe layout (style.scss and the switch template)', () => {
	const SRC = path.join( __dirname, '../../src' );
	const css = ( file ) => sass.compile( path.join( SRC, file ), { style: 'compressed' } ).css.replace( /\s+/g, '' );
	const narrowRules = ( sheet, query ) => {
		return sheet.split( '@media' ).filter( ( chunk ) => chunk.startsWith( query ) ).join( '' );
	};

	it( 'MUST FAIL: below the switch width a timeline with narrow words shows the row as a line and hides all but the hint', () => {
		const rules = narrowRules( css( 'blocks/timeline/style.scss' ), '(max-width:767.98px){' );
		expect( rules ).toMatch( /\.sgs-timeline--hint-narrow[^{]*>\.sgs-timeline__panel-row\{display:flex;/ );
		expect( rules ).toMatch( /\.sgs-timeline--hint-narrow[^{]*\.sgs-timeline__panel-row>:not\(\.sgs-timeline__panel-hint\)\{display:none\}/ );
	} );

	it( 'a timeline without narrow words gets no rule for them: the row stays hidden below the switch width (negative control)', () => {
		const sheet = css( 'blocks/timeline/style.scss' );
		expect( sheet ).toMatch( /\.sgs-timeline__panel-row\{display:none\}/ );
		const shown = narrowRules( sheet, '(max-width:767.98px){' ).match( /[^{}]*__panel-row\{display:(?!none)/g );
		expect( shown.length ).toBeGreaterThan( 0 );
		expect( shown.filter( ( rule ) => ! /hint-narrow/.test( rule ) ) ).toEqual( [] );
	} );

	it( 'the switch template carries the same rules on the sentinel width, so a collapsePoint timeline shows the hint at its own width', () => {
		const rules = narrowRules( css( 'sheet-templates/timeline-switch/style.scss' ), '(max-width:99998.98px){' );
		expect( rules ).toMatch( /\.sgs-timeline--hint-narrow[^{]*>\.sgs-timeline__panel-row\{display:flex;/ );
		expect( rules ).toMatch( /:not\(\.sgs-timeline__panel-hint\)\{display:none\}/ );
	} );
} );

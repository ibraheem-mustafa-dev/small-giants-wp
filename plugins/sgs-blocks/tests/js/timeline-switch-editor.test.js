/**
 * @jest-environment node
 */
/**
 * The editor canvas honours the timeline's switch width (`collapsePoint`) with the same rules the front end prints: the
 * server hands the editor the compiled switch template (includes/helpers-timeline-switch.php::sgs_timeline_switch_editor_data,
 * `window.sgsBlocksData.timelineSwitch`), src/blocks/timeline/switch-css.js fills it in for one instance, and edit.js prints it
 * in a `<style>` and puts the root out of the stylesheet's own rules (`sgs-timeline--switch`) as render.php does.
 */
const fs = require( 'fs' );
const path = require( 'path' );
const sass = require( 'sass' );
const {
	timelineSwitchWidth,
	timelineSwitchScope,
	timelineSwitchCss,
} = require( '../../src/blocks/timeline/switch-css' );

const SRC = path.join( __dirname, '../../src' );
const TEMPLATE = sass.compile(
	path.join( SRC, 'sheet-templates/timeline-switch/style.scss' ),
	{ style: 'compressed' }
).css;
const DATA = {
	template: TEMPLATE,
	wideFrom: '99999px',
	narrowFrom: '99998.98px',
	scopeSentinel: 'sgs-tl-switch-scope',
	max: 4000,
	defaultWidth: 768,
};

describe( 'timelineSwitchWidth (mirrors sgs_timeline_switch_width)', () => {
	it( 'MUST FAIL: a width other than 768 is kept, rounded to whole pixels', () => {
		expect( timelineSwitchWidth( 1024, DATA ) ).toBe( 1024 );
		expect( timelineSwitchWidth( '900', DATA ) ).toBe( 900 );
		expect( timelineSwitchWidth( 1023.6, DATA ) ).toBe( 1024 );
	} );
	it( 'unset, 768, zero, negative, over the maximum or not a number is 0 (the stylesheet keeps its 768)', () => {
		for ( const raw of [ undefined, null, '', 'wide', 0, -5, 768, 4001, NaN ] ) {
			expect( timelineSwitchWidth( raw, DATA ) ).toBe( 0 );
		}
	} );
} );

describe( 'timelineSwitchCss', () => {
	it( 'MUST FAIL: the template with the width, the narrow edge and the scope class filled in', () => {
		const scope = timelineSwitchScope( 'abc-123' );
		const css = timelineSwitchCss( scope, 1024, DATA );
		expect( css ).toContain( '(min-width: 1024px)' );
		expect( css ).toContain( '(max-width: 1023.98px)' );
		expect( css ).toContain( `:where(.${ scope })` );
		expect( css ).not.toContain( '99999' );
		expect( css ).not.toContain( '99998' );
		expect( css ).not.toContain( DATA.scopeSentinel );
	} );
	it( 'is the template itself, only with the sentinels replaced (one source of rules)', () => {
		const scope = timelineSwitchScope( 'abc-123' );
		const css = timelineSwitchCss( scope, 1024, DATA );
		expect( css.length ).toBeGreaterThan( 1000 );
		expect( css ).toBe(
			TEMPLATE.split( '99998.98px' )
				.join( '1023.98px' )
				.split( '99999px' )
				.join( '1024px' )
				.split( DATA.scopeSentinel )
				.join( scope )
		);
	} );
	it( 'prints nothing for an unset width, no template, or a scope that is not a class name', () => {
		expect( timelineSwitchCss( 'sgs-tl-sw-a', 0, DATA ) ).toBe( '' );
		expect( timelineSwitchCss( 'sgs-tl-sw-a', 1024, { ...DATA, template: '' } ) ).toBe( '' );
		expect( timelineSwitchCss( 'sgs-tl-sw-a', 1024, undefined ) ).toBe( '' );
		expect( timelineSwitchCss( 'a b{}', 1024, DATA ) ).toBe( '' );
	} );
} );

describe( 'the editor canvas wiring (edit.js)', () => {
	const EDIT = fs.readFileSync( path.join( SRC, 'blocks/timeline/edit.js' ), 'utf8' );
	it( 'MUST FAIL: edit.js reads collapsePoint outside the controls, prints the switch rules and puts the root out of the stylesheet rules', () => {
		expect( EDIT ).toMatch( /timelineSwitchWidth\(\s*collapsePoint/ );
		expect( EDIT ).toMatch( /<style>\{\s*switchPreviewCss\s*\}<\/style>/ );
		expect( EDIT ).toContain( "'sgs-timeline--switch'" );
		expect( EDIT ).toMatch( /timelineSwitchScope\(\s*clientId/ );
	} );
} );

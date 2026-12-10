/**
 * @jest-environment node
 */
/**
 * The timeline's width-gated rules have one source (src/blocks/timeline/_switch-groups.scss) and two outputs: the stylesheet
 * (style.scss: the switch at 768px, every rule guarded so a timeline that sets its own switch width takes none of them) and the
 * switch template (src/sheet-templates/timeline-switch/style.scss: the same rules on sentinel widths and a sentinel scope class,
 * which includes/helpers-timeline-switch.php fills in). Both are compiled here with the plugin's own Sass and compared.
 */
const path = require( 'path' );
const sass = require( 'sass' );
const postcss = require( 'postcss' );

const SRC = path.join( __dirname, '../../src' );
const compile = ( file ) =>
	postcss.parse(
		sass.compile( path.join( SRC, file ), { style: 'expanded' } ).css
	);

const GUARD = ':where(:not(.sgs-timeline--switch))';
const SCOPE = ':where(.sgs-tl-switch-scope)';
// Where a guard may sit: right after the root's class (`.sgs-timeline`, `.sgs-timeline--horizontal`), or around the root when the
// selector starts at a part: `:where(.sgs-timeline<guard>) .sgs-timeline__panel-row`. A guard on a part never matches (the class
// is on the root), which leaves a switched timeline in the stylesheet's rules, or the template's copy matching nothing.
const guarded = ( member, guard ) =>
	new RegExp(
		`^(?::where\\(\\.sgs-timeline${ reEscape( guard ) }\\) |\\.sgs-timeline(?:--[\\w-]+)?${ reEscape( guard ) })`
	).test( member.trim() );
const reEscape = ( text ) => text.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
const STATIC_QUERY = /^\((?:min-width: 768px|max-width: 767\.98px)\)(?: and \(prefers-reduced-motion: no-preference\))?$/;
const TEMPLATE_QUERY = /^\((?:min-width: 99999px|max-width: 99998\.98px)\)(?: and \(prefers-reduced-motion: no-preference\))?$/;

// A selector list's members: split at the commas outside any bracket (`:is( a, b )` is one member).
const members = ( selector ) => {
	const out = [];
	let depth = 0;
	let from = 0;
	[ ...selector ].forEach( ( ch, i ) => {
		depth += '(' === ch || '[' === ch ? 1 : ')' === ch || ']' === ch ? -1 : 0;
		if ( ',' === ch && 0 === depth ) {
			out.push( selector.slice( from, i ) );
			from = i + 1;
		}
	} );
	return [ ...out, selector.slice( from ) ];
};

// Every rule, with the selector and declarations, inside the at-rules whose query matches.
const gated = ( root, query ) => {
	const out = [];
	root.walkAtRules( 'media', ( at ) => {
		if ( query.test( at.params ) ) {
			at.walkRules( ( rule ) => {
				out.push( {
					params: at.params,
					selector: rule.selector,
					decls: rule.nodes.map( ( d ) => `${ d.prop }:${ d.value }` ).join( ';' ),
				} );
			} );
		}
	} );
	return out;
};

describe( 'the timeline switch groups', () => {
	const stylesheet = compile( 'blocks/timeline/style.scss' );
	const template = compile( 'sheet-templates/timeline-switch/style.scss' );
	const staticRules = gated( stylesheet, STATIC_QUERY );
	const templateRules = gated( template, TEMPLATE_QUERY );

	it( 'MUST FAIL: the stylesheet gates its wide and narrow rules at 768px, each on a selector that excludes a switched timeline', () => {
		expect( staticRules.length ).toBeGreaterThan( 40 );
		const unguarded = staticRules.filter( ( r ) =>
			members( r.selector ).some( ( s ) => ! guarded( s, GUARD ) )
		);
		expect( unguarded.map( ( r ) => r.selector ) ).toEqual( [] );
	} );

	it( 'MUST FAIL: no rule of the stylesheet is gated at 768px outside the groups (a new one would be lost to a switched timeline)', () => {
		const all = [];
		stylesheet.walkAtRules( 'media', ( at ) => {
			if ( /768px|767\.98px/.test( at.params ) ) {
				all.push( at.params );
			}
		} );
		expect( all.every( ( q ) => STATIC_QUERY.test( q ) ) ).toBe( true );
		let inGroups = 0;
		stylesheet.walkAtRules( 'media', ( at ) => {
			if ( STATIC_QUERY.test( at.params ) ) {
				inGroups += 1;
			}
		} );
		expect( inGroups ).toBe( all.length );
	} );

	it( 'MUST FAIL: the template carries every gated rule once, on the sentinel widths and the scope class, in the same order', () => {
		expect( templateRules.length ).toBe( staticRules.length );
		const strip = ( selector, tag ) =>
			selector
				.split( `:where(.sgs-timeline${ tag }) ` )
				.join( '' )
				.split( tag )
				.join( '' );
		expect(
			templateRules.map( ( r ) => [
				r.params.replace( /99999px/, '768px' ).replace( /99998\.98px/, '767.98px' ),
				strip( r.selector, SCOPE ),
				r.decls,
			] )
		).toEqual(
			staticRules.map( ( r ) => [ r.params, strip( r.selector, GUARD ), r.decls ] )
		);
		expect(
			templateRules.every( ( r ) =>
				members( r.selector ).every( ( s ) => guarded( s, SCOPE ) )
			)
		).toBe( true );
	} );

	it( 'the template holds no width that is not a sentinel, and no rule outside its groups', () => {
		const queries = [];
		template.walkAtRules( 'media', ( at ) => queries.push( at.params ) );
		expect( queries.length ).toBeGreaterThan( 0 );
		expect( queries.every( ( q ) => TEMPLATE_QUERY.test( q ) ) ).toBe( true );
		const bare = [];
		template.each( ( node ) => 'rule' === node.type && bare.push( node.selector ) );
		expect( bare ).toEqual( [] );
	} );
} );

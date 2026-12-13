/**
 * The buy box's gallery column is a positioned element at every viewport width, so the absolutely positioned saving badge
 * and gallery stickers sit over the photo and never escape to the nearest positioned ancestor. At 768 to 1023.98px a box
 * set to stack at tablet width has one column, so its gallery stops being sticky but stays `relative`; a box that is two
 * columns at tablet keeps its sticky gallery, and from 1024px every box is sticky. Real input: Eye Care's product page
 * (stacks at tablet, shows the saving badge); controls: the other stack settings and the widths either side of 768 and 1024.
 * The cascade is evaluated from style.css with postcss: media conditions by width, specificity by selector.
 */
const fs = require( 'fs' );
const path = require( 'path' );
const postcss = require( 'postcss' );

const ROOT = postcss.parse( fs.readFileSync( path.join( __dirname, '../../src/blocks/buybox/style.css' ), 'utf8' ) );

function inMedia( params, width ) {
	const mins = [ ...params.matchAll( /min-width:\s*([\d.]+)px/g ) ].map( ( m ) => Number( m[ 1 ] ) );
	const maxs = [ ...params.matchAll( /max-width:\s*([\d.]+)px/g ) ].map( ( m ) => Number( m[ 1 ] ) );
	const others = params.replace( /\(\s*(?:min|max)-width:[^)]*\)/g, '' ).replace( /\band\b|screen/g, '' ).trim();
	return '' === others && mins.every( ( n ) => width >= n ) && maxs.every( ( n ) => width <= n );
}

/** Specificity of one simple selector as a comparable number (ids, classes/attributes/pseudo-classes, types). */
function specificity( sel ) {
	const noWhere = sel.replace( /:where\([^)]*\)/g, '' );
	const classes = ( noWhere.match( /\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(?:\([^)]*\))?/g ) || [] ).length;
	const types = ( noWhere.replace( /\.[\w-]+|\[[^\]]*\]|:+[\w-]+(?:\([^)]*\))?/g, '' ).match( /(^|[\s>+~])[a-z][\w-]*/gi ) || [] ).length;
	return classes * 100 + types;
}

/** The `position` the cascade gives `el` at a viewport width, or 'static'. */
function positionAt( el, width ) {
	let best = { spec: -1, order: -1, value: 'static' };
	let order = 0;
	ROOT.walkRules( ( rule ) => {
		order++;
		let p = rule.parent;
		while ( p && 'root' !== p.type ) {
			if ( 'atrule' === p.type && 'media' === p.name && ! inMedia( p.params, width ) ) {
				return;
			}
			p = p.parent;
		}
		const decl = rule.nodes.filter( ( n ) => 'decl' === n.type && 'position' === n.prop ).pop();
		if ( ! decl ) {
			return;
		}
		for ( const sel of rule.selectors ) {
			let hit = false;
			try {
				hit = el.matches( sel );
			} catch ( e ) {
				hit = false;
			}
			const spec = specificity( sel );
			if ( hit && ( spec > best.spec || ( spec === best.spec && order > best.order ) ) ) {
				best = { spec, order, value: decl.value.trim() };
			}
		}
	} );
	return best.value;
}

function gallery( boxClasses ) {
	document.body.innerHTML = `<div class="sgs-buybox ${ boxClasses }"><div class="sgs-buybox__gallery-col"><span class="sgs-buybox__saving-badge"></span></div></div>`;
	return document.querySelector( '.sgs-buybox__gallery-col' );
}

const WIDTHS = [ 375, 767, 768, 900, 1023, 1024, 1440 ];

describe( 'the buy box gallery column always positions the saving badge', () => {
	it.each( WIDTHS )( 'a box that stacks at tablet width: the column is positioned at %ipx', ( w ) => {
		expect( positionAt( gallery( 'sgs-buybox--stack-tablet' ), w ) ).not.toBe( 'static' );
	} );

	it( 'a box that stacks at tablet width: relative from 768 to 1023, sticky from 1024', () => {
		const col = gallery( 'sgs-buybox--stack-tablet' );
		expect( [ 375, 767, 768, 900, 1023 ].map( ( w ) => positionAt( col, w ) ) ).toEqual( [ 'relative', 'relative', 'relative', 'relative', 'relative' ] );
		expect( [ 1024, 1440 ].map( ( w ) => positionAt( col, w ) ) ).toEqual( [ 'sticky', 'sticky' ] );
	} );

	it.each( WIDTHS )( 'control: a box that is two columns at tablet width is positioned at %ipx and sticky from 768', ( w ) => {
		const pos = positionAt( gallery( '' ), w );
		expect( pos ).not.toBe( 'static' );
		expect( pos ).toBe( w >= 768 ? 'sticky' : 'relative' );
	} );

	it( 'control: the sticky offset the two-column layout keeps is unchanged', () => {
		const css = ROOT.toString();
		expect( css ).toMatch( /@media \(min-width: 768px\) \{\s*\.sgs-buybox__gallery-col \{[^}]*position: sticky;\s*top: 2rem;/ );
	} );
} );

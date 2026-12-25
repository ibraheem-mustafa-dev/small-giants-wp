/**
 * @jest-environment node
 */
/**
 * The horizontal timeline's entry padding reads the card padding properties in both forms (the row and the stacked column),
 * and a set card gap takes away the stylesheet's own side padding.
 */
const path = require( 'path' );
const sass = require( 'sass' );
const postcss = require( 'postcss' );

const css = postcss.parse(
	sass.compile( path.join( __dirname, '../../src/blocks/timeline/style.scss' ), { style: 'expanded' } ).css
);
const paddingOf = ( selector, inMedia ) => {
	const out = [];
	css.walkRules( ( rule ) => {
		if ( rule.selector !== selector || ( 'atrule' === rule.parent.type ) !== inMedia ) {
			return;
		}
		rule.walkDecls( 'padding', ( decl ) => out.push( decl.value.replace( /\s+/g, ' ' ) ) );
	} );
	return out;
};
const ENTRY = '.sgs-timeline--horizontal:where(:not(.sgs-timeline--switch)) .sgs-timeline__entry';

test( 'the stacked column reads each card padding side, unset keeping its own value', () => {
	const [ stacked ] = paddingOf( ENTRY, true );
	expect( stacked ).toBe(
		'var(--sgs-tl-card-pad-top, 0) var(--sgs-tl-card-pad-right, 0) var(--sgs-tl-card-pad-bottom, var(--wp--preset--spacing--30, 1.5rem)) var(--sgs-tl-card-pad-left, 0)'
	);
} );

test( 'the row form drops its own side padding when a card gap is set', () => {
	const [ row ] = paddingOf( '.sgs-timeline--horizontal .sgs-timeline__entry', false );
	expect( row ).toContain( 'var(--sgs-tl-card-pad-left, var(--sgs-tl-card-side-pad, var(--wp--preset--spacing--20, 1rem)))' );
	expect( row ).toContain( 'var(--sgs-tl-card-pad-right, var(--sgs-tl-card-side-pad, var(--wp--preset--spacing--20, 1rem)))' );
} );

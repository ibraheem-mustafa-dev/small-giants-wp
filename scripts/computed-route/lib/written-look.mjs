// The look an element states, for a block composed from the draft's markup. A view the draft shows only in a state of its own
// (a list that comes up empty, a saved password) is read by no browser pass, so the element's literal `style` and `style-hover`
// declarations are the block's Custom CSS, on the block's own element. What cannot be written as it stands (a value the draft's
// logic fills, one of the draft's own variables, movement, another state) is returned by name, for the run's notes.
import { createHash } from 'node:crypto';
import { scopedCssPuts } from './scoped-css-puts.mjs';

// `&` is the block's own element: includes/custom-css.php puts the scope class on the first element the block prints.
const STATES = { style: '&', 'style-hover': '&:hover' };

function whyNot( property, value ) {
	if ( value.includes( '{{' ) ) {
		return 'filled by the draft\'s logic';
	}
	if ( /var\(\s*--[^,)]*\)/.test( value ) ) {
		return 'a variable of the draft\'s own';
	}
	if ( property.startsWith( 'transition' ) ) {
		return 'movement';
	}
	return /[{}<]/.test( value ) ? 'not plain CSS' : null;
}

// { css, left } for one element. `taken( property )`: a setting of the composed block already holds that resting declaration.
export function writtenLook( element, taken = () => false ) {
	const rules = [];
	const left = [];
	for ( const [ attr, style ] of Object.entries( element?.attrs || {} ) ) {
		if ( ! /^style(-|$)/.test( attr ) ) {
			continue;
		}
		if ( ! STATES[ attr ] ) {
			left.push( `${ attr } (a state that is not written)` );
			continue;
		}
		const at = 'style' === attr ? '' : ' on hover';
		const kept = [];
		for ( const declaration of String( style ).split( ';' ).map( ( d ) => d.trim() ).filter( Boolean ) ) {
			const [ , property, value ] = /^([a-zA-Z-]+)\s*:\s*(.*)$/s.exec( declaration ) || [];
			if ( ! property ) {
				left.push( `a whole declaration${ at } (${ declaration.includes( '{{' ) ? 'filled by the draft\'s logic' : 'not plain CSS' })` );
				continue;
			}
			const name = property.toLowerCase();
			if ( 'style' === attr && taken( name ) ) {
				continue;
			}
			const why = whyNot( name, value );
			why ? left.push( `${ name }${ at } (${ why })` ) : kept.push( declaration );
		}
		kept.length && rules.push( `${ STATES[ attr ] }{${ kept.join( ';' ) }}` );
	}
	return { css: rules.join( ' ' ), left };
}

// Writes `css` on `node` as its Custom CSS. With no `index` the scope key comes from the rule text, so two nodes share a key
// only when they hold the same rule.
export function putLook( node, css, { label, why, index } ) {
	if ( ! css ) {
		return node;
	}
	for ( const put of scopedCssPuts( node, { css, label, why, index: index ?? createHash( 'sha1' ).update( css ).digest( 'hex' ).slice( 0, 10 ) } ) ) {
		node.attributes = { ...node.attributes, [ put.attr ]: put.value };
	}
	return node;
}

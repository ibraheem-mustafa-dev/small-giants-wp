import { resolveColourToken } from './DesignTokenPicker';

/**
 * Editor-canvas CSS for flat colour settings: one rule per selector, holding the values that are set.
 *
 * @param {Array}                                   palette Theme colour palette ([{ slug, color }]).
 * @param {Array<[string, Object<string, string>]>} rules   Entries of [ selector, { 'css-property': stored value } ].
 * @return {string} CSS, or '' when nothing is set.
 */
export default function colourRulesCss( palette, rules ) {
	return rules
		.map( ( [ selector, values ] ) => {
			const decls = Object.entries( values )
				.map( ( [ property, value ] ) => {
					const colour = resolveColourToken( value, palette );
					return colour ? `${ property }:${ colour };` : '';
				} )
				.join( '' );
			return decls ? `${ selector }{${ decls }}` : '';
		} )
		.join( '' );
}

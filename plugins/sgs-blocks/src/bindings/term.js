/**
 * Block Bindings: editor-side registration for the `sgs/term` source.
 *
 * Pairs with the PHP registration in includes/class-term-binding.php; the name must stay byte-identical. Inside a
 * category list (core's Terms Query) each term's copy carries the `termId` and `taxonomy` context, so the editor shows
 * that term's real name, count or description from the site's data; outside one it shows a sample.
 */
import { registerBlockBindingsSource } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';

const SAMPLES = {
	name: __( 'Category name', 'sgs-blocks' ),
	count: '3',
	description: __( 'Category description', 'sgs-blocks' ),
};

const FIELDS = {
	name: __( 'Category or tag name (in a category list)', 'sgs-blocks' ),
	count: __( 'Number of posts in it (in a category list)', 'sgs-blocks' ),
	description: __(
		'Category or tag description (in a category list)',
		'sgs-blocks'
	),
};

/**
 * The value one key reads from a term record, or '' when it has none.
 *
 * @param {Object|undefined} term Term record from core-data.
 * @param {string}           key  name, count or description.
 * @return {string} The value.
 */
function termValue( term, key ) {
	if ( ! term ) {
		return '';
	}
	if ( 'count' === key ) {
		return String( term.count ?? '' );
	}
	const raw = 'description' === key ? term.description : term.name;
	// DOMParser reads the markup without running it (a detached element's innerHTML would load images and fire
	// their handlers).
	const doc = new window.DOMParser().parseFromString(
		String( raw ?? '' ),
		'text/html'
	);
	return ( doc.body.textContent || '' ).trim();
}

registerBlockBindingsSource( {
	name: 'sgs/term',
	label: __( 'SGS Term', 'sgs-blocks' ),
	usesContext: [ 'termId', 'taxonomy' ],

	/**
	 * @param {Object}   params
	 * @param {Function} params.select   Data registry select.
	 * @param {Object}   params.context  Block context (termId, taxonomy).
	 * @param {Object}   params.bindings Map of attribute name -> binding args.
	 * @return {Object} Map of attribute name -> value.
	 */
	getValues( { select, context, bindings } ) {
		const termId = Number( context?.termId ) || 0;
		const taxonomy = context?.taxonomy || 'category';
		const term =
			termId > 0
				? select( coreStore ).getEntityRecord(
						'taxonomy',
						taxonomy,
						termId
				  )
				: undefined;
		const values = {};
		Object.entries( bindings || {} ).forEach( ( [ attrName, binding ] ) => {
			const key = binding?.args?.key in SAMPLES ? binding.args.key : 'name';
			const value = termValue( term, key ) || SAMPLES[ key ];
			const format = String( binding?.args?.format ?? '' );
			values[ attrName ] = format.includes( '%s' )
				? format.replace( '%s', value )
				: value;
		} );
		return values;
	},

	/**
	 * @return {Record<string, {label: string, type: string}>} Pickable fields.
	 */
	getFieldsList() {
		const fields = {};
		Object.keys( FIELDS ).forEach( ( key ) => {
			fields[ key ] = { label: FIELDS[ key ], type: 'string' };
		} );
		return fields;
	},
} );

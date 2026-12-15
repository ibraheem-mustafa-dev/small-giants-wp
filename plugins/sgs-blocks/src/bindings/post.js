/**
 * Block Bindings: editor-side registration for the `sgs/post` source.
 *
 * Pairs with the PHP registration in includes/class-post-binding.php; the name must stay byte-identical. Which post a
 * block shows (each card's own post in a Query Loop, or the post a single-post template shows) is known only on the
 * live page, so the editor shows a sample value for the bound key (inside the binding's `format` when it has one, with
 * its `{token}` parts filled by samples too) and the frontend resolves the real one.
 */
import { registerBlockBindingsSource } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';

const SAMPLES = {
	title: __( 'Post title', 'sgs-blocks' ),
	excerpt: __( 'The post’s excerpt.', 'sgs-blocks' ),
	date: __( 'Publish date', 'sgs-blocks' ),
	modified: __( 'Last updated', 'sgs-blocks' ),
	author: __( 'Author name', 'sgs-blocks' ),
	authorDescription: __( 'The author’s bio.', 'sgs-blocks' ),
	category: __( 'Category', 'sgs-blocks' ),
	authorJobTitle: __( 'Job title', 'sgs-blocks' ),
	reviewer: __( 'Reviewer, role', 'sgs-blocks' ),
	reviewedDate: __( 'Review date', 'sgs-blocks' ),
	readingTime: '5',
	line: '',
	link: '#',
	authorUrl: '#',
	categoryUrl: '#',
	shareWhatsapp: '#',
	shareEmail: '#',
};

const FIELDS = {
	title: __( 'Post title', 'sgs-blocks' ),
	excerpt: __( 'Post excerpt', 'sgs-blocks' ),
	date: __( 'Publish date', 'sgs-blocks' ),
	modified: __( 'Last updated date', 'sgs-blocks' ),
	author: __( 'Author name', 'sgs-blocks' ),
	authorDescription: __( 'Author bio', 'sgs-blocks' ),
	category: __( 'First category', 'sgs-blocks' ),
	authorJobTitle: __( 'Author’s job title', 'sgs-blocks' ),
	reviewer: __( 'Reviewer name and role', 'sgs-blocks' ),
	reviewedDate: __( 'Review date', 'sgs-blocks' ),
	readingTime: __( 'Minutes to read', 'sgs-blocks' ),
	link: __( 'Post link', 'sgs-blocks' ),
	authorUrl: __( 'Author’s posts link', 'sgs-blocks' ),
	categoryUrl: __( 'Category link', 'sgs-blocks' ),
	shareWhatsapp: __( 'Share by WhatsApp link', 'sgs-blocks' ),
	shareEmail: __( 'Share by email link', 'sgs-blocks' ),
};

/**
 * The sample a binding shows in the editor: its format with `%s` and every `{token}` filled, else the key's sample.
 *
 * @param {Object} args Binding args (`key`, optional `format`).
 * @return {string} Sample text.
 */
export function postSample( args ) {
	const key = String( args?.key ?? '' );
	const sample = SAMPLES[ key ] ?? SAMPLES.title;
	const format = String( args?.format ?? '' );
	if ( '' === format ) {
		return sample;
	}
	return format
		.replace( '%s', sample )
		.replace( /\{([A-Za-z]+)\}/g, ( whole, token ) =>
			'authorLink' === token ? SAMPLES.author : SAMPLES[ token ] ?? whole
		);
}

registerBlockBindingsSource( {
	name: 'sgs/post',
	label: __( 'SGS Post', 'sgs-blocks' ),
	usesContext: [ 'postId', 'postType' ],

	/**
	 * @param {Object} params
	 * @param {Object} params.bindings Map of attribute name -> binding args.
	 * @return {Object} Map of attribute name -> sample value.
	 */
	getValues( { bindings } ) {
		const values = {};
		Object.entries( bindings || {} ).forEach( ( [ attrName, binding ] ) => {
			values[ attrName ] = postSample( binding?.args );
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

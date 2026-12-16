/**
 * "Show only while this category has posts" — the `sgsConditionTermHasPosts`
 * condition (condition 11).
 *
 * Registers its own attribute, following the split-file pattern of
 * CollectionEmptyConditionControl.js; the control renders inside
 * conditional-visibility.js's "Visibility conditions" panel.
 *
 * Evaluated server-side in includes/conditional-visibility.php
 * (`term_has_posts`): the value is a post category's slug, or
 * `<taxonomy>:<slug>` for another taxonomy, and the block renders only while
 * that term's published count is above zero. Typical use: a topic link that
 * should not show while its topic holds no posts.
 *
 * @package SGS\Blocks
 */
import { addFilter } from '@wordpress/hooks';
import { __, sprintf } from '@wordpress/i18n';
import { TextControl } from '@wordpress/components';

if ( ! window.__sgsTermHasPostsConditionRegistered ) {
	window.__sgsTermHasPostsConditionRegistered = true;

	/**
	 * Inject the `sgsConditionTermHasPosts` attribute into every block type
	 * that has a wrapper to suppress.
	 *
	 * @param {Object} settings Block settings.
	 * @return {Object} Settings with the attribute added.
	 */
	function addTermHasPostsAttribute( settings ) {
		if ( settings?.supports?.className === false ) {
			return settings;
		}
		return {
			...settings,
			attributes: {
				...settings.attributes,
				/** '' = off. Otherwise a category slug, or taxonomy:slug. */
				sgsConditionTermHasPosts: { type: 'string', default: '' },
			},
		};
	}

	addFilter(
		'blocks.registerBlockType',
		'sgs/term-has-posts-condition-attribute',
		addTermHasPostsAttribute
	);
}

/**
 * True when condition 11 is set.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when a term is named.
 */
export function isTermHasPostsConditionActive( attributes ) {
	return !! ( attributes.sgsConditionTermHasPosts || '' ).trim();
}

/**
 * Plain-English summary fragment for the active-condition notice, or ''.
 *
 * @param {Object} attributes Block attributes.
 * @return {string} Summary fragment, or ''.
 */
export function termHasPostsConditionSummary( attributes ) {
	if ( ! isTermHasPostsConditionActive( attributes ) ) {
		return '';
	}
	return sprintf(
		/* translators: %s = category slug, or taxonomy:slug */
		__( 'shown only while %s has posts', 'sgs-blocks' ),
		attributes.sgsConditionTermHasPosts.trim()
	);
}

/**
 * The condition-11 inspector control: the term to check.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block attribute setter.
 * @return {Element} The control.
 */
export default function TermHasPostsConditionControl( {
	attributes,
	setAttributes,
} ) {
	return (
		<div style={ { marginTop: '16px' } }>
			<TextControl
				label={ __(
					'Show only while this category has posts',
					'sgs-blocks'
				) }
				placeholder={ __( 'e.g. recipes', 'sgs-blocks' ) }
				value={ attributes.sgsConditionTermHasPosts }
				onChange={ ( val ) =>
					setAttributes( { sgsConditionTermHasPosts: val } )
				}
				help={ __(
					'The category’s slug (Posts › Categories). For another taxonomy write taxonomy:slug, such as post_tag:recipes. Leave empty to always show.',
					'sgs-blocks'
				) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
		</div>
	);
}

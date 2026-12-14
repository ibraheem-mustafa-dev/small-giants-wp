/**
 * "Expert review" Document sidebar panel on the post editor screen (Spec 27 FR-27-E5).
 *
 * Who last checked the post, their role and when, stored in the post meta
 * `_sgs_reviewer_name`, `_sgs_reviewer_role` and `_sgs_reviewed_date` that
 * `SGS\Blocks\Blog_Schema::register_meta()` registers (PHP). The blog's
 * structured data prints `reviewedBy` and `lastReviewed` only when a name and
 * a date are both set. Renders null on every other post type, like
 * mega-section-page-panel.js.
 */
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import { TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

const POST_TYPE = 'post';
const NAME = '_sgs_reviewer_name';
const ROLE = '_sgs_reviewer_role';
const DATE = '_sgs_reviewed_date';

if ( ! window.__sgsPostReviewPanelRegistered ) {
	window.__sgsPostReviewPanelRegistered = true;

	const SgsPostReviewPanel = () => {
		const postType = useSelect(
			( select ) => select( 'core/editor' ).getCurrentPostType(),
			[]
		);
		// Hooks run unconditionally; the post-type guard below gates rendering.
		const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' );

		if ( POST_TYPE !== postType || ! meta ) {
			return null;
		}

		const set = ( key ) => ( value ) => setMeta( { ...meta, [ key ]: value } );

		return (
			<PluginDocumentSettingPanel
				name="sgs-post-review-panel"
				title={ __( 'Expert review', 'sgs-blocks' ) }
			>
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'Reviewed by', 'sgs-blocks' ) }
					help={ __(
						'The person who checked this post. Search engines are told about the review only when a name and a date are set.',
						'sgs-blocks'
					) }
					value={ meta[ NAME ] || '' }
					onChange={ set( NAME ) }
				/>
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'Their role', 'sgs-blocks' ) }
					help={ __( 'For example "IBCLC lactation consultant".', 'sgs-blocks' ) }
					value={ meta[ ROLE ] || '' }
					onChange={ set( ROLE ) }
				/>
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					type="date"
					label={ __( 'Date reviewed', 'sgs-blocks' ) }
					value={ meta[ DATE ] || '' }
					onChange={ set( DATE ) }
				/>
			</PluginDocumentSettingPanel>
		);
	};

	registerPlugin( 'sgs-post-review-panel', {
		render: SgsPostReviewPanel,
	} );
}

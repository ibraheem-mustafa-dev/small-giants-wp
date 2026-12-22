/**
 * Editor-only "Preview drawer open" state shared by the blocks that own a drawer
 * (sgs/nav-drawer, sgs/cart).
 *
 * This hook holds the session-only open state and returns the inspector panel that flips
 * it. The state is never serialised. A menu drawer starts open, because its contents are
 * what the operator came to edit; a bag drawer starts closed, because its preview floats
 * over the header it belongs to.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { PanelBody, ToggleControl } from '@wordpress/components';

/**
 * @param {Object}  [options]
 * @param {string}  [options.title]     Inspector panel title.
 * @param {string}  [options.help]      Help text under the toggle.
 * @param {boolean} [options.startOpen] Whether the preview is open when the editor loads.
 * @return {Array} [ previewOpen, control ] where control is the inspector PanelBody to render inside InspectorControls.
 */
export default function useDrawerPreviewToggle( { title, help, startOpen = false } = {} ) {
	const [ previewOpen, setPreviewOpen ] = useState( startOpen );
	const control = (
		<PanelBody initialOpen={ false } title={ title || __( 'Drawer', 'sgs-blocks' ) }>
			<ToggleControl
				label={ __( 'Preview drawer open', 'sgs-blocks' ) }
				help={
					help ||
					__(
						'Shows the drawer open in the editor so you can edit its contents. Affects this editing session only — it is not saved and does not change the site.',
						'sgs-blocks'
					)
				}
				checked={ previewOpen }
				onChange={ setPreviewOpen }
				__nextHasNoMarginBottom
			/>
		</PanelBody>
	);
	return [ previewOpen, control ];
}

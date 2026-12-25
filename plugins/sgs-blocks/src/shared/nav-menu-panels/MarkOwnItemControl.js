/**
 * SGS Nav Bar / Drawer Menu (shared) - the "Mark the page's own item" switch.
 *
 * A page names the menu item it belongs to in its own "Current menu item" document setting
 * (`src/blocks/extensions/nav-current-item-panel.js`, post meta `sgs_nav_current_item`). With this switch on, the menu marks that
 * item as the current page, ahead of a link that only names the page's address (a product page that belongs to Shop). Off by
 * default and stored no default, so a menu that never turns it on renders exactly as before.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { ToggleControl } from '@wordpress/components';

/**
 * @param {Object}   root0                 Props.
 * @param {boolean}  root0.markPageOwnItem The block's `markPageOwnItem` attribute.
 * @param {Function} root0.setAttributes   The block's attribute setter.
 */
export default function MarkOwnItemControl( {
	markPageOwnItem,
	setAttributes,
} ) {
	return (
		<ToggleControl
			label={ __( 'Mark the page’s own item', 'sgs-blocks' ) }
			help={ __(
				'A page, post or product can say which menu item it belongs to (Document settings, Current menu item). That item then shows as the current page, even where another link of the menu points at the page. Off: only a link to the page’s own address does.',
				'sgs-blocks'
			) }
			checked={ !! markPageOwnItem }
			onChange={ ( value ) =>
				setAttributes( { markPageOwnItem: value ? true : undefined } )
			}
			__nextHasNoMarginBottom
		/>
	);
}

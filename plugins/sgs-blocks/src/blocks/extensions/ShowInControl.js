/**
 * "Show in" — the `sgsShowIn` control.
 *
 * Rendered under the device toggles in conditional-visibility.js, and only for a
 * block inside an `sgs/mega-panel`: a mega menu prints its panel twice (the nav
 * bar's dropdown and the drawer's copy), and this setting lets one part of the
 * panel belong to one of the two. Outside a mega panel there is no second copy
 * to choose between, so the control is hidden. The panel block itself (the top
 * of the mega menu) never shows it.
 *
 * @package SGS\Blocks
 */
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { SelectControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

/**
 * @param {Object}   props               Component props.
 * @param {string}   props.clientId      The block's client id.
 * @param {string}   props.value         Stored `sgsShowIn`.
 * @param {Function} props.setAttributes Block attribute setter.
 * @return {Element|null} The control, or null outside a mega panel.
 */
export default function ShowInControl( { clientId, value, setAttributes } ) {
	const inMegaPanel = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlockParentsByBlockName(
				clientId,
				'sgs/mega-panel'
			).length > 0,
		[ clientId ]
	);

	if ( ! inMegaPanel ) {
		return null;
	}

	return (
		<SelectControl
			label={ __( 'Show in', 'sgs-blocks' ) }
			help={ __(
				'A mega menu prints in the nav bar and again in the mobile drawer. Choose one to print this part there only; the other place leaves it out of the page.',
				'sgs-blocks'
			) }
			value={ 'bar' === value || 'drawer' === value ? value : '' }
			options={ [
				{ label: __( 'Nav bar and drawer', 'sgs-blocks' ), value: '' },
				{ label: __( 'Nav bar only', 'sgs-blocks' ), value: 'bar' },
				{ label: __( 'Drawer only', 'sgs-blocks' ), value: 'drawer' },
			] }
			onChange={ ( next ) => setAttributes( { sgsShowIn: next } ) }
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		/>
	);
}

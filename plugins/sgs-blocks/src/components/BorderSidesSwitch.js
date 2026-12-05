/**
 * BorderSidesSwitch: the linked/unlinked sides toggle for a border's style and colour, drawn as the width's own
 * (`SgsBoxControl`'s link button on the label line). Linked, one choice covers every side; unlinked, a row of four side
 * buttons names the side the style and colour below it edit. The device is the editor's one global device toggle
 * (`ResponsiveControl` reads it); this component draws no device switcher of its own, it only names the device the choice
 * lands on.
 *
 * @package SGS\Blocks
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import {
	link as linkIcon,
	linkOff as linkOffIcon,
	sidesTop,
	sidesRight,
	sidesBottom,
	sidesLeft,
} from '@wordpress/icons';
import { ToggleGroupControl, ToggleGroupControlOptionIcon } from './primitives';

const SIDE_CHOICES = [
	{ value: 'top', label: __( 'Top', 'sgs-blocks' ), icon: sidesTop },
	{ value: 'right', label: __( 'Right', 'sgs-blocks' ), icon: sidesRight },
	{ value: 'bottom', label: __( 'Bottom', 'sgs-blocks' ), icon: sidesBottom },
	{ value: 'left', label: __( 'Left', 'sgs-blocks' ), icon: sidesLeft },
];

const DEVICE_LABELS = {
	desktop: __( 'Desktop', 'sgs-blocks' ),
	tablet: __( 'Tablet', 'sgs-blocks' ),
	mobile: __( 'Mobile', 'sgs-blocks' ),
};

/**
 * @param {Object}   props
 * @param {boolean}  props.linked         True while one choice covers every side.
 * @param {Function} props.onLinkedChange Receives the next linked state.
 * @param {string}   props.side           The side an unlinked choice edits: 'top' | 'right' | 'bottom' | 'left'.
 * @param {Function} props.onSideChange   Receives the side picked.
 * @param {string}   [props.device]       The device the choice lands on, named in the heading ('desktop' | 'tablet' | 'mobile').
 * @return {JSX.Element} The toggle row.
 */
export default function BorderSidesSwitch( {
	linked,
	onLinkedChange,
	side,
	onSideChange,
	device = 'desktop',
} ) {
	return (
		<div className="sgs-border-sides">
			<div
				className="sgs-border-sides__header"
				style={ {
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'space-between',
				} }
			>
				<span className="sgs-border-sides__label">
					{ sprintf(
						/* translators: %s: device name (Desktop, Tablet or Mobile). */
						__( 'Sides (%s)', 'sgs-blocks' ),
						DEVICE_LABELS[ device ] || DEVICE_LABELS.desktop
					) }
				</span>
				<Button
					size="small"
					icon={ linked ? linkIcon : linkOffIcon }
					iconSize={ 24 }
					label={
						linked
							? __( 'Unlink sides', 'sgs-blocks' )
							: __( 'Link sides', 'sgs-blocks' )
					}
					onClick={ () => onLinkedChange( ! linked ) }
				/>
			</div>
			{ ! linked && (
				<ToggleGroupControl
					label={ __( 'Side', 'sgs-blocks' ) }
					hideLabelFromVision
					value={ side }
					onChange={ ( next ) => next && onSideChange( next ) }
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					{ SIDE_CHOICES.map( ( choice ) => (
						<ToggleGroupControlOptionIcon
							key={ choice.value }
							value={ choice.value }
							icon={ choice.icon }
							label={ choice.label }
						/>
					) ) }
				</ToggleGroupControl>
			) }
		</div>
	);
}

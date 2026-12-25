/**
 * The carousel package's header arrows row (`arrowPlacement: header`) on the editor canvas: the two arrows, inert, in one
 * row above the track, with the row's distance from the track, the space between the arrows and its place along the track
 * at the previewed device. The canvas twin of sgs_carousel_arrows_row() and sgs_carousel_arrows_header_css()
 * (includes/helpers-carousel-arrows.php); src/shared/carousel/arrows-row.css paints the row in both places.
 *
 * @package
 */
import { sgsLengthPreview } from '../utils';
import { resolveResponsiveTier } from '../utils/responsive';

// `end` is the stylesheet's own place, so it states nothing.
const PLACES = {
	start: { insetInlineStart: 0, insetInlineEnd: 'auto' },
	center: {
		insetInlineStart: '50%',
		insetInlineEnd: 'auto',
		translate: '-50% 0',
	},
};

/**
 * @param {Object}  props
 * @param {Object}  props.attributes  Block attributes.
 * @param {string}  props.tier        The previewed device.
 * @param {boolean} props.show        Whether the block draws its arrows at all.
 * @param {string}  [props.className] The block's own class on the row.
 * @param {Element} props.children    The two arrows.
 */
export default function CarouselArrowsRowPreview( {
	attributes,
	tier,
	show,
	className,
	children,
} ) {
	const {
		arrowPlacement,
		arrowHeaderGap,
		arrowHeaderSpacing,
		arrowHeaderAlign,
	} = attributes;
	if ( 'header' !== arrowPlacement || ! show ) {
		return null;
	}
	return (
		<div
			className={ [ 'sgs-carousel-arrows', className ]
				.filter( Boolean )
				.join( ' ' ) }
			style={ {
				...PLACES[
					resolveResponsiveTier( arrowHeaderAlign, tier )?.value
				],
				marginBottom: arrowHeaderGap
					? sgsLengthPreview( arrowHeaderGap )
					: undefined,
				columnGap: arrowHeaderSpacing
					? sgsLengthPreview( arrowHeaderSpacing )
					: undefined,
				pointerEvents: 'none',
			} }
			aria-hidden="true"
		>
			{ children }
		</div>
	);
}

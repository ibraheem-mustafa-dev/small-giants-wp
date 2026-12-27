/**
 * Editor-canvas preview of sgs/choice-flow-question's heading and intro, in
 * the classes render.php emits (`__title--w{weight}` from
 * `sgs_choice_flow_question_title_weight_class()`, `__intro--w{n}` from
 * `sgs_choice_flow_question_intro_html()`), so style.css paints the weight and
 * the intro width exactly as the front end does. The intro width rules apply
 * under the showcase flow, whose class the parent flow's canvas carries.
 *
 * The option description line's canvas twin (`OptionDescriptionStyle` + `OptionDescriptionPreview`) mirrors
 * `helpers-description-style.php`: the same span, its typography as one scoped rule, its colour on the span.
 *
 * @package SGS\Blocks
 */

import { __, sprintf } from '@wordpress/i18n';
import { useSettings } from '@wordpress/block-editor';
import {
	colourVar,
	textPaintPreview,
	typographyPreviewCss,
	usePreviewTier,
} from '../../utils';

import AuthoredText from '../../components/AuthoredText';
const TITLE_WEIGHTS = [ '400', '500', '600', '700', '800' ];
const INTRO_WIDTHS = [ '52', '56', '58', '60', '64', 'none' ];

/**
 * @param {Object} props            Component props.
 * @param {Object} props.attributes Block attributes.
 * @return {JSX.Element} The heading and intro preview.
 */
export default function QuestionPreview( { attributes } ) {
	const {
		question,
		intro,
		questionFontWeight,
		introWidth,
		answersMin,
		answersMax,
		priceGroup,
		productAttribute,
	} = attributes;
	const multi = ! priceGroup && ! productAttribute && answersMax > 1;
	const weight = TITLE_WEIGHTS.includes( questionFontWeight )
		? questionFontWeight
		: '700';
	const introText = ( intro || '' ).trim();
	const introClass = INTRO_WIDTHS.includes( introWidth )
		? ` sgs-choice-flow-question__intro--w${ introWidth }`
		: '';

	return (
		<>
			{ question && (
				<h3
					className={ `sgs-choice-flow-question__title sgs-choice-flow-question__title--w${ weight }` }
				>
					<AuthoredText value={ question } />
				</h3>
			) }
			{ introText && (
				<AuthoredText
					as="p"
					className={ `sgs-choice-flow-question__intro${ introClass }` }
					value={ introText }
				/>
			) }
			{ multi && (
				<p className="sgs-choice-flow-question__limit-message">
					{ sprintf(
						/* translators: 1: the fewest answers, 2: the most answers */
						__(
							'Shoppers pick %1$d to %2$d answers.',
							'sgs-blocks'
						),
						Math.min( answersMin || 1, answersMax ),
						answersMax
					) }
				</p>
			) }
		</>
	);
}

/**
 * The scoped canvas rules for the option description typography and the intro's colour.
 *
 * @param {Object} props
 * @param {Object} props.attributes Block attributes.
 * @param {string} props.clientId   The block's client id, for the canvas selector.
 * @return {JSX.Element|null} A style element, or null when nothing is set.
 */
export function OptionDescriptionStyle( { attributes, clientId } ) {
	const previewTier = usePreviewTier();
	const introColour = colourVar( attributes.introColour );
	const css = [
		typographyPreviewCss(
			attributes,
			'optionDescription',
			`#block-${ clientId } .sgs-choice-flow-question__option-description`,
			previewTier
		),
		introColour &&
			`#block-${ clientId } .sgs-choice-flow-question__intro{color:${ introColour };}`,
	]
		.filter( Boolean )
		.join( '' );
	return css ? <style>{ css }</style> : null;
}

/**
 * One option's description span, in the class render.php prints, cut at the same 140 characters.
 *
 * @param {Object} props
 * @param {string} props.description The option's description.
 * @param {string} props.colour      The `optionDescriptionColour` value.
 * @return {JSX.Element|null} The span, or null for a blank description.
 */
export function OptionDescriptionPreview( { description, colour } ) {
	const [ palette ] = useSettings( 'color.palette' );
	if ( ! description ) {
		return null;
	}
	return (
		<span
			className="sgs-choice-flow-question__option-description"
			style={ textPaintPreview( colour, '', palette ) }
		>
			{ Array.from( description ).slice( 0, 140 ).join( '' ) }
		</span>
	);
}

/**
 * One option's badge tag, in the class render.php prints, cut at the same 20 characters, painted with the block's
 * badge fill and text colours (the stylesheet's own paint shows for an empty colour).
 *
 * @param {Object} props
 * @param {string} props.badge      The option's badge text.
 * @param {string} props.fill       The `optionBadgeColour` value.
 * @param {string} props.textColour The `optionBadgeTextColour` value.
 * @return {JSX.Element|null} The span, or null for a blank badge.
 */
export function OptionBadgePreview( { badge, fill, textColour } ) {
	const [ palette ] = useSettings( 'color.palette' );
	if ( ! badge ) {
		return null;
	}
	const fillPaint = textPaintPreview( fill, '', palette );
	const style = {
		...textPaintPreview( textColour, '', palette ),
		position: 'static',
		marginLeft: '8px',
	};
	if ( fillPaint.color ) {
		style.backgroundColor = fillPaint.color;
	}
	return (
		<span
			className="sgs-choice-flow-question__option-badge"
			style={ style }
		>
			{ Array.from( badge ).slice( 0, 20 ).join( '' ) }
		</span>
	);
}

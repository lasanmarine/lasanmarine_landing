<?php
/**
 * SE Reel — default appearance.
 *
 * @var object $data
 * @var bool   $is_preview
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
?>
<section class="<?php echo esc_attr( $data->module_class ); ?>" data-se-grow<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<?php /* The panel is pinned while the section scrolls past, and opens from an inset card to the full screen (se-grow.js sets --g, 0 → 1). */ ?>
	<div class="se-reel__stick">
	<div class="se-reel__panel">
		<canvas class="se-reel__canvas" data-se-scan data-mode="reel" data-hull="<?php echo esc_url( get_template_directory_uri() . '/assets/data/hull-kh2.json' ); ?>" aria-hidden="true"></canvas>
		<ol class="se-reel__stages" aria-hidden="true">
			<li data-se-stage="0">Point cloud</li>
			<li data-se-stage="1">Fit surfaces</li>
			<li data-se-stage="2">CAD model</li>
		</ol>
		<?php if ( '' !== $data->caption ) : ?>
			<p class="se-reel__caption"><?php echo esc_html( $data->caption ); ?></p>
		<?php endif; ?>
	</div>
	</div>
</section>

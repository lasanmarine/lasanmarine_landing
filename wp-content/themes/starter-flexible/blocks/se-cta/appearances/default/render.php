<?php
/**
 * SE CTA — default appearance.
 *
 * @var object $data
 * @var bool   $is_preview
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( empty( $data->should_render ) ) {
	if ( $is_preview ) {
		printf( '<div class="module-placeholder">%s</div>', esc_html__( 'Fill in the block in the sidebar.', 'starter-flexible' ) );
	}
	return;
}
?><section class="<?php echo esc_attr( $data->module_class ); ?>" data-se-grow<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<?php /* Pinned while the section passes; opens from a card to the full screen (se-grow.js, --g). */ ?>
	<div class="se-cta__stick">
		<div class="se-cta__panel">
			<canvas class="se-cta__dots" data-se-dots aria-hidden="true"></canvas>
			<h2 class="se-cta__title" data-se-words><?php echo esc_html( $data->heading ); ?></h2>
			<?php if ( '' !== trim( (string) $data->lead ) ) : ?>
				<p class="se-intro"><?php echo esc_html( $data->lead ); ?></p>
			<?php endif; ?>
			<div class="se-actions">
				<?php echo $data->primary_html . $data->secondary_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</div>
			<?php if ( '' !== $data->email ) : ?>
				<p class="se-cta__mail">or write to <a href="mailto:<?php echo esc_attr( $data->email ); ?>"><?php echo esc_html( $data->email ); ?></a> — an engineer replies, not a sales team.</p>
			<?php endif; ?>
		</div>
	</div>
</section>

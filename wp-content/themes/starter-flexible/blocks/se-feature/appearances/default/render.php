<?php
/**
 * SE Feature — default appearance.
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
?><section class="<?php echo esc_attr( $data->module_class ); ?>"<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<div class="se-wrap se-feature__grid">
		<div class="se-feature__copy" data-reveal>
			<?php if ( '' !== trim( (string) $data->label ) ) : ?>
				<p class="se-kicker"><?php echo esc_html( $data->label ); ?></p>
			<?php endif; ?>
			<h2 class="se-h2" data-se-words><?php echo esc_html( $data->heading ); ?></h2>
			<?php foreach ( $data->paragraphs as $paragraph ) : ?>
				<p class="se-body"><?php echo esc_html( $paragraph ); ?></p>
			<?php endforeach; ?>
			<?php if ( $data->points ) : ?>
				<ul class="se-points">
					<?php foreach ( $data->points as $point ) : ?>
						<li><?php echo esc_html( $point ); ?></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
			<?php if ( $data->link_html ) : ?>
				<div class="se-actions"><?php echo $data->link_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
			<?php endif; ?>
		</div>
		<?php if ( 'none' !== $data->visual ) : ?>
			<div class="se-feature__visual" data-reveal>
				<div data-se-tilt>
					<?php get_template_part( 'template-parts/se/visual', null, array( 'kind' => $data->visual ) ); ?>
				</div>
			</div>
		<?php endif; ?>
	</div>
</section>

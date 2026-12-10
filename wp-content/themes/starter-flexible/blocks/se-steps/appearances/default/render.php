<?php
/**
 * SE Steps — default appearance.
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
?><section class="<?php echo esc_attr( $data->module_class ); ?>" data-se-hscroll<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<div class="se-steps__stick">
		<div class="se-wrap">
			<header class="se-head" data-reveal>
				<?php if ( '' !== trim( (string) $data->label ) ) : ?>
					<p class="se-kicker"><?php echo esc_html( $data->label ); ?></p>
				<?php endif; ?>
				<?php if ( '' !== trim( (string) $data->heading ) ) : ?>
					<h2 class="se-h2" data-se-words><?php echo esc_html( $data->heading ); ?></h2>
				<?php endif; ?>
				<?php if ( '' !== trim( (string) $data->intro ) ) : ?>
					<p class="se-intro"><?php echo esc_html( $data->intro ); ?></p>
				<?php endif; ?>
			</header>
		</div>
		<div class="se-steps__view se-wrap">
			<ol class="se-steps__list" data-reveal-stagger>
				<?php foreach ( $data->items as $i => $item ) : ?>
					<li class="se-step">
						<span class="se-step__num" aria-hidden="true"><?php echo esc_html( sprintf( '%02d', $i + 1 ) ); ?></span>
						<h3 class="se-step__title"><?php echo esc_html( $item['title'] ); ?></h3>
						<?php if ( '' !== $item['desc'] ) : ?>
							<p class="se-step__desc"><?php echo esc_html( $item['desc'] ); ?></p>
						<?php endif; ?>
					</li>
				<?php endforeach; ?>
			</ol>
		</div>
	</div>
</section>

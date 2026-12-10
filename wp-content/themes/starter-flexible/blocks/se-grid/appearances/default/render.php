<?php
/**
 * SE Grid — default appearance.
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
	<div class="se-wrap">
		<?php if ( '' !== trim( $data->heading . $data->label . $data->intro ) ) : ?>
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
		<?php endif; ?>
		<ul class="se-cards se-cards--<?php echo esc_attr( (string) $data->columns ); ?>" data-reveal-stagger>
			<?php foreach ( $data->items as $item ) : ?>
				<li class="se-card" data-se-spot>
					<?php if ( '' !== $item['tag'] ) : ?>
						<span class="se-card__tag"><?php echo esc_html( $item['tag'] ); ?></span>
					<?php endif; ?>
					<h3 class="se-card__title"><?php echo esc_html( $item['title'] ); ?></h3>
					<?php if ( '' !== $item['desc'] ) : ?>
						<p class="se-card__desc"><?php echo esc_html( $item['desc'] ); ?></p>
					<?php endif; ?>
					<?php if ( $item['points'] ) : ?>
						<ul class="se-card__points">
							<?php foreach ( $item['points'] as $point ) : ?>
								<li><?php echo esc_html( $point ); ?></li>
							<?php endforeach; ?>
						</ul>
					<?php endif; ?>
					<?php if ( $item['link_html'] ) : ?>
						<div class="se-card__link"><?php echo $item['link_html']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
					<?php endif; ?>
				</li>
			<?php endforeach; ?>
		</ul>
	</div>
</section>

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
		<?php if ( 'stack' === $data->layout ) : ?>
			<?php /* Stacking cards: each pinned in turn, the next sliding over it (se-stack.js sets --p on the covered one). */ ?>
			<ol class="se-stack" data-se-stack>
				<?php foreach ( $data->items as $i => $item ) : ?>
					<li class="se-stack__card" style="--i: <?php echo (int) $i; ?>">
						<div class="se-stack__copy">
							<span class="se-stack__num" aria-hidden="true"><?php echo esc_html( sprintf( '%02d', $i + 1 ) ); ?></span>
							<h3 class="se-stack__title"><?php echo esc_html( $item['title'] ); ?></h3>
							<?php if ( '' !== $item['desc'] ) : ?>
								<p class="se-stack__desc"><?php echo esc_html( $item['desc'] ); ?></p>
							<?php endif; ?>
							<?php if ( $item['points'] ) : ?>
								<ul class="se-card__points">
									<?php foreach ( $item['points'] as $point ) : ?>
										<li><?php echo esc_html( $point ); ?></li>
									<?php endforeach; ?>
								</ul>
							<?php endif; ?>
							<?php if ( $item['link_html'] ) : ?>
								<div class="se-stack__link"><?php echo $item['link_html']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
							<?php endif; ?>
						</div>
						<div class="se-stack__art" aria-hidden="true">
							<span class="se-stack__big"><?php echo esc_html( sprintf( '%02d', $i + 1 ) ); ?></span>
							<?php if ( '' !== $item['icon'] ) : ?>
								<span class="se-stack__icon"><?php echo starter_flexible_se_icon( $item['icon'], 56 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
							<?php endif; ?>
						</div>
					</li>
				<?php endforeach; ?>
			</ol>
		<?php else : ?>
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
		<?php endif; ?>
	</div>
</section>

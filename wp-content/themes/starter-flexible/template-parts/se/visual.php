<?php
/**
 * The live illustrations of the Software Engineering pages. Decorative: each
 * one is hidden from screen readers, and the text beside it says the same.
 *
 * scan / viz — a hull drawn on a canvas (fe/src/behaviours/se-scan.js): a
 *              scanned point cloud resolving into fair lines, or a turning
 *              wireframe.
 * cad, sim, web, ai — abstract product windows in light skeleton form (no
 *              words): a node graph with pulses, code bars and a curve that
 *              draws itself, a dashboard with moving progress, an agent's
 *              steps arriving in turn.
 *
 * @var array $args kind, hero.
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kind = (string) ( $args['kind'] ?? 'scan' );
$hero = ! empty( $args['hero'] );

// The window bar: three dots and a blank title pill (no words, like the rest).
$bar = static function ( string $title = '' ): void {
	echo '<div class="se-win__bar"><i></i><i></i><i></i><b class="se-win__title"></b></div>';
};
?>
<div class="se-vis se-vis--<?php echo esc_attr( $kind ); ?><?php echo $hero ? ' se-vis--hero' : ''; ?>" aria-hidden="true">
	<?php if ( 'scan' === $kind || 'viz' === $kind ) : ?>
		<div class="se-win">
			<?php $bar( 'scan' === $kind ? 'hull_scan.e57 → hull.3dm' : 'viewer · hull.glb' ); ?>
			<div class="se-win__body se-scan">
				<?php starter_flexible_fx( 'hull', 'se-scan__canvas', array( 'mode' => 'scan' === $kind ? 'scan' : 'wire', 'hull' => get_template_directory_uri() . '/assets/data/hull-kh2.json' ) ); ?>
				<?php if ( 'scan' === $kind ) : ?>
					<ol class="se-stages">
						<li data-se-stage="0"><b>01</b> Point cloud</li>
						<li data-se-stage="1"><b>02</b> Fit surfaces</li>
						<li data-se-stage="2"><b>03</b> CAD model</li>
					</ol>
				<?php else : ?>
					<div class="se-scan__hud"><span></span><span></span><span></span></div>
				<?php endif; ?>
			</div>
		</div>

	<?php elseif ( 'cad' === $kind ) : ?>
		<div class="sx-win">
			<div class="sx-bar"><i></i><i></i><i></i><b></b></div>
			<div class="sx-body sx-graph">
				<svg viewBox="0 0 520 230" class="sx-graph__svg">
					<g class="sx-wires">
						<path d="M120 58 C165 58 165 112 210 112" /><path d="M120 172 C165 172 165 128 210 128" />
						<path d="M310 112 C345 112 345 62 390 62" /><path d="M310 128 C345 128 345 178 390 178" />
					</g>
					<g class="sx-pulses">
						<path d="M120 58 C165 58 165 112 210 112" /><path d="M120 172 C165 172 165 128 210 128" />
						<path d="M310 112 C345 112 345 62 390 62" /><path d="M310 128 C345 128 345 178 390 178" />
					</g>
					<g class="sx-nodes">
						<g transform="translate(20 34)"><rect width="100" height="48" rx="14" /><rect class="sk" x="16" y="15" width="54" height="7" rx="3.5" /><rect class="sk sk--soft" x="16" y="28" width="34" height="6" rx="3" /><circle class="port" cx="100" cy="24" r="4" /></g>
						<g transform="translate(20 148)"><rect width="100" height="48" rx="14" /><rect class="sk" x="16" y="15" width="44" height="7" rx="3.5" /><rect class="sk sk--soft" x="16" y="28" width="58" height="6" rx="3" /><circle class="port" cx="100" cy="24" r="4" /></g>
						<g transform="translate(210 88)" class="is-core"><rect width="100" height="64" rx="16" /><rect class="sk sk--hot" x="16" y="18" width="62" height="8" rx="4" /><rect class="sk sk--soft" x="16" y="34" width="40" height="6" rx="3" /><rect class="sk sk--soft" x="16" y="45" width="52" height="6" rx="3" /></g>
						<g transform="translate(390 38)"><rect width="110" height="48" rx="14" /><rect class="sk" x="16" y="15" width="64" height="7" rx="3.5" /><rect class="sk sk--soft" x="16" y="28" width="40" height="6" rx="3" /><circle class="port" cx="0" cy="24" r="4" /></g>
						<g transform="translate(390 154)"><rect width="110" height="48" rx="14" /><rect class="sk" x="16" y="15" width="50" height="7" rx="3.5" /><rect class="sk sk--soft" x="16" y="28" width="66" height="6" rx="3" /><circle class="port" cx="0" cy="24" r="4" /></g>
					</g>
				</svg>
				<div class="sx-code">
					<span style="--w:18%" class="t-k"></span><span style="--w:30%"></span><span style="--w:16%" class="t-f"></span>
					<br><span style="--w:10%" class="t-k"></span><span style="--w:22%"></span><span style="--w:26%" class="t-s"></span>
					<br><span style="--w:6%" class="t-pad"></span><span style="--w:34%" class="t-f"></span><span style="--w:20%"></span>
				</div>
			</div>
		</div>

	<?php elseif ( 'sim' === $kind ) : ?>
		<div class="sx-win">
			<div class="sx-bar"><i></i><i></i><i></i><b></b></div>
			<div class="sx-body sx-sim">
				<div class="sx-code">
					<span style="--w:12%" class="t-k"></span><span style="--w:28%" class="t-f"></span><span style="--w:18%"></span>
					<br><span style="--w:6%" class="t-pad"></span><span style="--w:10%" class="t-k"></span><span style="--w:36%"></span>
					<br><span style="--w:12%" class="t-pad"></span><span style="--w:30%" class="t-f"></span><span style="--w:14%" class="t-n"></span>
					<br><span style="--w:22%" class="t-c"></span><span style="--w:30%" class="t-c"></span>
				</div>
				<svg viewBox="0 0 300 150" class="sx-chart">
					<path class="sx-chart__grid" d="M20 130 H290 M20 95 H290 M20 60 H290 M20 25 H290" />
					<path class="sx-chart__area" d="M20 130 C60 112 92 62 132 40 C168 22 196 26 222 52 C248 82 270 112 290 130 Z" />
					<path class="sx-chart__curve" d="M20 130 C60 112 92 62 132 40 C168 22 196 26 222 52 C248 82 270 112 290 130" />
					<path class="sx-chart__limit" d="M20 104 H290" />
					<circle class="sx-chart__dot" cx="172" cy="28" r="5" />
				</svg>
			</div>
		</div>

	<?php elseif ( 'web' === $kind ) : ?>
		<div class="sx-win">
			<div class="sx-bar"><i></i><i></i><i></i><b></b></div>
			<div class="sx-body sx-app">
				<aside class="sx-app__side"><span class="is-on"></span><span></span><span></span><span></span><span></span></aside>
				<div class="sx-app__main">
					<div class="sx-app__tiles">
						<div><i style="--c:#0a72c8"></i><b style="--w:46%"></b><em style="--w:70%"></em></div>
						<div><i style="--c:#4da3e8"></i><b style="--w:30%"></b><em style="--w:58%"></em></div>
						<div><i style="--c:#123a86"></i><b style="--w:22%"></b><em style="--w:64%"></em></div>
					</div>
					<div class="sx-app__rows">
						<div style="--p:62%"><i></i><b style="--w:44%"></b><em class="st-a"></em><u></u></div>
						<div style="--p:84%"><i></i><b style="--w:56%"></b><em class="st-b"></em><u></u></div>
						<div style="--p:100%"><i></i><b style="--w:38%"></b><em class="st-c"></em><u></u></div>
						<div style="--p:36%"><i></i><b style="--w:50%"></b><em class="st-a"></em><u></u></div>
					</div>
					<div class="sx-app__bars"><i style="--h:40%"></i><i style="--h:65%"></i><i style="--h:52%"></i><i style="--h:80%"></i><i style="--h:70%"></i><i style="--h:92%"></i><i style="--h:76%"></i></div>
				</div>
			</div>
		</div>

	<?php elseif ( 'ai' === $kind ) : ?>
		<div class="sx-win">
			<div class="sx-bar"><i></i><i></i><i></i><b></b></div>
			<div class="sx-body sx-agent">
				<div class="sx-agent__ask"><b style="--w:92%"></b><b style="--w:64%"></b></div>
				<ol class="sx-agent__trace">
					<li><i style="--c:#0a72c8"></i><b style="--w:58%"></b></li>
					<li><i style="--c:#4da3e8"></i><b style="--w:72%"></b></li>
					<li><i style="--c:#14c8c8"></i><b style="--w:48%"></b></li>
					<li><i style="--c:#123a86"></i><b style="--w:64%"></b></li>
					<li class="is-wait"><i style="--c:#0b1b4c"></i><b style="--w:40%"></b><span class="sx-caret"></span></li>
				</ol>
			</div>
		</div>
	<?php endif; ?>
</div>

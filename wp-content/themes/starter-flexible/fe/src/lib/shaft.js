// Propeller shaft. Shared by the Shaft Diameter tool and the Design Brief so
// they never differ.
//   n = n_e / i          propeller rpm from engine rpm over the gearbox ratio
//   D = k3 · ∛(P / n)    minimum diameter in mm, P in kW, to 0.01 mm
// k3 follows the vessel's length, whatever the shaft is made of.
import { round } from './format';

export const K3_OVER_15M = 98.8;
export const K3_UP_TO_15M = 100;

/** k3 for a vessel's length in metres; exactly 15 m takes the larger factor. */
export function k3ForLength(length) {
	if (!(length > 0)) return null;
	return length > 15 ? K3_OVER_15M : K3_UP_TO_15M;
}

export function propellerRpm(engineRpm, ratio) {
	return engineRpm > 0 && ratio > 0 ? engineRpm / ratio : null;
}

/** Pass the propeller rpm unrounded: only the diameter itself is rounded. */
export function shaftDiameter(powerKw, propRpm, k3) {
	return powerKw > 0 && propRpm > 0 && k3 > 0 ? round(k3 * Math.cbrt(powerKw / propRpm), 2) : null;
}

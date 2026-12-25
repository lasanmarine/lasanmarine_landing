import { describe, it, expect } from 'vitest';
import { k3For, propellerRpm, shaftDiameter } from '../src/lib/shaft';
import { toNumber, round, plainNumber } from '../src/lib/format';
import { slugify } from '../src/lib/slug';

describe('shaft', () => {
	it('propeller rpm is engine rpm over the ratio', () => {
		expect(propellerRpm(1800, 3)).toBe(600);
		expect(propellerRpm(1800, 0)).toBeNull();
		expect(propellerRpm(0, 2)).toBeNull();
	});

	it('k3 is 100 under 15 m, the material\'s from 15 m', () => {
		expect(k3For(14.99, 119.7)).toBe(100);
		expect(k3For(15, 119.7)).toBe(119.7);
		expect(k3For(20, null)).toBeNull();
		expect(k3For(0, 98.8)).toBeNull();
		expect(k3For(NaN, 98.8)).toBeNull();
	});

	it('d = k3 · ∛(P/n), to 0.01 mm like the office workbook', () => {
		const n = propellerRpm(2200, 2.4);
		expect(shaftDiameter(163, n, k3For(20, 98.8))).toBe(55.56);
		expect(shaftDiameter(163, n, k3For(12))).toBe(56.23);
		expect(shaftDiameter(750, 0, 100)).toBeNull();
		expect(shaftDiameter(0, 600, 100)).toBeNull();
	});
});

describe('format', () => {
	it('reads number fields, empty as null', () => {
		expect(toNumber('')).toBeNull();
		expect(toNumber(null)).toBeNull();
		expect(toNumber('abc')).toBeNull();
		expect(toNumber('12.5')).toBe(12.5);
		expect(toNumber(0)).toBe(0);
	});

	it('rounds and prints plain numbers without grouping', () => {
		expect(round(1.2345, 2)).toBe(1.23);
		expect(plainNumber(1234567.891, 2)).not.toMatch(/[,.\s]\d{3}[,.\s]/);
	});
});

describe('slug', () => {
	it('drops Vietnamese marks', () => {
		expect(slugify('Đội ngũ kỹ sư')).toBe('doi-ngu-ky-su');
	});
});

import test from 'node:test';
import assert from 'node:assert';
import { popularityScore, trendingScore, decayFactor, qualifiesForTrending, startOfUtcDay, round } from '../data/scoreMath.js';

test('popularity score: 42 reviews, 130 saves, 310 likes = 910', () => {
    assert.strictEqual(popularityScore(42, 130, 310), 910);
});

test('trending score: 96.4 / (38.5 + 5) = 2.216', () => {
    assert.strictEqual(round(trendingScore(96.4, 38.5)), 2.216);
});

test('decay: full weight today, half after 48 hours, quarter after 96', () => {
    assert.strictEqual(decayFactor(0), 1);
    assert.strictEqual(decayFactor(48), 0.5);
    assert.strictEqual(decayFactor(96), 0.25);
});

test('the +5 keeps a brand new location below an established one with momentum', () => {
    const brandNew = trendingScore(9, 0);
    const established = trendingScore(120, 30);
    assert.ok(brandNew < established);
});

test('trending needs 10 interactions AND 5 unique users', () => {
    assert.strictEqual(qualifiesForTrending(10, 5), true);
    assert.strictEqual(qualifiesForTrending(9, 5), false);
    assert.strictEqual(qualifiesForTrending(10, 4), false);
});

test('start of day is midnight UTC', () => {
    const day = startOfUtcDay(new Date('2026-11-12T14:32:08Z'));
    assert.strictEqual(day.toISOString(), '2026-11-12T00:00:00.000Z');
});

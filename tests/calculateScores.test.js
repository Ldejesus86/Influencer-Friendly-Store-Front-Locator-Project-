import test from 'node:test';
import assert from 'node:assert';
import { calculateScores } from '../data/scoreRefreshService.js';

const now = new Date('2026-12-15T12:00:00Z');
const HOUR = 60 * 60 * 1000;

// Makes one fake interaction that happened "hoursAgo" hours before now
let userCounter = 0;
const makeItem = (actionType, hoursAgo, rating = null) => {
    userCounter++;
    return {
        userId: `user${userCounter}`,
        actionType: actionType,
        rating: rating,
        createdAt: new Date(now.getTime() - hoursAgo * HOUR),
        isActive: true,
        userFlagged: false
    };
};

test('popularity counts reviews, saves and likes (2 reviews, 3 saves, 4 likes = 23)', () => {
    const items = [];
    for (let i = 0; i < 2; i++) items.push(makeItem('review', 1, 5));
    for (let i = 0; i < 3; i++) items.push(makeItem('save', 1));
    for (let i = 0; i < 4; i++) items.push(makeItem('like', 1));

    const scores = calculateScores(items, now);
    assert.strictEqual(scores.popularity.reviewCount, 2);
    assert.strictEqual(scores.popularity.saveCount, 3);
    assert.strictEqual(scores.popularity.likeCount, 4);
    assert.strictEqual(scores.popularity.popularityScore, 23);
});

test('interactions older than 90 days are ignored', () => {
    const items = [makeItem('save', 100 * 24), makeItem('save', 1)];
    const scores = calculateScores(items, now);
    assert.strictEqual(scores.popularity.saveCount, 1);
});

test('removed interactions and flagged users are ignored', () => {
    const removed = makeItem('save', 1);
    removed.isActive = false;
    const flagged = makeItem('save', 1);
    flagged.userFlagged = true;

    const scores = calculateScores([removed, flagged, makeItem('save', 1)], now);
    assert.strictEqual(scores.popularity.saveCount, 1);
});

test('decay: a save from 48 hours ago counts half (3 points x 0.5 = 1.5)', () => {
    const scores = calculateScores([makeItem('save', 48)], now);
    assert.strictEqual(scores.trending.recentWeightedActivity, 1.5);
});

test('baseline: 8 saves from 10 days ago = 24 points over 4 weeks = 6 per week', () => {
    const items = [];
    for (let i = 0; i < 8; i++) items.push(makeItem('save', 10 * 24));
    const scores = calculateScores(items, now);
    assert.strictEqual(scores.trending.baselineWeeklyActivity, 6);
    assert.strictEqual(scores.trending.interactionCount7d, 0);
});

test('trending score = recent / (baseline + 5)', () => {
    // 5 saves 48h ago (7.5 points) + 5 likes just now (5 points) = 12.5 recent
    // 8 saves 10 days ago = baseline of 6 per week, so 12.5 / (6 + 5) = 1.136
    const items = [];
    for (let i = 0; i < 5; i++) items.push(makeItem('save', 48));
    for (let i = 0; i < 5; i++) items.push(makeItem('like', 0));
    for (let i = 0; i < 8; i++) items.push(makeItem('save', 10 * 24));

    const scores = calculateScores(items, now);
    assert.strictEqual(scores.trending.recentWeightedActivity, 12.5);
    assert.strictEqual(scores.trending.trendingScore, 1.136);
});

test('trending needs 10 interactions AND 5 different users in the last 7 days', () => {
    // 10 likes from 10 different users: qualifies
    const manyUsers = [];
    for (let i = 0; i < 10; i++) manyUsers.push(makeItem('like', 1));
    assert.strictEqual(calculateScores(manyUsers, now).trending.qualifiesForTrending, true);

    // 10 likes from only 4 users: not enough different users
    const fewUsers = [];
    for (let i = 0; i < 10; i++) {
        const item = makeItem('like', 1);
        item.userId = 'sameUser' + (i % 4);
        fewUsers.push(item);
    }
    const fewUsersScores = calculateScores(fewUsers, now);
    assert.strictEqual(fewUsersScores.trending.uniqueUsers7d, 4);
    assert.strictEqual(fewUsersScores.trending.qualifiesForTrending, false);

    // 9 likes from 9 users: not enough interactions
    const fewInteractions = [];
    for (let i = 0; i < 9; i++) fewInteractions.push(makeItem('like', 1));
    assert.strictEqual(calculateScores(fewInteractions, now).trending.qualifiesForTrending, false);
});

test('average rating uses only reviews from the last 7 days (null if none)', () => {
    const withReviews = [makeItem('review', 1, 5), makeItem('review', 2, 3), makeItem('review', 20 * 24, 1)];
    assert.strictEqual(calculateScores(withReviews, now).trending.avgRating7d, 4);

    const noReviews = [makeItem('save', 1)];
    assert.strictEqual(calculateScores(noReviews, now).trending.avgRating7d, null);
});

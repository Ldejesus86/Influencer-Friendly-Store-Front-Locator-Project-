// Rebuilds locationScores from locationInteractions every hour (see jobs/scoreRefreshJob.js).
//
// Each Location needs: _id, name, listingStatus ("Approved" only), and city/state
// (address.city + address.state, or top-level city + state). If yours differ, edit refreshScores().

import { locationInteractions, locationScores, locations } from '../config/mongoCollections.js';
import {
    WEIGHTS,
    HOUR_MS,
    DAY_MS,
    POPULAR_WINDOW_DAYS,
    TRENDING_WINDOW_DAYS,
    BASELINE_WEEKS,
    round,
    decayFactor,
    popularityScore,
    trendingScore,
    qualifiesForTrending
} from './scoreMath.js';


// Works out the scores for ONE location from its interactions.
// It does not touch the database, so it is easy to test.
export const calculateScores = (interactions, now) => {
    const popularSince = new Date(now.getTime() - POPULAR_WINDOW_DAYS * DAY_MS);
    const trendingSince = new Date(now.getTime() - TRENDING_WINDOW_DAYS * DAY_MS);
    const baselineSince = new Date(now.getTime() - (TRENDING_WINDOW_DAYS + BASELINE_WEEKS * 7) * DAY_MS);

    let reviewCount = 0;
    let saveCount = 0;
    let likeCount = 0;

    let interactionCount7d = 0;
    const users7d = [];
    let recentWeightedActivity = 0;
    let baselineTotal = 0;
    let ratingTotal = 0;
    let ratingCount = 0;

    for (const item of interactions) {
        // Ignore removed interactions, flagged users, and anything older than 90 days
        if (!item.isActive || item.userFlagged) continue;
        if (item.createdAt < popularSince) continue;

        const weight = WEIGHTS[item.actionType];
        const hasRating = item.actionType === 'review' && typeof item.rating === 'number';

        // Popular: last 90 days
        if (hasRating) reviewCount++;
        if (item.actionType === 'save') saveCount++;
        if (item.actionType === 'like') likeCount++;

        // Trending: last 7 days, compared with the 4 weeks before that
        if (item.createdAt >= trendingSince) {
            interactionCount7d++;

            const userId = item.userId.toString();
            if (!users7d.includes(userId)) users7d.push(userId);

            const ageHours = (now.getTime() - item.createdAt.getTime()) / HOUR_MS;
            recentWeightedActivity += weight * decayFactor(ageHours);

            if (hasRating) {
                ratingTotal += item.rating;
                ratingCount++;
            }
        } else if (item.createdAt >= baselineSince) {
            baselineTotal += weight;
        }
    }

    const baselineWeeklyActivity = baselineTotal / BASELINE_WEEKS;

    let avgRating7d = null;
    if (ratingCount > 0) avgRating7d = round(ratingTotal / ratingCount, 2);

    return {
        popularity: {
            reviewCount: reviewCount,
            saveCount: saveCount,
            likeCount: likeCount,
            popularityScore: popularityScore(reviewCount, saveCount, likeCount)
        },
        trending: {
            interactionCount7d: interactionCount7d,
            uniqueUsers7d: users7d.length,
            recentWeightedActivity: round(recentWeightedActivity),
            baselineWeeklyActivity: round(baselineWeeklyActivity),
            trendingScore: round(trendingScore(recentWeightedActivity, baselineWeeklyActivity)),
            avgRating7d: avgRating7d,
            qualifiesForTrending: qualifiesForTrending(interactionCount7d, users7d.length)
        }
    };
};


export const refreshScores = async (now = new Date()) => {
    const interactionCollection = await locationInteractions();
    const scoreCollection = await locationScores();
    const locationCollection = await locations();

    // Active interactions from unflagged users in the last 90 days
    const since = new Date(now.getTime() - POPULAR_WINDOW_DAYS * DAY_MS);
    const interactions = await interactionCollection
        .find({ isActive: true, userFlagged: false, createdAt: { $gte: since } })
        .toArray();

    // Group them by location
    const groups = {};
    for (const item of interactions) {
        const key = item.locationId.toString();
        if (!groups[key]) groups[key] = { locationId: item.locationId, items: [] };
        groups[key].items.push(item);
    }

    let updated = 0;
    for (const key of Object.keys(groups)) {
        // Approved listings only
        const location = await locationCollection.findOne({ _id: groups[key].locationId, listingStatus: 'Approved' });
        if (!location) continue;

        // address subdocument first, then top-level fields
        let city = null;
        let region = null;
        if (location.address) {
            city = location.address.city;
            region = location.address.state;
        }
        if (!city) city = location.city || null;
        if (!region) region = location.state || null;

        const scores = calculateScores(groups[key].items, now);

        await scoreCollection.updateOne(
            { locationId: location._id },
            {
                $set: {
                    locationName: location.name,
                    city: city,
                    region: region,
                    popularity: scores.popularity,
                    trending: scores.trending,
                    computedAt: now
                }
            },
            { upsert: true }
        );
        updated++;
    }

    // Remove locations not updated this run (no activity left, or no longer approved)
    const removed = await scoreCollection.deleteMany({ computedAt: { $lt: now } });

    return { updated: updated, removed: removed.deletedCount, computedAt: now };
};

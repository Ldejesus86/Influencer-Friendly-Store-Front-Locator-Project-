import { locationInteractions, locationScores } from '../config/mongoCollections.js';

// Call once at startup (app.js), like createRatingIndexes.
// Don't give these indexes custom names: mongoIndexes.js already creates two of them
// ({locationId, createdAt} and unique {locationId}), and a different name makes MongoDB error.
export const createTrendingIndexes = async () => {
    const interactionCollection = await locationInteractions();
    const scoreCollection = await locationScores();

    // One interaction per user, action, location, and day
    await interactionCollection.createIndex(
        { userId: 1, locationId: 1, actionType: 1, interactionDate: 1 },
        { unique: true }
    );
    // For the hourly score job
    await interactionCollection.createIndex({ isActive: 1, userFlagged: 1, createdAt: -1 });
    await interactionCollection.createIndex({ locationId: 1, createdAt: -1 });

    // One score doc per location; Popular sorts
    await scoreCollection.createIndex({ locationId: 1 }, { unique: true });
    await scoreCollection.createIndex({ 'popularity.popularityScore': -1 });
    await scoreCollection.createIndex({ 'popularity.saveCount': -1 });
    await scoreCollection.createIndex({ 'popularity.reviewCount': -1 });
    await scoreCollection.createIndex({ 'popularity.likeCount': -1 });
    // Trending by city/region
    await scoreCollection.createIndex({
        city: 1,
        region: 1,
        'trending.qualifiesForTrending': 1,
        'trending.trendingScore': -1,
        'trending.avgRating7d': -1
    });
};

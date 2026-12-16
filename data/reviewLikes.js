import { ObjectId } from 'mongodb';
import { reviewLikes } from '../config/mongoCollections.js';
import { checkId } from '../helpers.js';

export const createReviewLikeIndexes = async () => {
    const collection = await reviewLikes();
    await collection.createIndex({ userId: 1, reviewId: 1 }, { unique: true });
    await collection.createIndex({ reviewId: 1 });
};

export const getReviewLikeCounts = async (reviewIds, userId) => {
    const collection = await reviewLikes();
    const viewerId = userId ? new ObjectId(checkId(userId, 'User id')) : null;
    return collection.aggregate([
        { $match: { reviewId: { $in: reviewIds } } },
        { $group: {
            _id: '$reviewId',
            count: { $sum: 1 },
            likedByViewer: { $max: { $eq: ['$userId', viewerId] } }
        } }
    ]).toArray();
};

export const likeReview = async (reviewId, userId) => {
    const collection = await reviewLikes();
    const filter = { reviewId, userId: new ObjectId(checkId(userId, 'User id')) };
    try {
        await collection.updateOne(filter, {
            $setOnInsert: { createdAt: new Date() }
        }, { upsert: true });
    } catch (error) {
        // A second request to like the same review has already succeeded.
        if (error.code !== 11000) throw error;
    }
};

export const unlikeReview = async (reviewId, userId) => {
    const collection = await reviewLikes();
    await collection.deleteOne({ reviewId, userId: new ObjectId(checkId(userId, 'User id')) });
};

import { ObjectId } from 'mongodb';
import { locations, reviews, users } from '../config/mongoCollections.js';
import { checkId, checkStarRating, checkString, checkUrl } from '../helpers.js';

import { upsertReviewInteraction, setReviewActive } from './interactionService.js';

const MAX_REVIEW_LENGTH = 2000;

export const createReviewIndexes = async () => {
    const reviewCollection = await reviews();
    await reviewCollection.createIndex({ userId: 1, locationId: 1 }, { unique: true });
    await reviewCollection.createIndex({ locationId: 1, isActive: 1, updatedAt: -1 });
};

export const getReviewLocation = async (locationId) => {
    const locationCollection = await locations();
    return locationCollection.findOne({
        _id: new ObjectId(checkId(locationId, 'Location id')),
        // Older seed locations have no status.
        $or: [{ listingStatus: 'Approved' }, { listingStatus: { $exists: false } }]
    }, { projection: { name: 1, primaryBusinessAccountId: 1 } });
};

// Load the author's username along with each review.
export const getLocationReviews = async (locationId) => {
    const locationObjectId = new ObjectId(checkId(locationId, 'Location id'));
    const reviewCollection = await reviews();
    return reviewCollection.aggregate([
        { $match: { locationId: locationObjectId, isActive: true } },
        { $sort: { updatedAt: -1, _id: -1 } },
        { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'author' } },
        { $project: {
            userId: 1,
            body: 1,
            rating: 1,
            photos: 1,
            username: { $arrayElemAt: ['$author.username', 0] }
        } }
    ]).toArray();
};

const checkPhotoLinks = (value) => {
    if (typeof value !== 'string' || value.length > 4000) throw 'Photo links must be text under 4,000 characters';
    const links = value.split(/\r?\n/).map((link) => link.trim()).filter(Boolean);
    if (links.length > 4) throw 'Add up to four photo links';
    const photos = links.map((link) => {
        const url = new URL(checkUrl(link, 'Photo link'));
        if (url.protocol !== 'https:' || url.username || url.password) {
            throw 'Photo links must use HTTPS and cannot contain a username or password';
        }
        return url.href;
    });
    return [...new Set(photos)];
};

export const saveReview = async (locationId, userId, input) => {
    const body = checkString(input.body, 'Review');
    if (body.length > MAX_REVIEW_LENGTH) throw 'Review must be 2,000 characters or fewer';
    const rating = checkStarRating(input.rating, 'Overall rating');
    if (rating === null) throw 'Choose an overall rating from 1 to 5';

    const photos = input.photoLinks === undefined ? undefined : checkPhotoLinks(input.photoLinks);
    const reviewCollection = await reviews();
    const filter = {
        userId: new ObjectId(checkId(userId, 'User id')),
        locationId: new ObjectId(checkId(locationId, 'Location id'))
    };
    const now = new Date();
    // Keep the original date when someone edits or restores their review.
    const update = {
        $setOnInsert: { createdAt: now, ...(photos === undefined ? { photos: [] } : {}) },
        $set: { body, rating, isActive: true, updatedAt: now, ...(photos === undefined ? {} : { photos }) }
    };
    try {
        await reviewCollection.updateOne(filter, update, { upsert: true });
    } catch (error) {
        if (error.code !== 11000) throw error;
        // Another request created the review first. Update that same review.
        await reviewCollection.updateOne(filter, update);
    }

    // Use the stored review so repeat submissions preserve the original date.
    const saved = await reviewCollection.findOne(filter);
    await upsertReviewInteraction(userId, locationId, saved.rating, saved.createdAt);
    await setReviewActive(userId, locationId, saved.isActive);
    const userCollection = await users();
    await userCollection.updateOne(
        { _id: filter.userId },
        { $addToSet: { submittedReviews: saved._id } }
    );
};

// Hide the review so the user can save a new version later.
export const removeReview = async (locationId, userId) => {
    const reviewCollection = await reviews();
    await reviewCollection.updateOne({
        locationId: new ObjectId(checkId(locationId, 'Location id')),
        userId: new ObjectId(checkId(userId, 'User id')),
        isActive: true
    }, { $set: { isActive: false, updatedAt: new Date() } });
    await setReviewActive(userId, locationId, false);
};

export const getActiveReview = async (locationId, reviewId) => {
    const reviewCollection = await reviews();
    return reviewCollection.findOne({
        _id: new ObjectId(checkId(reviewId, 'Review id')),
        locationId: new ObjectId(checkId(locationId, 'Location id')),
        isActive: true
    }, { projection: { locationId: 1 } });
};

// Existing reviews may have been written before trending was connected.
export const syncReviewInteractions = async () => {
    const reviewCollection = await reviews();
    const cursor = reviewCollection.find({}, {
        projection: { userId: 1, locationId: 1, rating: 1, createdAt: 1, isActive: 1 }
    });
    for await (const review of cursor) {
        if (review.isActive) {
            await upsertReviewInteraction(review.userId, review.locationId, review.rating, review.createdAt);
        } else {
            await setReviewActive(review.userId, review.locationId, false);
        }
    }
};

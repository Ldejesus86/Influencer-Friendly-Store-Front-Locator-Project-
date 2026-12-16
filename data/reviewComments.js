import { ObjectId } from 'mongodb';
import { comments } from '../config/mongoCollections.js';
import { checkId, checkString } from '../helpers.js';

const MAX_COMMENT_LENGTH = 500;

const checkCommentBody = (value) => {
    const body = checkString(value, 'Comment');
    if (body.length > MAX_COMMENT_LENGTH) throw 'Comment must be 500 characters or fewer';
    return body;
};

export const createReviewCommentIndexes = async () => {
    const collection = await comments();
    await collection.createIndex({ locationId: 1, reviewId: 1, isActive: 1, createdAt: 1 });
};

export const getReviewComments = async (locationId, reviewIds) => {
    const collection = await comments();
    return collection.aggregate([
        { $match: { locationId, reviewId: { $in: reviewIds }, isActive: true } },
        { $sort: { createdAt: 1, _id: 1 } },
        { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'author' } },
        { $project: {
            reviewId: 1,
            userId: 1,
            body: 1,
            username: { $arrayElemAt: ['$author.username', 0] }
        } }
    ]).toArray();
};

export const addReviewComment = async (review, userId, value) => {
    const body = checkCommentBody(value);
    const collection = await comments();
    const now = new Date();
    await collection.insertOne({
        locationId: review.locationId,
        reviewId: review._id,
        parentCommentId: null,
        userId: new ObjectId(checkId(userId, 'User id')),
        body,
        isActive: true,
        createdAt: now,
        updatedAt: now
    });
};

const updateOwnComment = async (review, userId, commentId, changes) => {
    const collection = await comments();
    const result = await collection.updateOne({
        _id: new ObjectId(checkId(commentId, 'Comment id')),
        locationId: review.locationId,
        reviewId: review._id,
        userId: new ObjectId(checkId(userId, 'User id')),
        isActive: true
    }, { $set: { ...changes, updatedAt: new Date() } });
    return result.matchedCount === 1;
};

export const editReviewComment = (review, userId, commentId, value) =>
    updateOwnComment(review, userId, commentId, { body: checkCommentBody(value) });

export const removeReviewComment = (review, userId, commentId) =>
    updateOwnComment(review, userId, commentId, { isActive: false });

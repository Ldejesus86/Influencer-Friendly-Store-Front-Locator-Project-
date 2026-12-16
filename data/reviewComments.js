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
    await collection.createIndex({ locationId: 1, reviewId: 1, createdAt: 1 });
    await collection.createIndex({ parentCommentId: 1, createdAt: 1 });
};

export const getReviewComments = async (locationId, reviewIds) => {
    const collection = await comments();
    return collection.aggregate([
        { $match: { locationId, reviewId: { $in: [...reviewIds, null] } } },
        { $sort: { createdAt: 1, _id: 1 } },
        { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'author' } },
        { $project: {
            reviewId: 1,
            parentCommentId: 1,
            isActive: 1,
            userId: 1,
            body: 1,
            username: { $arrayElemAt: ['$author.username', 0] }
        } }
    ]).toArray();
};

export const addReviewComment = async (target, userId, value, parentId) => {
    const body = checkCommentBody(value);
    const collection = await comments();
    let parentCommentId = null;
    if (parentId !== undefined && parentId !== '') {
        parentCommentId = new ObjectId(checkId(parentId, 'Parent comment id'));
        const parent = await collection.findOne({
            _id: parentCommentId,
            locationId: target.locationId,
            reviewId: target._id,
            isActive: true
        });
        if (!parent) throw 'This comment is no longer available for replies';
    }

    const now = new Date();
    await collection.insertOne({
        locationId: target.locationId,
        reviewId: target._id,
        parentCommentId,
        userId: new ObjectId(checkId(userId, 'User id')),
        body,
        isActive: true,
        createdAt: now,
        updatedAt: now
    });
};

const updateOwnComment = async (target, userId, commentId, changes) => {
    const collection = await comments();
    const result = await collection.updateOne({
        _id: new ObjectId(checkId(commentId, 'Comment id')),
        locationId: target.locationId,
        reviewId: target._id,
        userId: new ObjectId(checkId(userId, 'User id')),
        isActive: true
    }, { $set: { ...changes, updatedAt: new Date() } });
    return result.matchedCount === 1;
};

export const editReviewComment = (target, userId, commentId, value) =>
    updateOwnComment(target, userId, commentId, { body: checkCommentBody(value) });

export const removeReviewComment = (target, userId, commentId) =>
    updateOwnComment(target, userId, commentId, { isActive: false });

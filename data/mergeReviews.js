import { ObjectId } from 'mongodb';
import { comments, ratings, reviews, reviewLikes, users, locationInteractions } from '../config/mongoCollections.js';
import { checkId } from '../helpers.js';
import { upsertReviewInteraction, setReviewActive } from './interactionService.js';

// If two documents have the same timestamp, the larger id breaks the tie.
const isNewer = (first, second) => {
    const firstDate = new Date(first.updatedAt || first.createdAt || 0).getTime();
    const secondDate = new Date(second.updatedAt || second.createdAt || 0).getTime();
    return firstDate > secondDate ||
        (firstDate === secondDate && first._id.toString() > second._id.toString());
};

const moveRating = async (collection, userId, duplicateId, survivorId) => {
    const source = await collection.findOne({ userId, locationId: duplicateId });
    if (!source) return;
    const current = await collection.findOne({ userId, locationId: survivorId });
    if (!current) {
        await collection.updateOne({ _id: source._id }, { $set: { locationId: survivorId } });
        return;
    }
    if (isNewer(source, current)) {
        const { _id, ...values } = source;
        await collection.updateOne({ _id: current._id }, {
            $set: { ...values, locationId: survivorId }
        });
    }
    await collection.deleteOne({ _id: source._id });
};

// Call from location moderation after blocking writes to the duplicate location.
// Then call mergeLocationInteractions for saves/likes and refreshScores.
// The location owner is responsible for the listing and ownership changes.
export const mergeLocationReviews = async (duplicateId, survivorId) => {
    duplicateId = new ObjectId(checkId(duplicateId, 'Duplicate location id'));
    survivorId = new ObjectId(checkId(survivorId, 'Surviving location id'));
    if (duplicateId.equals(survivorId)) throw 'Choose two different locations';

    const reviewCollection = await reviews();
    const commentCollection = await comments();
    const likeCollection = await reviewLikes();
    const userCollection = await users();
    const ratingCollection = await ratings();

    const sourceReviews = await reviewCollection.find({ locationId: duplicateId }).toArray();
    for (const source of sourceReviews) {
        let kept = await reviewCollection.findOne({
            userId: source.userId,
            locationId: survivorId
        });
        if (!kept) {
            await reviewCollection.updateOne({ _id: source._id }, { $set: { locationId: survivorId } });
            kept = { ...source, locationId: survivorId };
        } else {
            // Keep the existing review id so links to the surviving page still work.
            if (isNewer(source, kept)) {
                const fields = {
                    body: source.body,
                    rating: source.rating,
                    photos: source.photos || [],
                    createdAt: source.createdAt,
                    updatedAt: source.updatedAt,
                    isActive: source.isActive
                };
                await reviewCollection.updateOne({ _id: kept._id }, { $set: fields });
                kept = { ...kept, ...fields };
            }
            const sourceLikes = await likeCollection.find({ reviewId: source._id }).toArray();
            for (const like of sourceLikes) {
                await likeCollection.updateOne(
                    { userId: like.userId, reviewId: kept._id },
                    { $setOnInsert: { createdAt: like.createdAt } },
                    { upsert: true }
                );
            }
            await commentCollection.updateMany({ reviewId: source._id }, {
                $set: { reviewId: kept._id, locationId: survivorId }
            });
            await likeCollection.deleteMany({ reviewId: source._id });
            await userCollection.updateOne({ _id: source.userId }, {
                $pull: { submittedReviews: source._id }
            });
            await reviewCollection.deleteOne({ _id: source._id });
        }

        await userCollection.updateOne({ _id: kept.userId }, {
            $addToSet: { submittedReviews: kept._id }
        });
    }

    // Read all surviving reviews so a retry also fixes an interrupted merge.
    for (const kept of await reviewCollection.find({ locationId: survivorId }).toArray()) {
        if (kept.isActive) {
            await upsertReviewInteraction(kept.userId, survivorId, kept.rating, kept.createdAt);
        } else {
            await setReviewActive(kept.userId, survivorId, false);
        }
    }
    await (await locationInteractions()).updateMany({
        locationId: duplicateId, actionType: 'review'
    }, { $set: { isActive: false } });
    // This also handles location questions and comments on moved reviews.
    await commentCollection.updateMany({ locationId: duplicateId }, {
        $set: { locationId: survivorId }
    });
    for (const rating of await ratingCollection.find({ locationId: duplicateId }).toArray()) {
        await moveRating(ratingCollection, rating.userId, duplicateId, survivorId);
    }
};

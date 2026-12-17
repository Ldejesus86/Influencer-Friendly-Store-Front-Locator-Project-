// ============================================================================
// TRENDING / POPULAR: how to feed it (for owners of saves, likes, reviews, admin)
//
// This is the only write path into locationInteractions. Scores rebuild hourly from it,
// so call these whenever the event happens. IDs can be strings or ObjectIds.
//
//   Event                              Call
//   ---------------------------------  -------------------------------------------------
//   Save                               recordInteraction(userId, locationId, 'save')
//   Unsave                             removeInteraction(userId, locationId, 'save')
//   Like / unlike                      same two calls with 'like'
//   Review created or edited           upsertReviewInteraction(userId, locationId, rating)
//   Review removed / restored          setReviewActive(userId, locationId, false or true)
//   Admin flags / unflags a user       setUserFlagged(userId, true or false)
//   Admin merges duplicate locations   mergeLocationReviews(duplicateId, survivorId), then
//                                      mergeLocationInteractions(duplicateId, survivorId),
//                                      then refreshScores() (scoreRefreshService.js)
//
// Notes:
//   - Only a review's overall 1-5 star counts (5 points). Attribute ratings (ratings.js) do not.
//   - Safe to repeat: each user counts once per action, location, and day.
// ============================================================================

import { ObjectId } from 'mongodb';
import { locationInteractions } from '../config/mongoCollections.js';
import { checkId } from '../helpers.js';
import { startOfUtcDay } from './scoreMath.js';

const DUPLICATE_KEY_ERROR = 11000;


// Runs an upsert. Two requests at the same moment can collide on the unique index, so retry once.
const upsertInteraction = async (filter, update) => {
    const interactionCollection = await locationInteractions();
    try {
        await interactionCollection.updateOne(filter, update, { upsert: true });
    } catch (e) {
        if (e.code !== DUPLICATE_KEY_ERROR) throw e;
        await interactionCollection.updateOne(filter, update, { upsert: true });
    }
};


// Save or like (once per user, location, action, and day).
export const recordInteraction = async (userId, locationId, actionType) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');
    if (actionType !== 'save' && actionType !== 'like') {
        throw 'Action type must be save or like (use upsertReviewInteraction for reviews)';
    }

    const now = new Date();
    const filter = {
        userId: new ObjectId(userId),
        locationId: new ObjectId(locationId),
        actionType: actionType,
        interactionDate: startOfUtcDay(now)
    };
    const update = {
        $set: { isActive: true },
        $setOnInsert: { createdAt: now, rating: null, userFlagged: false }
    };
    await upsertInteraction(filter, update);
};


// Unsave / unlike: stops counting but keeps the history.
export const removeInteraction = async (userId, locationId, actionType) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');

    const interactionCollection = await locationInteractions();
    await interactionCollection.updateMany(
        { userId: new ObjectId(userId), locationId: new ObjectId(locationId), actionType: actionType, isActive: true },
        { $set: { isActive: false } }
    );
};


// Create or edit the user's one review interaction per location (editing keeps the original date).
export const upsertReviewInteraction = async (userId, locationId, rating, createdAt = new Date()) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw 'Rating must be a whole number from 1 to 5';
    }

    const filter = {
        userId: new ObjectId(userId),
        locationId: new ObjectId(locationId),
        actionType: 'review'
    };
    const update = {
        $set: { rating: rating, isActive: true },
        $setOnInsert: { createdAt, interactionDate: startOfUtcDay(createdAt), userFlagged: false }
    };
    await upsertInteraction(filter, update);
};


// Remove (false) or restore (true) a review; the original date is kept.
export const setReviewActive = async (userId, locationId, isActive) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');

    const interactionCollection = await locationInteractions();
    await interactionCollection.updateOne(
        { userId: new ObjectId(userId), locationId: new ObjectId(locationId), actionType: 'review' },
        { $set: { isActive: isActive } }
    );
};


// Admin: flag or unflag a user. Flagged users' activity is ignored by the scores.
export const setUserFlagged = async (userId, flagged) => {
    userId = checkId(userId, 'User id');

    const interactionCollection = await locationInteractions();
    await interactionCollection.updateMany(
        { userId: new ObjectId(userId) },
        { $set: { userFlagged: flagged } }
    );
};


// Admin: move a duplicate location's interactions to the surviving location, deactivating any
// that would double count. Call refreshScores() afterwards.
export const mergeLocationInteractions = async (duplicateId, survivorId) => {
    duplicateId = new ObjectId(checkId(duplicateId, 'Duplicate location id'));
    survivorId = new ObjectId(checkId(survivorId, 'Survivor location id'));

    const interactionCollection = await locationInteractions();
    // Review activity is reconciled by mergeLocationReviews using the kept review.
    const duplicateInteractions = await interactionCollection.find({
        locationId: duplicateId,
        actionType: { $ne: 'review' }
    }).toArray();

    for (const item of duplicateInteractions) {
        // Skip it if this user already has the same active action on the surviving location
        if (item.isActive) {
            const alreadyCounted = await interactionCollection.findOne({
                userId: item.userId,
                locationId: survivorId,
                actionType: item.actionType,
                isActive: true
            });
            if (alreadyCounted) {
                await interactionCollection.updateOne({ _id: item._id }, { $set: { isActive: false } });
                continue;
            }
        }

        try {
            await interactionCollection.updateOne({ _id: item._id }, { $set: { locationId: survivorId } });
        } catch (e) {
            if (e.code !== DUPLICATE_KEY_ERROR) throw e;
            await interactionCollection.updateOne({ _id: item._id }, { $set: { isActive: false } });
        }
    }
};

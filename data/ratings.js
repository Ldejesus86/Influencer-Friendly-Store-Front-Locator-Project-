import { ObjectId } from 'mongodb';
import { ratings, locations } from '../config/mongoCollections.js';
import {
    checkId,
    checkRatingInput,
    FRIENDLINESS_RESPONSES,
    CROWD_LEVELS,
    TIME_SLOTS
} from '../helpers.js';
 
//an attribute is only shown once it has at least this many ratings
export const MIN_RATINGS_TO_DISPLAY = 4;

//Yes/Restricted/No answers need more than this percent to be shown as the answer
export const MAJORITY_PERCENT = 60;
 
//the overall 1-5 star belongs to reviews, so ratings only hold the four attributes
const STAR_FIELDS = ['lighting', 'aestheticAppeal', 'outdoorSpace', 'networkingAtmosphere'];
 
 
//creates the indexes the ratings collection relies on
//call once at startup or from the seed script
export const createRatingIndexes = async () => {
    const ratingCollection = await ratings();
    //one rating per user per location
    await ratingCollection.createIndex({ userId: 1, locationId: 1 }, { unique: true });
    //fast lookup of all ratings for a location
    await ratingCollection.createIndex({ locationId: 1 });
};
 
 
//returns { _id, name } for a location, or throws 'Location not found'
export const getLocationBasics = async (locationId) => {
    locationId = checkId(locationId, 'Location id');
    const locationCollection = await locations();
    const location = await locationCollection.findOne(
        {
            _id: new ObjectId(locationId),
            $or: [{ listingStatus: 'Approved' }, { listingStatus: { $exists: false } }]
        },
        { projection: { _id: 1, name: 1 } }
    );
    if(!location) throw 'Location not found';
    return location;
};
 
 
//creates the user's rating for a location, or replaces it if they already have one
//(each user gets one rating per location but can edit it)
export const upsertRating = async (userId, locationId, ratingInput) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');
    const clean = checkRatingInput(ratingInput);
    await getLocationBasics(locationId);
 
    const now = new Date();
    const ratingCollection = await ratings();
    const filter = { userId: new ObjectId(userId), locationId: new ObjectId(locationId) };
 
    const updated = await ratingCollection.findOneAndUpdate(
        filter,
        {
            $set: { ...clean, updatedAt: now },
            $setOnInsert: { createdAt: now }
        },
        { upsert: true, returnDocument: 'after' }
    );
    if(!updated) throw 'Could not save rating';
    return updated;
};
 
 
export const getRating = async (userId, locationId) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');
    const ratingCollection = await ratings();
    return await ratingCollection.findOne({
        userId: new ObjectId(userId),
        locationId: new ObjectId(locationId)
    }); //null if the user hasn't rated this location
};
 
 
export const getRatingsForLocation = async (locationId) => {
    locationId = checkId(locationId, 'Location id');
    const ratingCollection = await ratings();
    return await ratingCollection
        .find({ locationId: new ObjectId(locationId) })
        .sort({ updatedAt: -1 })
        .toArray();
};
 
 
export const removeRating = async (userId, locationId) => {
    userId = checkId(userId, 'User id');
    locationId = checkId(locationId, 'Location id');
    const ratingCollection = await ratings();
    const deleted = await ratingCollection.findOneAndDelete({
        userId: new ObjectId(userId),
        locationId: new ObjectId(locationId)
    });
    if(!deleted) throw 'Rating not found';
    return { deleted: true, ratingId: deleted._id.toString() };
};
 
 
//---------- summary (what the location page shows) ----------
 
const percent = (part, whole) => Math.round((part / whole) * 100);
 
const countValues = (values, choices) => {
    const counts = {};
    for(const c of choices) counts[c] = 0;
    for(const v of values) counts[v]++;
    return counts;
};
 
//average of 1-5 star values
//ex: Lighting 4.3 stars from 27 ratings
const summarizeStars = (values, minCount) => {
    const count = values.length;
    if(count < minCount) return { display: false, count, needed: minCount - count };
    const total = values.reduce((sum, v) => sum + v, 0);
    return { display: true, count, average: Math.round((total / count) * 10) / 10 };
};
 
//most common Yes/Restricted/No answer
//ex: Photo Friendly: Yes, 92%   or   Mixed Reports with a breakdown
const summarizeFriendliness = (answers, minCount) => {
    const count = answers.length;
    if(count < minCount) return { display: false, count, needed: minCount - count };
 
    const counts = countValues(answers.map((a) => a.response), FRIENDLINESS_RESPONSES);
    const breakdown = FRIENDLINESS_RESPONSES.map((r) => ({
        response: r,
        count: counts[r],
        percent: percent(counts[r], count)
    }));
 
    const top = [...breakdown].sort((a, b) => b.count - a.count)[0];
    const isTie = breakdown.filter((b) => b.count === top.count).length > 1;
    const hasMajority = !isTie && top.percent > MAJORITY_PERCENT;
 
    //how often each restriction was picked by users who answered Restricted
    const restrictionCounts = {};
    const notes = [];
    for(const a of answers)
    {
        if(a.response !== 'Restricted') continue;
        for(const r of a.restrictions) restrictionCounts[r] = (restrictionCounts[r] || 0) + 1;
        if(a.note) notes.push(a.note);
    }
    const restrictions = Object.entries(restrictionCounts)
        .map(([restriction, n]) => ({ restriction, count: n }))
        .sort((a, b) => b.count - a.count);
 
    return {
        display: true,
        count,
        result: hasMajority ? top.response : 'Mixed Reports',
        percent: hasMajority ? top.percent : null,
        breakdown,
        restrictions,
        notes
    };
};
 
//most common crowd level overall and for each time slot
const summarizeCrowd = (answers, minCount) => {
    const count = answers.length;
    if(count < minCount) return { display: false, count, needed: minCount - count };
 
    const mostCommon = (list) => {
        const counts = countValues(list.map((a) => a.response), CROWD_LEVELS);
        let best = null;
        for(const level of CROWD_LEVELS)
        {
            if(best === null || counts[level] > counts[best]) best = level;
        }
        return { level: best, counts };
    };
 
    const overall = mostCommon(answers);
    const byTimeSlot = TIME_SLOTS.map((slot) => {
        const inSlot = answers.filter((a) => a.visitTimeSlot === slot);
        if(inSlot.length === 0) return { timeSlot: slot, count: 0, level: null };
        return { timeSlot: slot, count: inSlot.length, level: mostCommon(inSlot).level };
    });
 
    return { display: true, count, level: overall.level, counts: overall.counts, byTimeSlot };
};
 
 
//pure function so it can be tested without a database
export const summarizeRatings = (ratingDocs, minCount = MIN_RATINGS_TO_DISPLAY) => {
    const summary = { totalRatings: ratingDocs.length };
 
    for(const field of STAR_FIELDS)
    {
        const values = ratingDocs.map((r) => r[field]).filter((v) => typeof v === 'number');
        summary[field] = summarizeStars(values, minCount);
    }
 
    for(const field of ['photoFriendliness', 'videoFriendliness'])
    {
        const answers = ratingDocs.map((r) => r[field]).filter((v) => v && v.response);
        summary[field] = summarizeFriendliness(answers, minCount);
    }
 
    const crowdAnswers = ratingDocs.map((r) => r.crowdLevel).filter((v) => v && v.response);
    summary.crowdLevel = summarizeCrowd(crowdAnswers, minCount);
 
    return summary;
};
 
 
export const getLocationRatingSummary = async (locationId) => {
    const ratingDocs = await getRatingsForLocation(locationId);
    return summarizeRatings(ratingDocs);
};
 
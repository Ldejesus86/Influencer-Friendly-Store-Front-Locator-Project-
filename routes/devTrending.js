// TEMPORARY test tool for trending. Delete this file and its 2 lines in app.js when done.
// 1. Visit /dev-login, 2. then visit /dev-trending.
// The links act as the test user on the test location below, then show the new scores.

import { ObjectId } from 'mongodb';
import { Router } from 'express';
import { locationInteractions, locationScores } from '../config/mongoCollections.js';
import { recordInteraction, removeInteraction, upsertReviewInteraction, setReviewActive } from '../data/interactionService.js';
import { refreshScores } from '../data/scoreRefreshService.js';
import { startOfUtcDay } from '../data/scoreMath.js';

const TEST_LOCATION_ID = '64b000000000000000000001';

const router = Router();


// Shows what the scores for the test location are right now
const makeSummary = async () => {
    const scoreCollection = await locationScores();
    const score = await scoreCollection.findOne({ locationId: new ObjectId(TEST_LOCATION_ID) });
    if (!score) {
        return 'No score yet. The location has no active activity, or it is not "Approved" (check listingStatus in the database).';
    }

    const p = score.popularity;
    const t = score.trending;
    let trendingText = 'is NOT trending yet (needs 10 interactions from 5 different users in 7 days)';
    if (t.qualifiesForTrending) trendingText = 'IS trending';

    return `Reviews ${p.reviewCount}, saves ${p.saveCount}, likes ${p.likeCount}, popularity score ${p.popularityScore}. ` +
        `Last 7 days: ${t.interactionCount7d} interactions from ${t.uniqueUsers7d} users, so it ${trendingText}.`;
};

const showPage = async (res, message) => {
    const summary = await makeSummary();
    res.send(`
        <h1>Trending dev tools</h1>
        <p><b>${message}</b></p>
        <p>${summary}</p>
        <p>Act as the test user:</p>
        <ul>
            <li><a href="/dev-trending/save">Save</a> | <a href="/dev-trending/unsave">Unsave</a></li>
            <li><a href="/dev-trending/like">Like</a> | <a href="/dev-trending/unlike">Unlike</a></li>
            <li>Review: <a href="/dev-trending/review?rating=1">1</a> <a href="/dev-trending/review?rating=2">2</a>
                <a href="/dev-trending/review?rating=3">3</a> <a href="/dev-trending/review?rating=4">4</a>
                <a href="/dev-trending/review?rating=5">5</a> stars | <a href="/dev-trending/unreview">Remove review</a></li>
            <li><a href="/dev-trending/boost">Boost</a> (adds activity from 6 fake users so it can show in Trending)</li>
            <li><a href="/dev-trending/reset">Reset</a> (removes the fake users' activity and the test user's activity)</li>
        </ul>
        <p>See the results: <a href="/trending">Trending page</a> | <a href="/trending?view=popular">Popular page</a></p>
    `);
};


// Only for development, and only if logged in with /dev-login
router.use((req, res, next) => {
    if (process.env.NODE_ENV === 'production') return res.status(404).send('Not found');
    if (!req.session || !req.session.user) return res.redirect('/dev-login');
    if (!ObjectId.isValid(TEST_LOCATION_ID)) {
        return res.send('Open routes/devTrending.js and paste your real test location id into TEST_LOCATION_ID.');
    }
    next();
});


router.get('/', async (req, res) => {
    try {
        await showPage(res, 'Pick an action.');
    } catch (e) {
        res.status(500).send('Error: ' + e);
    }
});

router.get('/:action', async (req, res) => {
    try {
        const userId = req.session.user._id;
        const action = req.params.action;
        let message = '';

        if (action === 'save') {
            await recordInteraction(userId, TEST_LOCATION_ID, 'save');
            message = 'Saved the test location.';
        } else if (action === 'unsave') {
            await removeInteraction(userId, TEST_LOCATION_ID, 'save');
            message = 'Removed the save.';
        } else if (action === 'like') {
            await recordInteraction(userId, TEST_LOCATION_ID, 'like');
            message = 'Liked the test location.';
        } else if (action === 'unlike') {
            await removeInteraction(userId, TEST_LOCATION_ID, 'like');
            message = 'Removed the like.';
        } else if (action === 'review') {
            const rating = parseInt(req.query.rating, 10);
            await upsertReviewInteraction(userId, TEST_LOCATION_ID, rating);
            message = `Reviewed the test location with ${rating} stars.`;
        } else if (action === 'unreview') {
            await setReviewActive(userId, TEST_LOCATION_ID, false);
            message = 'Removed the review.';
        } else if (action === 'boost') {
            await addFakeActivity();
            message = 'Added saves and likes from 6 fake users.';
        } else if (action === 'reset') {
            await removeDevActivity(userId);
            message = 'Removed the fake activity and the test user\'s activity.';
        } else {
            return res.status(404).send('Unknown action');
        }

        await refreshScores();
        await showPage(res, message);
    } catch (e) {
        res.status(500).send('Error: ' + e);
    }
});


// 6 fake users each save and like the test location (marked devTest so reset can find them)
const addFakeActivity = async () => {
    const interactionCollection = await locationInteractions();
    const now = new Date();

    for (let i = 0; i < 6; i++) {
        const fakeUser = new ObjectId();
        for (const actionType of ['save', 'like']) {
            await interactionCollection.insertOne({
                userId: fakeUser,
                locationId: new ObjectId(TEST_LOCATION_ID),
                actionType: actionType,
                rating: null,
                createdAt: now,
                interactionDate: startOfUtcDay(now),
                isActive: true,
                userFlagged: false,
                devTest: true
            });
        }
    }
};

const removeDevActivity = async (userId) => {
    const interactionCollection = await locationInteractions();
    await interactionCollection.deleteMany({ locationId: new ObjectId(TEST_LOCATION_ID), devTest: true });

    await removeInteraction(userId, TEST_LOCATION_ID, 'save');
    await removeInteraction(userId, TEST_LOCATION_ID, 'like');
    await setReviewActive(userId, TEST_LOCATION_ID, false);
};

export default router;

// Demo and test script for trending.
//   node tasks/seedTrending.js          adds fake data, runs the score job, then checks the results
//   node tasks/seedTrending.js --clean  removes the fake data
// Fake data is tagged seedTest: true, so real documents are never touched.

import { ObjectId } from 'mongodb';
import { locations, locationInteractions, locationScores } from '../config/mongoCollections.js';
import { closeConnection } from '../config/mongoConnection.js';
import { createTrendingIndexes } from '../data/trendingIndexes.js';
import { recordInteraction, upsertReviewInteraction } from '../data/interactionService.js';
import { refreshScores } from '../data/scoreRefreshService.js';

let failures = 0;

// Prints PASS or FAIL for one expected value
const check = (label, actual, expected) => {
    let passed = actual === expected;
    if (typeof expected === 'number' && typeof actual === 'number') {
        passed = Math.abs(actual - expected) < 0.01;
    }
    if (passed) {
        console.log(`  PASS  ${label}: ${actual}`);
    } else {
        console.log(`  FAIL  ${label}: expected ${expected}, got ${actual}`);
        failures++;
    }
};

// Each location needs its own normalizedName, normalizedAddress, and zipCode
// (the team's unique index on those fields rejects duplicates).
const makeLocation = (name, neighborhood, zip, lng, lat) => {
    return {
        name: name,
        neighborhood: neighborhood,
        seedTest: true,
        listingStatus: 'Approved',
        normalizedName: name.toLowerCase(),
        normalizedAddress: `1 test st new york ny ${zip}`,
        zipCode: zip,
        geo: { type: 'Point', coordinates: [lng, lat] }, // [longitude, latitude]
        address: { street: '1 Test St', unit: null, city: 'New York', state: 'NY', zipCode: zip, landmarkOrStreetIntersection: null }
    };
};

const removeSeedData = async () => {
    const locationCollection = await locations();
    const interactionCollection = await locationInteractions();
    const scoreCollection = await locationScores();

    const seedLocations = await locationCollection.find({ seedTest: true }).toArray();
    const ids = seedLocations.map((location) => location._id);

    await interactionCollection.deleteMany({ locationId: { $in: ids } });
    await scoreCollection.deleteMany({ locationId: { $in: ids } });
    const result = await locationCollection.deleteMany({ seedTest: true });
    console.log(`Removed ${result.deletedCount} seed locations and their interactions/scores.`);
};

const seed = async () => {
    await createTrendingIndexes();
    await removeSeedData(); // lets the script run repeatedly

    const locationCollection = await locations();
    const busyResult = await locationCollection.insertOne(makeLocation('ZZ Seed Busy Cafe', 'SoHo', '99901', -73.9985, 40.7233));
    const quietResult = await locationCollection.insertOne(makeLocation('ZZ Seed Quiet Studio', 'Chelsea', '99902', -74.001, 40.7465));
    const busyId = busyResult.insertedId;
    const quietId = quietResult.insertedId;

    const users = [];
    for (let i = 0; i < 6; i++) users.push(new ObjectId());

    // Busy Cafe: 6 users save and like it, 4 also review it
    for (const user of users) {
        await recordInteraction(user, busyId, 'save');
        await recordInteraction(user, busyId, 'like');
    }
    const reviewRatings = [5, 5, 4, 4];
    for (let i = 0; i < 4; i++) {
        await upsertReviewInteraction(users[i], busyId, reviewRatings[i]);
    }

    // Quiet Studio: only 2 saves (too few to qualify for Trending)
    await recordInteraction(users[0], quietId, 'save');
    await recordInteraction(users[1], quietId, 'save');

    // Repeats must not double count (tests the once-per-day rule)
    await recordInteraction(users[0], busyId, 'save');
    await upsertReviewInteraction(users[0], busyId, 5);

    await refreshScores();

    const scoreCollection = await locationScores();
    const busy = await scoreCollection.findOne({ locationId: busyId });
    const quiet = await scoreCollection.findOne({ locationId: quietId });

    console.log('\nZZ Seed Busy Cafe');
    check('reviewCount', busy.popularity.reviewCount, 4);
    check('saveCount', busy.popularity.saveCount, 6);
    check('likeCount', busy.popularity.likeCount, 6);
    check('popularityScore', busy.popularity.popularityScore, 44);
    check('interactionCount7d', busy.trending.interactionCount7d, 16);
    check('uniqueUsers7d', busy.trending.uniqueUsers7d, 6);
    check('trendingScore', busy.trending.trendingScore, 8.8);
    check('avgRating7d', busy.trending.avgRating7d, 4.5);
    check('qualifiesForTrending', busy.trending.qualifiesForTrending, true);

    console.log('\nZZ Seed Quiet Studio');
    check('saveCount', quiet.popularity.saveCount, 2);
    check('popularityScore', quiet.popularity.popularityScore, 6);
    check('qualifiesForTrending', quiet.trending.qualifiesForTrending, false);

    if (failures === 0) {
        console.log('\nALL CHECKS PASSED');
        console.log('Now try http://localhost:3000/api/discovery/popular and /trending (run: npm start).');
        console.log('When you are done: node tasks/seedTrending.js --clean');
    } else {
        console.log(`\n${failures} CHECK(S) FAILED`);
    }
};

const main = async () => {
    try {
        if (process.argv.includes('--clean')) {
            await removeSeedData();
        } else {
            await seed();
        }
    } catch (e) {
        console.error(e);
        failures++;
    }
    await closeConnection();
    if (failures > 0) process.exitCode = 1;
};

main();

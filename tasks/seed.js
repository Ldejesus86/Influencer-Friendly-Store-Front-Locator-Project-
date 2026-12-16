//SHARED TEST DATA for local development (NOT for a real/deployed database).
//Creates one test location and one test user everyone on the team can use.
//Safe to run more than once: it updates the same records instead of making duplicates.
//Run from the project folder with:  npm run seed
//
//Test login (local only):
//  username: testuser
//  email:    testuser@example.com
//  password: Password123!

import { ObjectId } from 'mongodb';
import bcrypt from 'bcrypt';
import { locations, users } from '../config/mongoCollections.js';
import { closeConnection } from '../config/mongoConnection.js';
import { createRatingIndexes } from '../data/ratings.js';

//fixed ids so the test URL is always the same
export const TEST_LOCATION_ID = '64b000000000000000000001';
export const TEST_USER_ID = '650000000000000000000001';
const TEST_PASSWORD = 'Password123!'; //dev-only password, fine to share with the team
const SALT_ROUNDS = 12;

const main = async () => {
    const locationCollection = await locations();
    const userCollection = await users();

    //MongoDB creates the "locations" and "users" collections automatically
    //the first time something is inserted into them
    await locationCollection.updateOne(
        { _id: new ObjectId(TEST_LOCATION_ID) },
        {
            $set: {
                name: 'Sunny Corner Cafe',
                description: 'Test coffee shop for trying out ratings',
                category: 'Coffee Shop',
                neighborhood: 'SoHo',
                address: { street: '123 Test St', city: 'New York', state: 'NY', zip: '10012' },
                listingStatus: 'Approved'
            }
        },
        { upsert: true }
    );

    //fields follow the Users collection in the DB proposal
    const hashedPassword = await bcrypt.hash(TEST_PASSWORD, SALT_ROUNDS);
    await userCollection.updateOne(
        { _id: new ObjectId(TEST_USER_ID) },
        {
            $set: {
                firstName: 'Test',
                lastName: 'User',
                username: 'testuser',
                email: 'testuser@example.com',
                hashedPassword,
                role: 'general',
                city: 'New York',
                state: 'NY',
                bio: 'Shared test account for local development'
            },
            $setOnInsert: {
                savedLocations: [],
                submittedLocations: [],
                submittedReviews: [],
                socialLinks: {
                    instagram: '',
                    tiktok: '',
                    youtube: '',
                    portfolio: ''
                },
                createdAt: new Date()
            }
        },
        { upsert: true }
    );

    // Backfill missing attributes for the existing seeded user
    const userDefaults = {
        savedLocations: [],
        submittedLocations: [],
        submittedReviews: [],
        socialLinks: {
            instagram: '',
            tiktok: '',
            youtube: '',
            portfolio: ''
        },
        createdAt: new Date()
    };

    for (const [field, value] of Object.entries(userDefaults)) {
        await userCollection.updateOne(
            {
                _id: new ObjectId(TEST_USER_ID),
                [field]: { $exists: false }
            },
            {
                $set: { [field]: value }
            }
        );
    }

    await createRatingIndexes();

    console.log('Test data is ready.');
    console.log(`Test location id: ${TEST_LOCATION_ID}`);
    console.log(`Test user id:     ${TEST_USER_ID}`);
    console.log(`Test login:       testuser / ${TEST_PASSWORD}`);
    console.log('Start the app with "npm start", then open:');
    console.log('  http://localhost:3000/dev-login');
};

try
{
    await main();
}
catch(e)
{
    console.log('Seeding failed:', e);
}
finally
{
    await closeConnection();
}


import {
    locationInteractions,
    locationScores
} from './mongoCollections.js';

import { createUserIndexes } from '../data/users.js';
import { createAdminIndexes } from '../data/administrators.js';
import { createBusinessAccountIndexes } from '../data/businessAccounts.js';
import { createBusinessClaimIndexes } from '../data/businessClaims.js';
import { createLocationIndexes } from '../data/locations.js';
import { createRatingIndexes } from '../data/ratings.js';
import { createReviewIndexes } from '../data/reviews.js';
import { createReviewCommentIndexes } from '../data/reviewComments.js';
import { createReviewLikeIndexes } from '../data/reviewLikes.js';

export async function ensureIndexes() {
    await createUserIndexes();
    await createAdminIndexes();
    await createBusinessAccountIndexes();
    await createBusinessClaimIndexes();
    await createLocationIndexes();
    await createRatingIndexes();

    // Review system indexes
    await createReviewIndexes();
    await createReviewCommentIndexes();
    await createReviewLikeIndexes();

    const interactionCol = await locationInteractions();
    const scoreCol = await locationScores();

    await Promise.all([
        // Fast 30-day rolling trending queries
        interactionCol.createIndex(
            { locationId: 1, createdAt: -1 }
        ),

        scoreCol.createIndex(
            { locationId: 1 },
            { unique: true }
        )
    ]);
}

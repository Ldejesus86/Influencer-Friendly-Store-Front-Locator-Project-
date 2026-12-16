import {
  users,
  businessAccounts,
  administrators,
  locations,
  ratings,
  reviewLikes,
  locationInteractions,
  locationScores
} from './mongoCollections.js';

export async function ensureIndexes() {
  const [
    userCol,
    bizCol,
    adminCol,
    locCol,
    ratingCol,
    likeCol,
    interactionCol,
    scoreCol
  ] = await Promise.all([
    users(),
    businessAccounts(),
    administrators(),
    locations(),
    ratings(),
    reviewLikes(),
    locationInteractions(),
    locationScores()
  ]);

  await Promise.all([
    // Unique login emails across account tiers
    userCol.createIndex({ email: 1 }, { unique: true }),
    bizCol.createIndex({ userId: 1 }, { unique: true }),
    adminCol.createIndex({ email: 1 }, { unique: true }),

    // Roughly 50m radius check + map queries
    locCol.createIndex({ geo: '2dsphere' }),
    // Exact duplicate location block
    locCol.createIndex(
      { normalizedName: 1, normalizedAddress: 1, zipCode: 1 },
      { unique: true }
    ),

    // 1-rating-per-user-per-location rule
    ratingCol.createIndex({ userId: 1, locationId: 1 }, { unique: true }),

    // Prevent duplicate likes on the same review
    likeCol.createIndex({ userId: 1, reviewId: 1 }, { unique: true }),

    // Fast 30-day rolling trending queries
    interactionCol.createIndex({ locationId: 1, createdAt: -1 }),
    scoreCol.createIndex({ locationId: 1 }, { unique: true })
  ]);
}

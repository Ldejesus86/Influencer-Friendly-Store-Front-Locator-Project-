// Reads the Popular and Trending rankings from locationScores.
// Used by both the JSON routes (routes/discovery.js) and the web page (routes/trendingPage.js).
import { locationScores } from '../config/mongoCollections.js';

export const POPULAR_SORT_FIELDS = {
    popular: 'popularity.popularityScore',
    mostSaved: 'popularity.saveCount',
    mostReviewed: 'popularity.reviewCount',
    mostLiked: 'popularity.likeCount'
};

const collation = { locale: 'en', strength: 2 }; // case-insensitive


// Turns page and limit from the URL into safe numbers (limit defaults to 20, max 50)
export const getPaging = (page, limit) => {
    page = parseInt(page, 10);
    limit = parseInt(limit, 10);
    if (!page || page < 1) page = 1;
    if (!limit || limit < 1) limit = 20;
    if (limit > 50) limit = 50;
    return { page: page, limit: limit, skip: (page - 1) * limit };
};

// Optional city and region filters
const getAreaFilter = (city, region) => {
    const filter = {};
    if (city) filter.city = String(city);
    if (region) filter.region = String(region);
    return filter;
};


// Popular: ranked by the chosen metric (sort is a key of POPULAR_SORT_FIELDS)
export const getPopularLocations = async (sort, city, region, page, limit) => {
    if (!Object.keys(POPULAR_SORT_FIELDS).includes(sort)) {
        throw 'sort must be one of: popular, mostSaved, mostReviewed, mostLiked';
    }
    const field = POPULAR_SORT_FIELDS[sort];
    const paging = getPaging(page, limit);

    const filter = getAreaFilter(city, region);
    filter[field] = { $gt: 0 };

    const sortBy = {};
    sortBy[field] = -1;
    sortBy._id = 1;

    const scoreCollection = await locationScores();
    const items = await scoreCollection
        .find(filter, {
            projection: { _id: 0, locationId: 1, locationName: 1, city: 1, region: 1, popularity: 1, computedAt: 1 },
            collation: collation
        })
        .sort(sortBy)
        .skip(paging.skip)
        .limit(paging.limit)
        .toArray();
    const total = await scoreCollection.countDocuments(filter, { collation: collation });

    return { items: items, total: total, page: paging.page, limit: paging.limit };
};


// Trending: qualifying locations only, by trending score (recent average rating breaks ties)
export const getTrendingLocations = async (city, region, page, limit) => {
    const paging = getPaging(page, limit);

    const filter = getAreaFilter(city, region);
    filter['trending.qualifiesForTrending'] = true;

    const scoreCollection = await locationScores();
    const items = await scoreCollection
        .find(filter, {
            projection: { _id: 0, locationId: 1, locationName: 1, city: 1, region: 1, trending: 1, computedAt: 1 },
            collation: collation
        })
        .sort({ 'trending.trendingScore': -1, 'trending.avgRating7d': -1, _id: 1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .toArray();
    const total = await scoreCollection.countDocuments(filter, { collation: collation });

    return { items: items, total: total, page: paging.page, limit: paging.limit };
};

// Popular and Trending endpoints (mounted at /api/discovery in app.js).
//   GET /api/discovery/popular?sort=popular|mostSaved|mostReviewed|mostLiked&city=&region=&page=&limit=
//   GET /api/discovery/trending?city=&region=&page=&limit=
// city/region are optional and case-insensitive. limit defaults to 20 (max 50).
import { Router } from 'express';
import { locationScores } from '../config/mongoCollections.js';

const router = Router();

const popularSortFields = {
    popular: 'popularity.popularityScore',
    mostSaved: 'popularity.saveCount',
    mostReviewed: 'popularity.reviewCount',
    mostLiked: 'popularity.likeCount'
};

const collation = { locale: 'en', strength: 2 }; // case-insensitive


const getPaging = (query) => {
    let page = parseInt(query.page, 10);
    let limit = parseInt(query.limit, 10);
    if (!page || page < 1) page = 1;
    if (!limit || limit < 1) limit = 20;
    if (limit > 50) limit = 50;
    return { page: page, limit: limit, skip: (page - 1) * limit };
};

// Optional ?city= and ?region= filters
const getAreaFilter = (query) => {
    const filter = {};
    if (query.city) filter.city = String(query.city);
    if (query.region) filter.region = String(query.region);
    return filter;
};


// Popular: ranked by the chosen metric
router.get('/popular', async (req, res) => {
    try {
        let sort = req.query.sort;
        if (!sort) sort = 'popular';

        const field = popularSortFields[sort];
        if (!field) {
            return res.status(400).json({ error: 'sort must be one of: popular, mostSaved, mostReviewed, mostLiked' });
        }

        const paging = getPaging(req.query);
        const filter = getAreaFilter(req.query);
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

        res.json({ sort: sort, page: paging.page, limit: paging.limit, total: total, items: items });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Could not load popular locations.' });
    }
});


// Trending: qualifying locations only, by trending score (recent average rating breaks ties)
router.get('/trending', async (req, res) => {
    try {
        const paging = getPaging(req.query);
        const filter = getAreaFilter(req.query);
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

        res.json({ page: paging.page, limit: paging.limit, total: total, items: items });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Could not load trending locations.' });
    }
});

export default router;

// The Trending / Popular web page (mounted at /trending in app.js).
//   /trending                       Trending
//   /trending?view=popular          Popular (also: mostSaved, mostReviewed, mostLiked)
//   /trending?city=New York&region=NY&page=2
import { Router } from 'express';
import { getPopularLocations, getTrendingLocations } from '../data/discoveryService.js';

const router = Router();

const PAGE_SIZE = 10;

const viewNames = ['trending', 'popular', 'mostSaved', 'mostReviewed', 'mostLiked'];
const viewLabels = {
    trending: 'Trending',
    popular: 'Popular',
    mostSaved: 'Most Saved',
    mostReviewed: 'Most Reviewed',
    mostLiked: 'Most Liked'
};


// Builds a link to this page that keeps the current view, city and region
const buildUrl = (view, city, region, page) => {
    const params = new URLSearchParams();
    params.set('view', view);
    if (city) params.set('city', city);
    if (region) params.set('region', region);
    if (page > 1) params.set('page', page);
    return '/trending?' + params.toString();
};

// Turns one score document into what the page shows for one location
const makeCard = (view, item, rank) => {
    let place = '';
    if (item.city && item.region) place = item.city + ', ' + item.region;
    else if (item.city) place = item.city;
    else if (item.region) place = item.region;

    const card = { rank: rank, name: item.locationName, place: place, stats: [] };

    if (view === 'trending') {
        const t = item.trending;
        let rating = 'No reviews this week';
        if (t.avgRating7d !== null && t.avgRating7d !== undefined) rating = t.avgRating7d.toFixed(1) + ' / 5';

        card.headlineLabel = 'Trending score';
        card.headlineValue = t.trendingScore.toFixed(2);
        card.stats.push({ label: 'Last 7 days', value: t.interactionCount7d + ' interactions' });
        card.stats.push({ label: 'People', value: t.uniqueUsers7d + ' different users' });
        card.stats.push({ label: 'Average review', value: rating });
        return card;
    }

    const p = item.popularity;
    if (view === 'popular') {
        card.headlineLabel = 'Popularity score';
        card.headlineValue = p.popularityScore;
    } else if (view === 'mostSaved') {
        card.headlineLabel = 'Saves';
        card.headlineValue = p.saveCount;
    } else if (view === 'mostReviewed') {
        card.headlineLabel = 'Reviews';
        card.headlineValue = p.reviewCount;
    } else {
        card.headlineLabel = 'Likes';
        card.headlineValue = p.likeCount;
    }
    card.stats.push({ label: 'Reviews', value: p.reviewCount });
    card.stats.push({ label: 'Saves', value: p.saveCount });
    card.stats.push({ label: 'Likes', value: p.likeCount });
    return card;
};


router.get('/', async (req, res) => {
    try {
        let view = req.query.view;
        if (!viewNames.includes(view)) view = 'trending';

        let city = '';
        if (req.query.city) city = String(req.query.city).trim();
        let region = '';
        if (req.query.region) region = String(req.query.region).trim();

        let page = parseInt(req.query.page, 10);
        if (!page || page < 1) page = 1;

        let result;
        if (view === 'trending') {
            result = await getTrendingLocations(city, region, page, PAGE_SIZE);
        } else {
            result = await getPopularLocations(view, city, region, page, PAGE_SIZE);
        }

        const items = [];
        for (let i = 0; i < result.items.length; i++) {
            const rank = (page - 1) * PAGE_SIZE + i + 1;
            items.push(makeCard(view, result.items[i], rank));
        }

        const tabs = [];
        for (const name of viewNames) {
            tabs.push({ label: viewLabels[name], url: buildUrl(name, city, region, 1), active: name === view });
        }

        const totalPages = Math.ceil(result.total / PAGE_SIZE);
        const filtered = city !== '' || region !== '';

        let emptyMessage = 'No locations to show yet.';
        if (view === 'trending' && filtered) {
            emptyMessage = 'Nothing is trending in that area yet.';
        } else if (view === 'trending') {
            emptyMessage = 'Nothing is trending yet. A location needs at least 10 interactions from 5 different people in the last 7 days.';
        } else if (filtered) {
            emptyMessage = 'No locations found in that area.';
        }

        let updatedAt = '';
        if (result.items.length > 0) updatedAt = new Date(result.items[0].computedAt).toLocaleString('en-US');

        let prevUrl = '';
        if (page > 1) prevUrl = buildUrl(view, city, region, page - 1);
        let nextUrl = '';
        if (page < totalPages) nextUrl = buildUrl(view, city, region, page + 1);

        res.render('trending', {
            title: viewLabels[view] + ' Locations',
            view: view,
            viewLabel: viewLabels[view],
            tabs: tabs,
            city: city,
            region: region,
            filtered: filtered,
            clearUrl: buildUrl(view, '', '', 1),
            items: items,
            hasItems: items.length > 0,
            emptyMessage: emptyMessage,
            total: result.total,
            page: page,
            totalPages: totalPages,
            hasPages: totalPages > 1,
            prevUrl: prevUrl,
            nextUrl: nextUrl,
            updatedAt: updatedAt
        });
    } catch (e) {
        console.error(e);
        res.status(500).send('Could not load the trending page.');
    }
});

export default router;

import { Router } from 'express';
import * as ratingData from '../data/ratings.js';
import {
    checkId,
    FRIENDLINESS_RESPONSES,
    RESTRICTION_OPTIONS,
    CROWD_LEVELS,
    TIME_SLOTS,
    DAYS_OF_WEEK
} from '../helpers.js';
 
const router = Router();
 
//mounted in routes/index.js with: app.use('/locations', ratingRoutes);
//so these paths become /locations/:locationId/rating and so on
 
 
//ratings need a logged-in user
//assumes the login code stores the user as req.session.user with an _id
const requireLogin = (req, res, next) => {
    if(!req.session.user || !req.session.user._id) return res.redirect('/login');
    next();
};
 
//thrown strings are our own validation messages; anything else is a server/DB error
const errorStatus = (e) => {
    if(e === 'Location not found' || e === 'Rating not found') return 404;
    if(typeof e === 'string') return 400;
    return 500;
};
const errorMessage = (e) => (typeof e === 'string' ? e : 'Something went wrong. Please try again.');
 
 
//---------- view models (so the templates don't need custom helpers) ----------
 
const STAR_LABELS = {
    lighting: 'Lighting',
    aestheticAppeal: 'Aesthetic / visual appeal',
    outdoorSpace: 'Outdoor space',
    networkingAtmosphere: 'Networking / social atmosphere'
};
const FRIENDLINESS_LABELS = {
    photoFriendliness: 'Photo friendly',
    videoFriendliness: 'Video friendly'
};
 
//values = an existing rating document, or the submitted form (req.body) after an error
const buildFormModel = (values = {}) => {
    const stars = Object.entries(STAR_LABELS).map(([field, label]) => {
        const current = values[field] === undefined || values[field] === null ? '' : String(values[field]);
        return {
            field,
            label,
            notRated: current === '',
            options: [1, 2, 3, 4, 5].map((n) => ({ value: n, checked: current === String(n) }))
        };
    });
 
    const friendliness = Object.entries(FRIENDLINESS_LABELS).map(([field, label]) => {
        const v = values[field] || {};
        let chosen = v.restrictions || [];
        if(typeof chosen === 'string') chosen = [chosen];
        return {
            field,
            label,
            notAnswered: !v.response,
            responses: FRIENDLINESS_RESPONSES.map((r) => ({ value: r, checked: v.response === r })),
            restrictions: RESTRICTION_OPTIONS.map((r) => ({ value: r, checked: chosen.includes(r) })),
            note: v.note || ''
        };
    });
 
    const c = values.crowdLevel || {};
    const crowd = {
        notAnswered: !c.response,
        levels: CROWD_LEVELS.map((l) => ({ value: l, label: l[0].toUpperCase() + l.slice(1), checked: c.response === l })),
        slots: TIME_SLOTS.map((s) => ({ value: s, selected: c.visitTimeSlot === s })),
        days: DAYS_OF_WEEK.map((d) => ({ value: d, selected: c.visitDayOfWeek === d }))
    };
 
    return { stars, friendliness, crowd };
};
 
const notEnoughText = (s) =>
    `Not enough ratings yet (${s.count} so far, ${s.needed} more needed)`;
 
const buildSummaryModel = (summary) => {
    const stars = Object.entries(STAR_LABELS).map(([field, label]) => {
        const s = summary[field];
        return s.display
            ? { label, text: `${s.average} stars from ${s.count} rating${s.count === 1 ? '' : 's'}` }
            : { label, text: notEnoughText(s) };
    });
 
    const friendliness = Object.entries(FRIENDLINESS_LABELS).map(([field, label]) => {
        const s = summary[field];
        if(!s.display) return { label, text: notEnoughText(s) };
        return {
            label,
            text: s.percent === null ? 'Mixed Reports' : `${s.result}, ${s.percent}%`,
            breakdown: s.breakdown,
            restrictions: s.restrictions,
            notes: s.notes
        };
    });
 
    const c = summary.crowdLevel;
    const crowd = c.display
        ? {
            text: `Usually ${c.level} (${c.count} reports)`,
            byTimeSlot: c.byTimeSlot.map((t) => ({
                timeSlot: t.timeSlot,
                text: t.level ? `${t.level} (${t.count})` : 'no reports'
            }))
        }
        : { text: notEnoughText(c) };
 
    return { totalRatings: summary.totalRatings, stars, friendliness, crowd };
};
 
const renderRatingPage = async (req, res, { status = 200, error = null, formValues = null } = {}) => {
    const locationId = req.params.locationId;
    const location = await ratingData.getLocationBasics(locationId);
    const userId = req.session.user._id;
    const existing = await ratingData.getRating(userId, locationId);
    const summary = await ratingData.getLocationRatingSummary(locationId);
 
    return res.status(status).render('rateLocation', {
        title: `Rate ${location.name}`,
        locationId,
        locationName: location.name,
        hasExistingRating: !!existing,
        saved: req.query.saved === '1',
        error,
        form: buildFormModel(formValues || existing || {}),
        summary: buildSummaryModel(summary)
    });
};
 
 
//---------- routes ----------
 
// Public rating summary: render a page for browsers and return JSON for API clients.
router.get('/:locationId/ratings/summary', async (req, res) => {
    const wantsPage = req.accepts(['json', 'html']) === 'html';
    res.vary('Accept');
    try
    {
        const locationId = checkId(req.params.locationId, 'Location id');
        const location = await ratingData.getLocationBasics(locationId);
        const summary = await ratingData.getLocationRatingSummary(locationId);

        if(wantsPage)
        {
            return res.render('locationRatingSummary', {
                title: `Ratings for ${location.name}`,
                locationId,
                locationName: location.name,
                summary: buildSummaryModel(summary)
            });
        }

        return res.json(summary);
    }
    catch(e)
    {
        if(wantsPage)
        {
            return res.status(errorStatus(e)).render('error', {
                title: 'Rating summary',
                error: errorMessage(e)
            });
        }
        return res.status(errorStatus(e)).json({ error: errorMessage(e) });
    }
});

 
//rating form (pre-filled with the user's existing rating) plus the current summary
router
    .route('/:locationId/rating')
    .get(requireLogin, async (req, res) => {
        try
        {
            checkId(req.params.locationId, 'Location id');
            return await renderRatingPage(req, res);
        }
        catch(e)
        {
            return res.status(errorStatus(e)).render('error', { title: 'Error', error: errorMessage(e) });
        }
    })
    //create or update the user's rating
    .post(requireLogin, async (req, res) => {
        const body = req.body || {};
        try
        {
            const locationId = checkId(req.params.locationId, 'Location id');
            await ratingData.upsertRating(req.session.user._id, locationId, body);
            return res.redirect(`/locations/${locationId}/rating?saved=1`);
        }
        catch(e)
        {
            //show the form again with what they typed and the error message
            try
            {
                return await renderRatingPage(req, res, {
                    status: errorStatus(e),
                    error: errorMessage(e),
                    formValues: body
                });
            }
            catch(e2)
            {
                return res.status(errorStatus(e2)).render('error', { title: 'Error', error: errorMessage(e2) });
            }
        }
    });
 
//delete the user's own rating (HTML forms can't send DELETE, so this is a POST)
router.post('/:locationId/rating/delete', requireLogin, async (req, res) => {
    try
    {
        const locationId = checkId(req.params.locationId, 'Location id');
        await ratingData.removeRating(req.session.user._id, locationId);
        return res.redirect(`/locations/${locationId}/rating`);
    }
    catch(e)
    {
        return res.status(errorStatus(e)).render('error', { title: 'Error', error: errorMessage(e) });
    }
});
 
export default router;
 
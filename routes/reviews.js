import { Router } from 'express';
import { checkId } from '../helpers.js';
import * as reviewData from '../data/reviews.js';

const router = Router();
const reviewPath = '/:locationId/reviews';

const showError = (res, status, message) =>
    res.status(status).render('error', { title: 'Location reviews', error: message });

// All review routes use the same location check.
router.param('locationId', async (req, res, next, value) => {
    let locationId;
    try {
        locationId = checkId(value, 'Location id');
    } catch (error) {
        return showError(res, 400, error);
    }
    const location = await reviewData.getReviewLocation(locationId);
    if (!location) return showError(res, 404, 'Location not found');
    req.reviewLocation = { locationId, locationName: location.name };
    next();
});

const renderReviews = async (req, res, formError) => {
    const { locationId, locationName } = req.reviewLocation;
    const entries = await reviewData.getLocationReviews(locationId);
    const userId = req.session.user?._id;
    const ownReview = entries.find((entry) => entry.userId.toString() === userId?.toString());
    // Keep what the user typed if the form fails validation.
    const formValues = formError ? req.body : ownReview;
    return res.render('locationReviews', {
        title: `Reviews for ${locationName}`,
        locationName,
        action: `/locations/${locationId}/reviews`,
        ratingLink: `/locations/${locationId}/rating`,
        entries,
        ownReview,
        body: typeof formValues?.body === 'string' ? formValues.body : '',
        stars: [1, 2, 3, 4, 5].map((value) => ({
            value,
            selected: String(value) === String(formValues?.rating)
        })),
        formError
    });
};

const requireLogin = (req, res, next) => {
    if (!req.session.user?._id) return showError(res, 401, 'Sign in to manage your review');
    next();
};

router
    .route(reviewPath)
    .get((req, res) => renderReviews(req, res))
    .post(requireLogin, async (req, res) => {
        const { locationId } = req.reviewLocation;
        try {
            await reviewData.saveReview(locationId, req.session.user._id, req.body ?? {});
        } catch (error) {
            if (typeof error !== 'string') throw error;
            res.status(400);
            return renderReviews(req, res, error);
        }
        return res.redirect(303, `/locations/${locationId}/reviews`);
    });

router.post(`${reviewPath}/delete`, requireLogin, async (req, res) => {
    const { locationId } = req.reviewLocation;
    await reviewData.removeReview(locationId, req.session.user._id);
    return res.redirect(303, `/locations/${locationId}/reviews`);
});

export default router;

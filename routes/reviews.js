import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { checkId } from '../helpers.js';
import * as reviewData from '../data/reviews.js';
import * as commentData from '../data/reviewComments.js';
import * as likeData from '../data/reviewLikes.js';

const router = Router();
const reviewPath = '/:locationId/reviews';
const interactionPath = reviewPath + '/:reviewId';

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
    const reviewIds = entries.map((entry) => entry._id);
    const [comments, likeCounts] = await Promise.all([
        commentData.getReviewComments(new ObjectId(locationId), reviewIds),
        likeData.getReviewLikeCounts(reviewIds, userId)
    ]);
    const reviewById = new Map();
    for (const entry of entries) {
        entry.id = entry._id.toString();
        entry.comments = [];
        entry.likeCount = 0;
        reviewById.set(entry.id, entry);
    }
    for (const comment of comments) {
        reviewById.get(comment.reviewId.toString()).comments.push({
            ...comment,
            id: comment._id.toString(),
            canEdit: comment.userId.toString() === userId?.toString()
        });
    }
    for (const like of likeCounts) {
        const entry = reviewById.get(like._id.toString());
        entry.likeCount = like.count;
        entry.likedByViewer = like.likedByViewer;
    }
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

// Each action must target an active review at this location.
const handleInteraction = (action) => async (req, res) => {
    const { locationId } = req.reviewLocation;
    const userId = req.session.user._id;
    try {
        const review = await reviewData.getActiveReview(locationId, req.params.reviewId);
        if (!review) return showError(res, 404, 'Review not found');
        const updated = await action(review, userId, req);
        if (updated === false) return showError(res, 404, 'Your comment was not found');
        return res.redirect(303, `/locations/${locationId}/reviews#review-${review._id}`);
    } catch (error) {
        if (typeof error !== 'string') throw error;
        return showError(res, 400, error);
    }
};

router.post(interactionPath + '/comments', requireLogin, handleInteraction(
    (review, userId, req) => commentData.addReviewComment(review, userId, req.body?.body)
));
router.post(interactionPath + '/comments/:commentId/edit', requireLogin, handleInteraction(
    (review, userId, req) => commentData.editReviewComment(review, userId, req.params.commentId, req.body?.body)
));
router.post(interactionPath + '/comments/:commentId/delete', requireLogin, handleInteraction(
    (review, userId, req) => commentData.removeReviewComment(review, userId, req.params.commentId)
));
router.post(interactionPath + '/like', requireLogin, handleInteraction(
    (review, userId) => likeData.likeReview(review._id, userId)
));
router.post(interactionPath + '/unlike', requireLogin, handleInteraction(
    (review, userId) => likeData.unlikeReview(review._id, userId)
));

export default router;

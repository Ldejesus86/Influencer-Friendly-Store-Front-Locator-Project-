import { Router } from 'express';
import { loginAdmin } from '../data/administrators.js';
import { requireAdmin } from '../middleware/middleware.js';
import {
    getPendingBusinessAccounts,
    reviewBusinessAccount
} from '../data/businessAccounts.js';
import {
    getPendingBusinessClaims,
    reviewBusinessClaim
} from '../data/businessClaims.js';
import {
    getPendingLocations,
    reviewLocation
} from '../data/locations.js';

const router = Router();

// Display administrator login form
router.get('/login', (req, res) => {
    return res.render('adminLogin', {
        title: 'Administrator Login'
    });
});

// Authenticate administrator
router.post('/login', async (req, res) => {
    const { email, password } = req.body || {};

    try {
        const admin = await loginAdmin(email, password);

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).send(
                    'Unable to initialize administrator session'
                );
            }

            req.session.admin = {
                _id: admin._id,
                displayName: admin.displayName
            };

            req.session.save((err) => {
                if (err) {
                    return res.status(500).send(
                        'Unable to save administrator session'
                    );
                }

                return res.redirect('/admin/dashboard');
            });
        });

    } catch (e) {
        return res.status(typeof e === 'string' ? 400 : 500)
            .render('adminLogin', {
                title: 'Administrator Login',
                error: typeof e === 'string'
                    ? e
                    : 'Unable to authenticate administrator',
                email
            });
    }
});

// Display protected administrator dashboard
router.get('/dashboard', requireAdmin, (req, res) => {
    return res.render('adminDashboard', {
        title: 'Administrator Dashboard',
        admin: res.locals.admin
    });
});

// Destroy administrator session
router.post('/logout', requireAdmin, (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).send(
                'Unable to log out administrator'
            );
        }

        res.clearCookie('SocialExperimentAuthState');

        return res.redirect('/admin/login');
    });
});

router.get('/business-accounts', requireAdmin, async (req, res) => {
    try {
        const accounts = await getPendingBusinessAccounts();

        return res.render('adminBusinessAccounts', {
            title: 'Business Account Verification',
            accounts
        });

    } catch (e) {
        return res.status(500).send(
            'Unable to retrieve pending business accounts'
        );
    }
});

router.post('/business-accounts/:businessAccountId/review', requireAdmin, async (req, res) => {
    const { businessAccountId } = req.params;
    const { verificationStatus } = req.body || {};

    try {
        await reviewBusinessAccount(
            businessAccountId,
            verificationStatus
        );

        return res.redirect('/admin/business-accounts');

    } catch (e) {
        return res.status(typeof e === 'string' ? 400 : 500)
            .send(
                typeof e === 'string'
                    ? e
                    : 'Unable to review business account'
            );
    }
});

router.get('/business-claims', requireAdmin, async (req, res) => {
    try {
        const claims = await getPendingBusinessClaims();

        return res.render('adminBusinessClaims', {
            title: 'Business Ownership Claim Review',
            claims
        });

    } catch (e) {
        console.error(e);

        return res.status(500).send(
            'Unable to retrieve pending business ownership claims'
        );
    }
});

router.post(
    '/business-claims/:businessClaimId/review',
    requireAdmin,
    async (req, res) => {
        try {
            const { businessClaimId } = req.params;
            const { claimStatus, reviewNotes } = req.body;

            const notes = typeof reviewNotes === 'string' &&
                reviewNotes.trim() === ''
                ? null
                : reviewNotes;

            await reviewBusinessClaim(
                businessClaimId,
                res.locals.admin._id,
                claimStatus,
                notes
            );

            return res.redirect('/admin/business-claims');

        } catch (e) {
            const status = typeof e === 'string' ? 400 : 500;

            return res.status(status).send(
                typeof e === 'string'
                    ? e
                    : 'Unable to review business ownership claim'
            );
        }
    }
);

router.get('/locations', requireAdmin, async (req, res) => {
    try {
        const locations = await getPendingLocations();

        return res.render('adminLocations', {
            title: 'Location Listing Moderation',
            locations
        });
    } catch (e) {
        console.error(e);

        return res.status(500).send(
            'Unable to retrieve pending locations'
        );
    }
});

router.post('/locations/:locationId/review', requireAdmin, async (req, res) => {
    try {
        const { locationId } = req.params;
        const { listingStatus } = req.body;

        await reviewLocation(locationId, listingStatus);

        return res.redirect('/admin/locations');
    } catch (e) {
        if (typeof e === 'string') {
            return res.status(400).send(e);
        }

        console.error(e);

        return res.status(500).send('Unable to review location');
    }
});

export default router;
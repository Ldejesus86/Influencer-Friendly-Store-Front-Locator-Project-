import { Router } from 'express';

import {
    createBusinessAccount,
    getBusinessAccountByUserId,
} from '../data/businessAccounts.js';

import {
    createBusinessClaim,
    getBusinessClaimsByAccountId,
    getClaimableLocations
} from '../data/businessClaims.js';

import {
    getManagedLocations,
    getLocationById,
    updateBusinessLocation
} from '../data/locations.js';

import { requireRole } from '../middleware/middleware.js';

const router = Router();

router.use(requireRole('business'));

router.get('/dashboard', async (req, res) => {
    try {
        const account = await getBusinessAccountByUserId(
            req.session.user._id
        );

        return res.render('businessDashboard', {
            title: 'Business Dashboard',
            account,
            isVerified: account !== null && account.verificationStatus === 'Verified'
        });

    } catch (e) {
        return res.status(500).send(
            'Unable to retrieve business account'
        );
    }
});

router.post('/create', async (req, res) => {
    const { businessName } = req.body || {};

    try {
        await createBusinessAccount(
            req.session.user._id,
            businessName
        );

        return res.redirect('/business/dashboard');

    } catch (e) {
        return res.status(typeof e === 'string' ? 400 : 500)
            .render('businessDashboard', {
                title: 'Business Dashboard',
                error: typeof e === 'string'
                    ? e
                    : 'Unable to create business account',
                businessName
            });
    }
});

router.get('/claims', async (req, res) => {
    try {
        const account = await getBusinessAccountByUserId(
            req.session.user._id
        );

        if (account === null) {
            return res.redirect('/business/dashboard');
        }

        if (account.verificationStatus !== 'Verified') {
            return res.status(403).send(
                'Business account must be verified to access ownership claims'
            );
        }

        const claims = await getBusinessClaimsByAccountId(account._id);
        const claimableLocations = await getClaimableLocations();

        return res.render('businessClaims', {
            title: 'Business Ownership Claims',
            account,
            claims,
            claimableLocations
        });

    } catch (e) {
        console.error(e);

        return res.status(500).send(
            'Unable to retrieve business ownership claims'
        );
    }
});

router.post('/claims', async (req, res) => {
    try {
        const account = await getBusinessAccountByUserId(
            req.session.user._id
        );

        if (account === null) {
            return res.redirect('/business/dashboard');
        }

        if (account.verificationStatus !== 'Verified') {
            return res.status(403).send(
                'Business account must be verified to submit ownership claims'
            );
        }

        const {
            locationId,
            applicantName,
            relationshipToBusiness,
            businessEmail,
            supportingDocuments
        } = req.body;

        const documents = typeof supportingDocuments === 'string'
            ? supportingDocuments.split('\n')
                .map((document) => document.trim())
                .filter((document) => document !== '')
            : [];

        await createBusinessClaim(
            account._id,
            locationId,
            applicantName,
            relationshipToBusiness,
            businessEmail,
            documents
        );

        return res.redirect('/business/claims');

    } catch (e) {
        const status = typeof e === 'string' ? 400 : 500;

        return res.status(status).send(
            typeof e === 'string'
                ? e
                : 'Unable to submit business ownership claim'
        );
    }
});

router.get('/locations', async (req, res) => {
    try {
        const account = await getBusinessAccountByUserId(
            req.session.user._id
        );

        if (!account || account.verificationStatus !== 'Verified') {
            return res.status(403).send(
                'Verified business account required'
            );
        }

        const locations = await getManagedLocations(account._id);

        return res.render('businessLocations', {
            title: 'Manage Business Locations',
            locations,
            updated: req.query.updated==='1'
        });
    } catch (e) {
        console.error(e);

        return res.status(500).send(
            'Unable to retrieve managed locations'
        );
    }
});

router.get('/locations/:locationId/edit', async (req, res) => {
    try {
        const account = await getBusinessAccountByUserId(
            req.session.user._id
        );

        if (!account || account.verificationStatus !== 'Verified') {
            return res.status(403).send(
                'Verified business account required'
            );
        }

        const location = await getLocationById(req.params.locationId);

        if (
            location.primaryBusinessAccountId !== account._id ||
            location.listingStatus !== 'Approved'
        ) {
            return res.status(403).send(
                'Location management access denied'
            );
        }

        return res.render('editBusinessLocation', {
            title: 'Edit Business Location',
            location,
            formData: {
                ...location,
                contentCategories: location.contentCategories.join(', '),
                creatorFriendlyAttributes:
                    location.creatorFriendlyAttributes.join(', '),
                photos: location.photos.join('\n')
            }
        });
    } catch (e) {
        if (typeof e === 'string') {
            return res.status(
                e === 'Location not found' ? 404 : 400
            ).send(e);
        }

        console.error(e);

        return res.status(500).send('Unable to retrieve location');
    }
});

router.post('/locations/:locationId/edit', async (req, res) => {
    try {
        const account = await getBusinessAccountByUserId(
            req.session.user._id
        );

        if (!account || account.verificationStatus !== 'Verified') {
            return res.status(403).send(
                'Verified business account required'
            );
        }

        const input = {
            ...req.body,
            contentCategories: req.body.contentCategories
                ? req.body.contentCategories.split(',') : [],
            photos: req.body.photos
                ? req.body.photos.split('\n') : [],
            creatorFriendlyAttributes: req.body.creatorFriendlyAttributes
                ? req.body.creatorFriendlyAttributes.split(',') : []
        };

        await updateBusinessLocation(
            account._id,
            req.params.locationId,
            input
        );

        return res.redirect('/business/locations?updated=1');
    } catch (e) {
        if (typeof e === 'string') {
            const status =
                e === 'Approved location not found or ownership access denied'
                    ? 403 : 400;

            return res.status(status).send(e);
        }

        console.error(e);

        return res.status(500).send('Unable to update location');
    }
});


export default router;
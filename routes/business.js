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

export default router;
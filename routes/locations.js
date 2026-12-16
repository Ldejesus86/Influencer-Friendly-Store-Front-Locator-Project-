import { Router } from 'express';

import {
    createLocation,
    getLocationById,
    getApprovedLocations
} from '../data/locations.js';

import {
    requireAuthentication
} from '../middleware/middleware.js';

const router = Router();

router.get('/', async (req, res) => {
    try {
        const locations = await getApprovedLocations();

        return res.render('locations', {
            title: 'Discover Locations',
            locations,
            submitted: req.query.submitted==='1'
        });
    } catch (e) {
        console.error(e);

        return res.status(500).send('Unable to retrieve locations');
    }
});

router.get('/submit', requireAuthentication, (req, res) => {
    return res.render('submitLocation', {
        title: 'Submit a Location'
    });
});

router.post('/submit', requireAuthentication, async (req, res) => {
    try {
        const input = {
            ...req.body,
            contentCategories: req.body.contentCategories
                ? req.body.contentCategories.split(',') : [],
            photos: req.body.photos
                ? req.body.photos.split('\n') : [],
            creatorFriendlyAttributes: req.body.creatorFriendlyAttributes
                ? req.body.creatorFriendlyAttributes.split(',') : []
        };

        await createLocation(req.session.user._id, input);

        return res.redirect('/locations?submitted=1');
    } catch (e) {
        if (typeof e !== 'string') {
            console.error(e);
        }

        return res.status(typeof e === 'string' ? 400 : 500)
            .render('submitLocation', {
                title: 'Submit a Location',
                error: typeof e === 'string'
                    ? e : 'Unable to submit location',
                formData: req.body
            });
    }
});

router.get('/:locationId', async (req, res) => {
    try {
        const location = await getLocationById(req.params.locationId);

        if (location.listingStatus !== 'Approved') {
            return res.status(404).send('Location not found');
        }

        return res.render('locationDetails', {
            title: location.name,
            location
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

export default router;
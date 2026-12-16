//TEMPORARY test login for the ratings feature.
//Delete this file (and its line in routes/index.js) once the real login is built.
//Visiting /dev-login pretends you logged in as the shared test user from tasks/seed.js
//and sends you to the test location's rating page.
 
import { Router } from 'express';
 
const TEST_LOCATION_ID = '64b000000000000000000001';
const TEST_USER_ID = '650000000000000000000001';
 
const router = Router();
 
router.get('/', (req, res) => {
    //same shape the real login should use
    req.session.user = { _id: TEST_USER_ID, username: 'testuser', role: 'general' };
    return res.redirect(`/locations/${TEST_LOCATION_ID}/rating`);
});
 
export default router;
 
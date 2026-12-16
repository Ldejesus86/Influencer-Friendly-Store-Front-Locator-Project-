import { Router } from 'express';
import { loginAdmin } from '../data/administrators.js';
import { requireAdmin } from '../middleware/middleware.js';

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

export default router;
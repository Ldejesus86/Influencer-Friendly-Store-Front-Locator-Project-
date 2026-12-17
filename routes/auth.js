import { Router } from 'express';
import { registerUser, loginUser, getUserById } from '../data/users.js';
import { requireAuthentication } from '../middleware/middleware.js'

const router = Router();

const redirectIfAuthenticated = (req, res, next) => {
    if (req.session.user) {
        return res.redirect('/profile');
    }
    next();
};

// Display registration form
router.get('/register', redirectIfAuthenticated, (req, res) => {
    return res.render('register', {
        title: 'Create Account'
    });
});

// Process registration
router.post('/register', redirectIfAuthenticated, async (req, res) => {
    const {
        firstName,
        lastName,
        username,
        email,
        password,
        confirmPassword,
        role,
        city,
        state,
        bio
    } = req.body || {};

    try {
        await registerUser({
            firstName,
            lastName,
            username,
            email,
            password,
            confirmPassword,
            role,
            city,
            state,
            bio
        });

        return res.redirect('/login?registered=1');

    } catch (e) {
        return res.status(typeof e === 'string' ? 400 : 500)
            .render('register', {
                title: 'Create Account',
                error: typeof e === 'string' ? e : 'Unable to create account',
                form: {
                    firstName,
                    lastName,
                    username,
                    email,
                    role,
                    city,
                    state,
                    bio
                }
            });
    }
});

// Display login form
router.get('/login', redirectIfAuthenticated, (req, res) => {
    return res.render('login', {
        title: 'Login',
        registered: req.query.registered === '1'
    });
});

// Authenticate user
router.post('/login', redirectIfAuthenticated, async (req, res) => {
    const { email, password } = req.body || {};

    try {
        const user = await loginUser(email, password);

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).send('Unable to initialize session');
            }

            req.session.user = {
                _id: user._id,
                username: user.username,
                role: user.role
            };

            req.session.save((err) => {
                if (err) {
                    return res.status(500).send('Unable to save session');
                }

                return res.redirect('/profile');
            });
        });
    } catch (e) {
        return res.status(typeof e === 'string' ? 400 : 500)
            .render('login', {
                title: 'Login',
                error: typeof e === 'string' ? e : 'Unable to log in',
                email
            });
    }
});

// Destroy authenticated session
router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).send('Unable to log out');
        }

        res.clearCookie('SocialExperimentAuthState');
        return res.redirect('/login');
    });
});

// Display authenticated user profile
router.get('/profile', requireAuthentication, async (req, res) => {
    try {
        const user = await getUserById(req.session.user._id);

        return res.render('profile', {
            title: 'My Profile',
            profile: user,
            isBusiness: user.role === 'business'
        });
    } catch (e) {
        if (e === 'User not found') {
            return res.status(404).send(e);
        }

        return res.status(500).send('Unable to retrieve user profile');
    }
});

export default router;
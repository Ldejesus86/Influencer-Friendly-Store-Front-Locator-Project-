import { getAdminById } from '../data/administrators.js';

export const requireAuthentication = (req, res, next) => {
    if
    (
        req.session.user === undefined ||
        req.session.user === null ||
        req.session.user._id === undefined ||
        req.session.user._id === ''
    ) {
        return res.redirect('/login');
    }

    next();
};

export const requireRole = (...allowedRoles) => {
    return (req, res, next) => {
        if
        (
            req.session.user === undefined ||
            req.session.user === null ||
            req.session.user._id === undefined ||
            req.session.user._id === ''
        )
        {
            return res.redirect('/login');
        }

        if (!allowedRoles.includes(req.session.user.role)) {
            return res.status(403).send('Access denied');
        }

        next();
    };
};

export const requireAdmin = async (req, res, next) => {
    if (
        req.session.admin === undefined ||
        req.session.admin === null ||
        req.session.admin._id === undefined ||
        req.session.admin._id === null ||
        req.session.admin._id === ''
    ) {
        return res.redirect('/admin/login');
    }

    try {
        const admin = await getAdminById(req.session.admin._id);

        res.locals.admin = admin;

        next();

    } catch (e) {
        if (typeof e === 'string') {
            delete req.session.admin;

            return res.redirect('/admin/login');
        }

        return res.status(500).send(
            'Unable to verify administrator access'
        );
    }
};
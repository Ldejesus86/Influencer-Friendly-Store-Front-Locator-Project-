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
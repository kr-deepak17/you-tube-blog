const { validateToken } = require("../services/authentication");

function checkForAuthenticationCookie(cookieName) {
    return (req, res, next) => {
        const tokenCookieValue = req.cookies ? req.cookies[cookieName] : null;
        if (!tokenCookieValue) {
            res.locals.user = null;
            return next();
        }
        try {
            const userPayload = validateToken(tokenCookieValue);
            req.user = userPayload;
            res.locals.user = userPayload;
        } catch (error) {
            res.clearCookie(cookieName);
            res.locals.user = null;
        }
        return next();
    };
}

function requireAuth(req, res, next) {
    if (!req.user) {
        if (req.originalUrl && req.originalUrl.includes("/api/")) {
            return res.status(401).json({ error: "Please sign in to continue." });
        }
        const returnTo = encodeURIComponent(req.originalUrl || "/");
        return res.redirect(`/user/signin?next=${returnTo}`);
    }
    return next();
}

module.exports = {
    checkForAuthenticationCookie,
    requireAuth,
};

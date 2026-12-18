const { Router } = require("express");
const mongoose = require("mongoose");
const User = require("../models/user");
const Blog = require("../models/blog");
const { createTokenForUser } = require("../services/authentication");
const { requireAuth } = require("../middlewares/auth");
const { upload } = require("../middlewares/upload");
const { formatDate, timeAgo, generateExcerpt, safeAvatar } = require("../services/utils");

const router = Router();

const COOKIE_OPTIONS = {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    secure: process.env.NODE_ENV === "production",
};

function safeRedirectPath(raw) {
    if (typeof raw !== "string") return "/";
    if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
    return "/";
}

router.get("/signin", (req, res) => {
    if (req.user) return res.redirect("/");
    return res.render("signin", {
        pageTitle: "Log in",
        next: safeRedirectPath(req.query.next),
        error: null,
    });
});

router.get("/signup", (req, res) => {
    if (req.user) return res.redirect("/");
    return res.render("signup", {
        pageTitle: "Create account",
        next: safeRedirectPath(req.query.next),
        error: null,
        values: {},
    });
});

router.post("/signup", async (req, res) => {
    const fullName = String(req.body.fullName || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const nextPath = safeRedirectPath(req.body.next);

    if (!fullName || fullName.length < 2) {
        return res.status(400).render("signup", {
            pageTitle: "Create account",
            next: nextPath,
            error: "Please enter your full name (at least 2 characters).",
            values: { fullName, email },
        });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).render("signup", {
            pageTitle: "Create account",
            next: nextPath,
            error: "Please enter a valid email address.",
            values: { fullName, email },
        });
    }

    if (password.length < 6) {
        return res.status(400).render("signup", {
            pageTitle: "Create account",
            next: nextPath,
            error: "Password must be at least 6 characters long.",
            values: { fullName, email },
        });
    }

    try {
        const existing = await User.findOne({ email });
        if (existing) {
            return res.status(409).render("signup", {
                pageTitle: "Create account",
                next: nextPath,
                error: "An account with that email already exists. Try logging in instead.",
                values: { fullName, email },
            });
        }

        const user = await User.create({
            fullName,
            email,
            password,
        });

        const token = createTokenForUser(user);
        return res.cookie("token", token, COOKIE_OPTIONS).redirect(nextPath);
    } catch (error) {
        console.error("Signup error:", error);
        const msg =
            error.code === 11000
                ? "That email is already registered."
                : "Could not create account. Please try again.";
        return res.status(500).render("signup", {
            pageTitle: "Create account",
            next: nextPath,
            error: msg,
            values: { fullName, email },
        });
    }
});

router.post("/signin", async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const nextPath = safeRedirectPath(req.body.next);

    if (!email || !password) {
        return res.status(400).render("signin", {
            pageTitle: "Log in",
            next: nextPath,
            error: "Please enter both your email and password.",
        });
    }

    try {
        const { token } = await User.matchPasswordAndGenerateToken(email, password);
        return res.cookie("token", token, COOKIE_OPTIONS).redirect(nextPath);
    } catch (error) {
        return res.status(401).render("signin", {
            pageTitle: "Log in",
            next: nextPath,
            error: "Incorrect email or password. Please try again.",
        });
    }
});

router.get("/logout", (req, res) => {
    return res.clearCookie("token").redirect("/");
});

router.get("/settings", requireAuth, async (req, res) => {
    const userDoc = await User.findById(req.user._id).lean();
    if (!userDoc) {
        return res.clearCookie("token").redirect("/user/signin");
    }
    return res.render("settings", {
        pageTitle: "Profile settings",
        profile: userDoc,
        success: req.query.saved === "1" ? "Your profile has been updated." : null,
        error: null,
        safeAvatar,
    });
});

router.post("/settings", requireAuth, (req, res) => {
    upload.single("avatar")(req, res, async (uploadErr) => {
        const userDoc = await User.findById(req.user._id);
        if (!userDoc) {
            return res.clearCookie("token").redirect("/user/signin");
        }

        if (uploadErr) {
            return res.status(400).render("settings", {
                pageTitle: "Profile settings",
                profile: userDoc,
                success: null,
                error: uploadErr.message,
                safeAvatar,
            });
        }

        const fullName = String(req.body.fullName || "").trim();
        const bio = String(req.body.bio || "").trim().slice(0, 280);
        let website = String(req.body.website || "").trim();

        if (!fullName || fullName.length < 2) {
            return res.status(400).render("settings", {
                pageTitle: "Profile settings",
                profile: userDoc,
                success: null,
                error: "Name must be at least 2 characters.",
                safeAvatar,
            });
        }

        if (website) {
            if (/^javascript:/i.test(website) || /^data:/i.test(website)) {
                website = "";
            } else if (!/^https?:\/\//i.test(website)) {
                website = `https://${website}`;
            }
        }

        userDoc.fullName = fullName;
        userDoc.bio = bio;
        userDoc.website = website;
        if (req.file) {
            userDoc.profileImageUrl = `/images/uploads/${req.file.filename}`;
        }
        await userDoc.save();

        const freshToken = createTokenForUser(userDoc);
        return res
            .cookie("token", freshToken, COOKIE_OPTIONS)
            .redirect("/user/settings?saved=1");
    });
});

router.get("/:id", async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return next();
    }

    const author = await User.findById(req.params.id)
        .select("fullName profileImageUrl bio website createdAt role")
        .lean();

    if (!author) {
        return next();
    }

    const publishedFilter = {
        createdBy: author._id,
        $or: [{ status: "published" }, { status: { $exists: false } }],
    };

    const blogs = await Blog.find(publishedFilter)
        .sort({ createdAt: -1 })
        .populate("createdBy", "fullName profileImageUrl")
        .lean();

    const totalViews = blogs.reduce((acc, b) => acc + (b.views || 0), 0);
    const totalLikes = blogs.reduce((acc, b) => acc + (b.likes ? b.likes.length : 0), 0);

    let bookmarkedSet = new Set();
    if (req.user) {
        const viewer = await User.findById(req.user._id).select("bookmarks").lean();
        if (viewer && Array.isArray(viewer.bookmarks)) {
            bookmarkedSet = new Set(viewer.bookmarks.map((id) => id.toString()));
        }
    }

    return res.render("profile", {
        pageTitle: `${author.fullName} — Author`,
        author,
        blogs,
        totalViews,
        totalLikes,
        bookmarkedSet,
        isOwner: req.user && req.user._id === author._id.toString(),
        formatDate,
        timeAgo,
        generateExcerpt,
        safeAvatar,
    });
});

module.exports = router;

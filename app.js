require("dotenv").config();
const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");

const userRoute = require("./routes/user");
const blogRoute = require("./routes/blog");
const Blog = require("./models/blog");
const Comment = require("./models/comment");
const User = require("./models/user");
const { checkForAuthenticationCookie, requireAuth } = require("./middlewares/auth");
const {
    CATEGORIES,
    formatDate,
    timeAgo,
    calculateReadingTime,
    generateExcerpt,
    safeCoverImage,
    safeAvatar,
} = require("./services/utils");

const app = express();
const PORT = process.env.PORT || 8000;

mongoose
    .connect(process.env.MONGO_URL)
    .then(() => console.log("MongoDB connected successfully"))
    .catch((err) => console.error("MongoDB connection error:", err.message));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(checkForAuthenticationCookie("token"));
app.use(express.static(path.join(__dirname, "public")));

// Shared template locals
app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    res.locals.categories = CATEGORIES;
    res.locals.formatDate = formatDate;
    res.locals.timeAgo = timeAgo;
    res.locals.safeCoverImage = safeCoverImage;
    res.locals.safeAvatar = safeAvatar;
    next();
});

const PUBLISHED_QUERY = {
    $or: [{ status: "published" }, { status: { $exists: false } }],
};

// Public Editorial Homepage
app.get("/", async (req, res) => {
    const q = String(req.query.q || "").trim();
    const activeCategory = CATEGORIES.includes(req.query.category) ? req.query.category : "All";
    const activeTag = String(req.query.tag || "").trim().toLowerCase();
    const sort = ["latest", "popular", "liked"].includes(req.query.sort)
        ? req.query.sort
        : "latest";

    const filter = { ...PUBLISHED_QUERY };
    const andClauses = [];

    if (activeCategory !== "All") {
        andClauses.push({ category: activeCategory });
    }
    if (activeTag) {
        andClauses.push({ tags: activeTag });
    }
    if (q) {
        const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        andClauses.push({
            $or: [
                { title: safeRegex },
                { excerpt: safeRegex },
                { body: safeRegex },
                { category: safeRegex },
                { tags: safeRegex },
            ],
        });
    }
    if (andClauses.length > 0) {
        filter.$and = andClauses;
    }

    let sortSpec = { createdAt: -1 };
    if (sort === "popular") sortSpec = { views: -1, createdAt: -1 };

    const [rawBlogs, showcaseBlogs, authorsCount, totalStories, viewerDoc] = await Promise.all([
        Blog.find(filter)
            .sort(sortSpec)
            .populate("createdBy", "fullName profileImageUrl")
            .lean(),
        Blog.find(PUBLISHED_QUERY)
            .sort({ views: -1, createdAt: -1 })
            .limit(5)
            .populate("createdBy", "fullName profileImageUrl")
            .lean(),
        User.countDocuments({}),
        Blog.countDocuments(PUBLISHED_QUERY),
        req.user ? User.findById(req.user._id).select("bookmarks").lean() : Promise.resolve(null),
    ]);

    let blogs = rawBlogs;
    if (sort === "liked") {
        blogs = [...rawBlogs].sort(
            (a, b) => (b.likes ? b.likes.length : 0) - (a.likes ? a.likes.length : 0)
        );
    }

    // Fetch comment counts for displayed blogs
    const blogIds = blogs.map((b) => b._id);
    const commentAgg =
        blogIds.length > 0
            ? await Comment.aggregate([
                  { $match: { blogId: { $in: blogIds } } },
                  { $group: { _id: "$blogId", count: { $sum: 1 } } },
              ])
            : [];
    const commentCounts = new Map(commentAgg.map((c) => [c._id.toString(), c.count]));

    const bookmarkedSet = new Set(
        viewerDoc && Array.isArray(viewerDoc.bookmarks)
            ? viewerDoc.bookmarks.map((id) => id.toString())
            : []
    );

    // Collect trending tags across published stories
    const tagFreq = new Map();
    for (const b of showcaseBlogs.length ? showcaseBlogs : blogs) {
        for (const t of b.tags || []) {
            tagFreq.set(t, (tagFreq.get(t) || 0) + 1);
        }
    }
    const trendingTags = [...tagFreq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([tag]) => tag);

    res.render("home", {
        pageTitle: "Blogify — Write bolder. Read deeper.",
        blogs,
        showcaseBlogs,
        q,
        activeCategory,
        activeTag,
        sort,
        trendingTags,
        commentCounts,
        bookmarkedSet,
        stats: { totalStories, authorsCount },
        calculateReadingTime,
        generateExcerpt,
    });
});

// Author Studio Dashboard (Published / Drafts / Saved Bookmarks)
app.get("/studio", requireAuth, async (req, res) => {
    const tab = ["published", "drafts", "saved"].includes(req.query.tab)
        ? req.query.tab
        : "published";

    const [myBlogs, userDoc] = await Promise.all([
        Blog.find({ createdBy: req.user._id }).sort({ updatedAt: -1 }).lean(),
        User.findById(req.user._id)
            .populate({
                path: "bookmarks",
                populate: { path: "createdBy", select: "fullName profileImageUrl" },
            })
            .lean(),
    ]);

    const publishedBlogs = myBlogs.filter((b) => !b.status || b.status === "published");
    const draftBlogs = myBlogs.filter((b) => b.status === "draft");
    const savedBlogs = userDoc && Array.isArray(userDoc.bookmarks)
        ? userDoc.bookmarks.filter(Boolean)
        : [];

    const myBlogIds = myBlogs.map((b) => b._id);
    const totalComments =
        myBlogIds.length > 0 ? await Comment.countDocuments({ blogId: { $in: myBlogIds } }) : 0;

    const totalViews = myBlogs.reduce((sum, b) => sum + (b.views || 0), 0);
    const totalLikes = myBlogs.reduce((sum, b) => sum + (b.likes ? b.likes.length : 0), 0);

    res.render("studio", {
        pageTitle: "Creator Studio",
        tab,
        publishedBlogs,
        draftBlogs,
        savedBlogs,
        stats: {
            published: publishedBlogs.length,
            drafts: draftBlogs.length,
            views: totalViews,
            likes: totalLikes,
            comments: totalComments,
            saved: savedBlogs.length,
        },
        generateExcerpt,
        calculateReadingTime,
    });
});

// Authors directory page
app.get("/authors", async (req, res) => {
    const users = await User.find({})
        .select("fullName profileImageUrl bio website createdAt")
        .sort({ createdAt: -1 })
        .lean();

    const blogAgg = await Blog.aggregate([
        { $match: PUBLISHED_QUERY },
        {
            $group: {
                _id: "$createdBy",
                postsCount: { $sum: 1 },
                totalViews: { $sum: { $ifNull: ["$views", 0] } },
                totalLikes: { $sum: { $size: { $ifNull: ["$likes", []] } } },
            },
        },
    ]);

    const statsMap = new Map(blogAgg.map((r) => [String(r._id), r]));
    const authors = users
        .map((u) => {
            const s = statsMap.get(u._id.toString()) || {
                postsCount: 0,
                totalViews: 0,
                totalLikes: 0,
            };
            return { ...u, ...s };
        })
        .sort((a, b) => b.postsCount - a.postsCount || b.totalViews - a.totalViews);

    res.render("authors", {
        pageTitle: "Authors & Voices",
        authors,
    });
});

app.use("/user", userRoute);
app.use("/blog", blogRoute);

// 404 handler
app.use((req, res) => {
    res.status(404).render("error", {
        pageTitle: "Page not found",
        statusCode: 404,
        heading: "We couldn't find that page",
        message: "The story or page you're looking for may have been moved, renamed, or deleted.",
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error("Unhandled app error:", err);
    if (res.headersSent) return next(err);
    res.status(err.status || 500).render("error", {
        pageTitle: "Something went wrong",
        statusCode: err.status || 500,
        heading: "Something went sideways",
        message:
            process.env.NODE_ENV === "production"
                ? "Please refresh the page or head back home."
                : err.message || "Unexpected server error.",
    });
});

app.listen(PORT, () => console.log(`Server started at http://localhost:${PORT}`));

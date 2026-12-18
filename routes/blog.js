const { Router } = require("express");
const mongoose = require("mongoose");
const Blog = require("../models/blog");
const Comment = require("../models/comment");
const User = require("../models/user");
const { requireAuth } = require("../middlewares/auth");
const { upload } = require("../middlewares/upload");
const {
    CATEGORIES,
    calculateReadingTime,
    generateExcerpt,
    formatDate,
    timeAgo,
    renderMarkdown,
    parseTags,
    safeCoverImage,
    safeAvatar,
} = require("../services/utils");

const router = Router();

const PUBLISHED_QUERY = {
    $or: [{ status: "published" }, { status: { $exists: false } }],
};

// Live instant search API for ⌘K command palette
router.get("/api/search", async (req, res) => {
    const q = String(req.query.q || "").trim();
    const filter = { ...PUBLISHED_QUERY };

    if (q) {
        const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$and = [
            {
                $or: [
                    { title: safeRegex },
                    { excerpt: safeRegex },
                    { body: safeRegex },
                    { category: safeRegex },
                    { tags: safeRegex },
                ],
            },
        ];
    }

    const [blogs, authors] = await Promise.all([
        Blog.find(filter)
            .sort({ createdAt: -1 })
            .limit(8)
            .populate("createdBy", "fullName profileImageUrl")
            .lean(),
        q
            ? User.find({
                  fullName: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
              })
                  .select("fullName profileImageUrl bio")
                  .limit(4)
                  .lean()
            : Promise.resolve([]),
    ]);

    return res.json({
        blogs: blogs.map((b) => ({
            _id: b._id,
            title: b.title,
            category: b.category || "Lifestyle",
            coverImageURL: safeCoverImage(b.coverImageURL),
            readingTime: b.readingTime || calculateReadingTime(b.body),
            authorName: b.createdBy ? b.createdBy.fullName : "Unknown Author",
            date: formatDate(b.createdAt),
        })),
        authors: authors.map((a) => ({
            _id: a._id,
            fullName: a.fullName,
            bio: a.bio || "Writer on Blogify",
            profileImageUrl: safeAvatar(a.profileImageUrl),
        })),
    });
});

// Toggle like on a blog post
router.post("/api/:id/like", requireAuth, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid story ID." });
    }

    const blog = await Blog.findById(req.params.id);
    if (!blog) {
        return res.status(404).json({ error: "Story not found." });
    }

    const userId = req.user._id.toString();
    const likes = Array.isArray(blog.likes) ? blog.likes.map((id) => id.toString()) : [];
    let liked = false;

    if (likes.includes(userId)) {
        blog.likes = blog.likes.filter((id) => id.toString() !== userId);
        liked = false;
    } else {
        blog.likes.push(req.user._id);
        liked = true;
    }

    await blog.save();
    return res.json({ liked, likesCount: blog.likes.length });
});

// Toggle bookmark on a blog post
router.post("/api/:id/bookmark", requireAuth, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid story ID." });
    }

    const blog = await Blog.findById(req.params.id).select("_id");
    if (!blog) {
        return res.status(404).json({ error: "Story not found." });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
        return res.status(401).json({ error: "Please sign in again." });
    }

    const blogIdStr = blog._id.toString();
    const existingBookmarks = Array.isArray(user.bookmarks)
        ? user.bookmarks.map((id) => id.toString())
        : [];

    let bookmarked = false;
    if (existingBookmarks.includes(blogIdStr)) {
        user.bookmarks = user.bookmarks.filter((id) => id.toString() !== blogIdStr);
        bookmarked = false;
    } else {
        user.bookmarks.push(blog._id);
        bookmarked = true;
    }

    await user.save();
    return res.json({ bookmarked, count: user.bookmarks.length });
});

// Toggle like on a comment
router.post("/api/comment/:commentId/like", requireAuth, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.commentId)) {
        return res.status(400).json({ error: "Invalid comment ID." });
    }

    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
        return res.status(404).json({ error: "Comment not found." });
    }

    const userId = req.user._id.toString();
    const likes = Array.isArray(comment.likes) ? comment.likes.map((id) => id.toString()) : [];
    let liked = false;

    if (likes.includes(userId)) {
        comment.likes = comment.likes.filter((id) => id.toString() !== userId);
        liked = false;
    } else {
        comment.likes.push(req.user._id);
        liked = true;
    }

    await comment.save();
    return res.json({ liked, likesCount: comment.likes.length });
});

// New Story Studio
router.get("/add-new", requireAuth, (req, res) => {
    return res.render("addBlog", {
        pageTitle: "Write a story",
        blog: null,
        categories: CATEGORIES,
        error: null,
    });
});

// Edit Story Studio
router.get("/edit/:id", requireAuth, async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return next();
    }

    const blog = await Blog.findById(req.params.id).lean();
    if (!blog) {
        return next();
    }

    const isOwner = blog.createdBy && blog.createdBy.toString() === req.user._id;
    const isAdmin = req.user.role === "ADMIN";
    if (!isOwner && !isAdmin) {
        return res.status(403).render("error", {
            pageTitle: "Access denied",
            statusCode: 403,
            heading: "You can't edit this story",
            message: "Only the story's author or an administrator can modify it.",
        });
    }

    return res.render("addBlog", {
        pageTitle: `Edit: ${blog.title}`,
        blog,
        categories: CATEGORIES,
        error: null,
    });
});

// Create blog post
router.post("/", requireAuth, (req, res) => {
    upload.single("coverImage")(req, res, async (uploadErr) => {
        if (uploadErr) {
            return res.status(400).render("addBlog", {
                pageTitle: "Write a story",
                blog: {
                    title: req.body.title || "",
                    excerpt: req.body.excerpt || "",
                    body: req.body.body || "",
                    category: req.body.category || "Lifestyle",
                    tags: parseTags(req.body.tags),
                    status: req.body.status === "draft" ? "draft" : "published",
                },
                categories: CATEGORIES,
                error: uploadErr.message,
            });
        }

        const title = String(req.body.title || "").trim();
        const body = String(req.body.body || "").trim();
        const category = CATEGORIES.includes(req.body.category)
            ? req.body.category
            : "Lifestyle";
        const status = req.body.status === "draft" ? "draft" : "published";
        const tags = parseTags(req.body.tags);
        const excerpt =
            String(req.body.excerpt || "").trim().slice(0, 280) || generateExcerpt(body, 150);

        if (!title || !body) {
            return res.status(400).render("addBlog", {
                pageTitle: "Write a story",
                blog: {
                    title,
                    excerpt: req.body.excerpt || "",
                    body,
                    category,
                    tags,
                    status,
                },
                categories: CATEGORIES,
                error: "Both a title and story content are required.",
            });
        }

        const coverImageURL = req.file ? `/images/uploads/${req.file.filename}` : "";
        const readingTime = calculateReadingTime(body);

        const blog = await Blog.create({
            title,
            excerpt,
            body,
            category,
            tags,
            status,
            readingTime,
            coverImageURL,
            createdBy: req.user._id,
        });

        if (status === "draft") {
            return res.redirect("/studio?tab=drafts");
        }
        return res.redirect(`/blog/${blog._id}`);
    });
});

// Update blog post
router.post("/edit/:id", requireAuth, (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return next();
    }

    upload.single("coverImage")(req, res, async (uploadErr) => {
        const blog = await Blog.findById(req.params.id);
        if (!blog) return next();

        const isOwner = blog.createdBy && blog.createdBy.toString() === req.user._id;
        const isAdmin = req.user.role === "ADMIN";
        if (!isOwner && !isAdmin) {
            return res.status(403).render("error", {
                pageTitle: "Access denied",
                statusCode: 403,
                heading: "You can't edit this story",
                message: "Only the story's author or an administrator can modify it.",
            });
        }

        if (uploadErr) {
            return res.status(400).render("addBlog", {
                pageTitle: `Edit: ${blog.title}`,
                blog,
                categories: CATEGORIES,
                error: uploadErr.message,
            });
        }

        const title = String(req.body.title || "").trim();
        const body = String(req.body.body || "").trim();
        const category = CATEGORIES.includes(req.body.category)
            ? req.body.category
            : blog.category || "Lifestyle";
        const status = req.body.status === "draft" ? "draft" : "published";
        const tags = parseTags(req.body.tags);
        const excerpt =
            String(req.body.excerpt || "").trim().slice(0, 280) || generateExcerpt(body, 150);

        if (!title || !body) {
            return res.status(400).render("addBlog", {
                pageTitle: `Edit: ${blog.title}`,
                blog: { ...blog.toObject(), title, excerpt, body, category, tags, status },
                categories: CATEGORIES,
                error: "Both a title and story content are required.",
            });
        }

        blog.title = title;
        blog.body = body;
        blog.excerpt = excerpt;
        blog.category = category;
        blog.tags = tags;
        blog.status = status;
        blog.readingTime = calculateReadingTime(body);

        if (req.body.removeCover === "1" && !req.file) {
            blog.coverImageURL = "";
        } else if (req.file) {
            blog.coverImageURL = `/images/uploads/${req.file.filename}`;
        }

        await blog.save();
        if (status === "draft") {
            return res.redirect("/studio?tab=drafts");
        }
        return res.redirect(`/blog/${blog._id}`);
    });
});

// Toggle publish status quickly from Studio
router.post("/status/:id", requireAuth, async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const blog = await Blog.findById(req.params.id);
    if (!blog) return next();

    const isOwner = blog.createdBy && blog.createdBy.toString() === req.user._id;
    const isAdmin = req.user.role === "ADMIN";
    if (!isOwner && !isAdmin) {
        return res.status(403).redirect("/studio");
    }

    blog.status = blog.status === "draft" ? "published" : "draft";
    await blog.save();
    return res.redirect(blog.status === "draft" ? "/studio?tab=drafts" : "/studio");
});

// Delete blog post
router.post("/delete/:id", requireAuth, async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const blog = await Blog.findById(req.params.id);
    if (!blog) return next();

    const isOwner = blog.createdBy && blog.createdBy.toString() === req.user._id;
    const isAdmin = req.user.role === "ADMIN";
    if (!isOwner && !isAdmin) {
        return res.status(403).render("error", {
            pageTitle: "Access denied",
            statusCode: 403,
            heading: "You can't delete this story",
            message: "Only the story's author or an administrator can delete it.",
        });
    }

    await Promise.all([
        Comment.deleteMany({ blogId: blog._id }),
        User.updateMany({ bookmarks: blog._id }, { $pull: { bookmarks: blog._id } }),
        Blog.findByIdAndDelete(blog._id),
    ]);

    return res.redirect("/studio");
});

// Create comment (or threaded reply)
router.post("/comment/:blogId", requireAuth, async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.blogId)) return next();

    const blog = await Blog.findById(req.params.blogId).select("_id");
    if (!blog) return next();

    const content = String(req.body.content || "").trim();
    if (!content) {
        return res.redirect(`/blog/${req.params.blogId}#comments`);
    }

    const parentId =
        req.body.parentId && mongoose.isValidObjectId(req.body.parentId)
            ? req.body.parentId
            : null;

    await Comment.create({
        content: content.slice(0, 1500),
        blogId: blog._id,
        parentId,
        createdBy: req.user._id,
    });

    return res.redirect(`/blog/${req.params.blogId}#comments`);
});

// Delete comment
router.post("/comment/delete/:commentId", requireAuth, async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.commentId)) return next();

    const comment = await Comment.findById(req.params.commentId);
    if (!comment) return next();

    const blog = await Blog.findById(comment.blogId).select("createdBy");
    const userId = req.user._id;
    const isCommentOwner = comment.createdBy && comment.createdBy.toString() === userId;
    const isBlogOwner = blog && blog.createdBy && blog.createdBy.toString() === userId;
    const isAdmin = req.user.role === "ADMIN";

    if (isCommentOwner || isBlogOwner || isAdmin) {
        await Promise.all([
            Comment.deleteMany({ parentId: comment._id }),
            Comment.findByIdAndDelete(comment._id),
        ]);
    }

    return res.redirect(`/blog/${comment.blogId}#comments`);
});

// View single blog post
router.get("/:id", async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return next();
    }

    const blog = await Blog.findById(req.params.id)
        .populate("createdBy", "fullName profileImageUrl bio website role createdAt");

    if (!blog) {
        return next();
    }

    const isOwner = Boolean(
        req.user && blog.createdBy && blog.createdBy._id.toString() === req.user._id
    );
    const isAdmin = Boolean(req.user && req.user.role === "ADMIN");

    if (blog.status === "draft" && !isOwner && !isAdmin) {
        return next();
    }

    // Increment views atomically without blocking render errors
    await Blog.findByIdAndUpdate(blog._id, { $inc: { views: 1 } }).catch(() => {});
    blog.views = (blog.views || 0) + 1;

    const [comments, relatedBlogs, viewerDoc] = await Promise.all([
        Comment.find({ blogId: blog._id })
            .sort({ createdAt: -1 })
            .populate("createdBy", "fullName profileImageUrl role")
            .lean(),
        Blog.find({
            _id: { $ne: blog._id },
            ...PUBLISHED_QUERY,
            ...(blog.category ? { category: blog.category } : {}),
        })
            .sort({ createdAt: -1 })
            .limit(3)
            .populate("createdBy", "fullName profileImageUrl")
            .lean(),
        req.user ? User.findById(req.user._id).select("bookmarks").lean() : Promise.resolve(null),
    ]);

    // If category has fewer than 3 related posts, top up with latest stories
    let related = relatedBlogs;
    if (related.length < 3) {
        const excludeIds = [blog._id, ...related.map((r) => r._id)];
        const extras = await Blog.find({
            _id: { $nin: excludeIds },
            ...PUBLISHED_QUERY,
        })
            .sort({ createdAt: -1 })
            .limit(3 - related.length)
            .populate("createdBy", "fullName profileImageUrl")
            .lean();
        related = [...related, ...extras];
    }

    // Group comments into top-level and replies
    const repliesMap = new Map();
    const topComments = [];
    for (const c of comments) {
        const parentKey = c.parentId ? c.parentId.toString() : null;
        if (parentKey) {
            if (!repliesMap.has(parentKey)) repliesMap.set(parentKey, []);
            repliesMap.get(parentKey).push(c);
        } else {
            topComments.push(c);
        }
    }
    for (const list of repliesMap.values()) {
        list.reverse(); // chronological order for replies
    }

    const { html: renderedBody, toc } = renderMarkdown(blog.body);
    const readingTime = blog.readingTime || calculateReadingTime(blog.body);
    const likes = Array.isArray(blog.likes) ? blog.likes.map((id) => id.toString()) : [];
    const isLiked = Boolean(req.user && likes.includes(req.user._id));
    const isBookmarked = Boolean(
        viewerDoc &&
            Array.isArray(viewerDoc.bookmarks) &&
            viewerDoc.bookmarks.some((id) => id.toString() === blog._id.toString())
    );

    return res.render("blog", {
        pageTitle: blog.title,
        blog,
        renderedBody,
        toc,
        readingTime,
        likesCount: likes.length,
        isLiked,
        isBookmarked,
        isOwner,
        isAdmin,
        topComments,
        repliesMap,
        totalComments: comments.length,
        related,
        formatDate,
        timeAgo,
        generateExcerpt,
        safeCoverImage,
        safeAvatar,
    });
});

module.exports = router;

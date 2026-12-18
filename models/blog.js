const { Schema, model } = require("mongoose");
const { CATEGORIES } = require("../services/utils");

const blogSchema = new Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160,
        },
        excerpt: {
            type: String,
            default: "",
            trim: true,
            maxlength: 300,
        },
        body: {
            type: String,
            required: true,
        },
        coverImageURL: {
            type: String,
            required: false,
            default: "",
        },
        category: {
            type: String,
            enum: CATEGORIES,
            default: "Lifestyle",
        },
        tags: {
            type: [String],
            default: [],
        },
        status: {
            type: String,
            enum: ["published", "draft"],
            default: "published",
        },
        likes: [
            {
                type: Schema.Types.ObjectId,
                ref: "user",
            },
        ],
        views: {
            type: Number,
            default: 0,
        },
        readingTime: {
            type: Number,
            default: 1,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "user",
        },
    },
    { timestamps: true }
);

blogSchema.index({ createdAt: -1 });
blogSchema.index({ category: 1, status: 1 });
blogSchema.index({ title: "text", body: "text", tags: "text" });

const Blog = model("blog", blogSchema);
module.exports = Blog;

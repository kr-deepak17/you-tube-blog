const { Schema, model } = require("mongoose");

const commentSchema = new Schema(
    {
        content: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1500,
        },
        blogId: {
            type: Schema.Types.ObjectId,
            ref: "blog",
            required: true,
            index: true,
        },
        parentId: {
            type: Schema.Types.ObjectId,
            ref: "comment",
            default: null,
        },
        likes: [
            {
                type: Schema.Types.ObjectId,
                ref: "user",
            },
        ],
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "user",
            required: true,
        },
    },
    { timestamps: true }
);

const Comment = model("comment", commentSchema);
module.exports = Comment;

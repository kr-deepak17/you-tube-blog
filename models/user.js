const { createHmac, randomBytes } = require("node:crypto");
const { createTokenForUser } = require("../services/authentication");
const { Schema, model } = require("mongoose");

const userSchema = new Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        salt: {
            type: String,
        },
        password: {
            type: String,
            required: true,
        },
        profileImageUrl: {
            type: String,
            default: "/images/default.png",
        },
        bio: {
            type: String,
            default: "",
            maxlength: 280,
            trim: true,
        },
        website: {
            type: String,
            default: "",
            trim: true,
        },
        bookmarks: [
            {
                type: Schema.Types.ObjectId,
                ref: "blog",
            },
        ],
        role: {
            type: String,
            enum: ["USER", "ADMIN"],
            default: "USER",
        },
    },
    { timestamps: true }
);

userSchema.pre("save", async function () {
    const user = this;
    if (!user.isModified("password")) return;

    const salt = randomBytes(16).toString("hex");
    const hashedPassword = createHmac("sha256", salt)
        .update(user.password)
        .digest("hex");
    this.salt = salt;
    this.password = hashedPassword;
});

async function verifyAndIssueToken(email, password) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const user = await this.findOne({ email: normalizedEmail });
    if (!user) {
        throw new Error("User not found!");
    }

    const hashedPassword = user.password;
    const salt = user.salt;
    const userProvidedPassword = createHmac("sha256", salt)
        .update(String(password || ""))
        .digest("hex");

    if (hashedPassword !== userProvidedPassword) {
        throw new Error("Incorrect password!");
    }

    return {
        token: createTokenForUser(user),
        user,
    };
}

userSchema.static("matchPasswordAndGenerateToken", verifyAndIssueToken);
// Backward-compatible alias for the original method name
userSchema.static("matchPasswordAndGenrateToken", async function (email, password) {
    const result = await verifyAndIssueToken.call(this, email, password);
    return result.token;
});

const User = model("user", userSchema);
module.exports = User;

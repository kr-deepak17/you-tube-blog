const JWT = require("jsonwebtoken");

const secret = process.env.JWT_SECRET || "$uperMan@123";

function createTokenForUser(user) {
    const payload = {
        _id: user._id ? user._id.toString() : user.id,
        fullName: user.fullName,
        email: user.email,
        profileImageURL: user.profileImageUrl || "/images/default.png",
        bio: user.bio || "",
        role: user.role || "USER",
    };
    const token = JWT.sign(payload, secret, { expiresIn: "7d" });
    return token;
}

function validateToken(token) {
    const payload = JWT.verify(token, secret);
    return payload;
}

module.exports = {
    validateToken,
    createTokenForUser,
};

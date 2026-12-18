const path = require("path");
const fs = require("fs");
const multer = require("multer");

const UPLOAD_DIR = path.resolve(__dirname, "../public/images/uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_MIME = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
]);

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

function sanitizeBaseName(name) {
    return String(name || "image")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "image";
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, UPLOAD_DIR);
    },
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname || "").toLowerCase();
        const safeExt = ALLOWED_EXT.has(ext) ? ext : ".jpg";
        const base = sanitizeBaseName(path.basename(file.originalname || "img", ext));
        cb(null, `${Date.now()}-${base}${safeExt}`);
    },
});

const fileFilter = function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ALLOWED_MIME.has(file.mimetype) && ALLOWED_EXT.has(ext)) {
        return cb(null, true);
    }
    return cb(new Error("Only JPEG, PNG, WebP, or GIF image files are allowed."));
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
    },
});

module.exports = { upload };

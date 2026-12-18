const CATEGORIES = [
    "Design",
    "Technology",
    "Culture",
    "Lifestyle",
    "Sports",
    "Engineering",
    "Travel",
    "Tutorials",
];

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function sanitizeUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "";
    if (/^(https?:\/\/|\/|#)/i.test(trimmed)) {
        return escapeHtml(trimmed);
    }
    return "";
}

function slugifyHeading(text) {
    return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 60) || "section";
}

function calculateReadingTime(text) {
    const words = String(text || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 210));
}

function generateExcerpt(body, maxLength = 140) {
    const plain = String(body || "")
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/[*_~>]+/g, "")
        .replace(/\s+/g, " ")
        .trim();

    if (plain.length <= maxLength) return plain;
    const cut = plain.slice(0, maxLength);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

function formatDate(date) {
    if (!date) return "Recently";
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return "Recently";
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function timeAgo(date) {
    if (!date) return "just now";
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return "just now";
    const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
    if (seconds < 45) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    if (days < 30) return `${Math.floor(days / 7)}w ago`;
    return formatDate(d);
}

function formatInlineMarkdown(raw) {
    // Extract inline code first so markdown inside backticks is untouched
    const codeSpans = [];
    let text = raw.replace(/`([^`]+)`/g, (_, code) => {
        const idx = codeSpans.length;
        codeSpans.push(`<code>${escapeHtml(code)}</code>`);
        return `\u0000CODE${idx}\u0000`;
    });

    text = escapeHtml(text);

    // Images: ![alt](url)
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => {
        const safeSrc = sanitizeUrl(src);
        if (!safeSrc) return escapeHtml(alt);
        return `<figure class="prose-figure"><img src="${safeSrc}" alt="${alt}" loading="lazy"><figcaption>${alt}</figcaption></figure>`;
    });

    // Links: [label](url)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
        const safeHref = sanitizeUrl(href);
        if (!safeHref) return label;
        const isExternal = /^https?:\/\//i.test(href);
        return `<a href="${safeHref}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
    });

    // Bold + Italic, Bold, Italic, Strikethrough
    text = text.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    text = text.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    text = text.replace(/_([^_\n]+)_/g, "<em>$1</em>");
    text = text.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    // Restore inline code spans
    text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeSpans[Number(i)] || "");

    return text;
}

function renderMarkdown(markdown) {
    const input = String(markdown || "").replace(/\r\n/g, "\n");
    const lines = input.split("\n");
    const toc = [];
    const html = [];
    const usedIds = new Map();

    let inCodeBlock = false;
    let codeLang = "";
    let codeBuffer = [];
    let inUl = false;
    let inOl = false;
    let inBlockquote = false;
    let paraBuffer = [];

    const uniqueId = (base) => {
        const count = usedIds.get(base) || 0;
        usedIds.set(base, count + 1);
        return count === 0 ? base : `${base}-${count}`;
    };

    const flushParagraph = () => {
        if (paraBuffer.length > 0) {
            html.push(`<p>${paraBuffer.map(formatInlineMarkdown).join("<br>")}</p>`);
            paraBuffer = [];
        }
    };

    const closeLists = () => {
        if (inUl) {
            html.push("</ul>");
            inUl = false;
        }
        if (inOl) {
            html.push("</ol>");
            inOl = false;
        }
    };

    const closeBlockquote = () => {
        if (inBlockquote) {
            html.push("</blockquote>");
            inBlockquote = false;
        }
    };

    for (const line of lines) {
        const trimmed = line.trim();

        // Fenced code blocks
        const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
        if (fenceMatch) {
            if (!inCodeBlock) {
                flushParagraph();
                closeLists();
                closeBlockquote();
                inCodeBlock = true;
                codeLang = fenceMatch[1] || "code";
                codeBuffer = [];
            } else {
                const escapedCode = escapeHtml(codeBuffer.join("\n"));
                html.push(
                    `<div class="code-block"><div class="code-block-header"><span>${escapeHtml(codeLang)}</span><button type="button" class="code-copy-btn" data-copy-code>Copy</button></div><pre><code>${escapedCode}</code></pre></div>`
                );
                inCodeBlock = false;
                codeLang = "";
                codeBuffer = [];
            }
            continue;
        }

        if (inCodeBlock) {
            codeBuffer.push(line);
            continue;
        }

        // Empty line
        if (!trimmed) {
            flushParagraph();
            closeLists();
            closeBlockquote();
            continue;
        }

        // Horizontal rule
        if (/^(---|___|\*\*\*)$/.test(trimmed)) {
            flushParagraph();
            closeLists();
            closeBlockquote();
            html.push("<hr>");
            continue;
        }

        // Headings
        const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
            flushParagraph();
            closeLists();
            closeBlockquote();
            const rawLevel = headingMatch[1].length;
            const level = Math.min(4, Math.max(2, rawLevel));
            const rawText = headingMatch[2].trim();
            const cleanText = rawText.replace(/[*_`~]/g, "");
            const id = uniqueId(slugifyHeading(cleanText));
            if (level === 2 || level === 3) {
                toc.push({ id, text: cleanText, level });
            }
            html.push(`<h${level} id="${id}">${formatInlineMarkdown(rawText)}</h${level}>`);
            continue;
        }

        // Blockquote
        const bqMatch = line.match(/^>\s?(.*)$/);
        if (bqMatch) {
            flushParagraph();
            closeLists();
            if (!inBlockquote) {
                html.push("<blockquote>");
                inBlockquote = true;
            }
            html.push(`<p>${formatInlineMarkdown(bqMatch[1])}</p>`);
            continue;
        } else {
            closeBlockquote();
        }

        // Unordered list
        const ulMatch = line.match(/^[-*+]\s+(.+)$/);
        if (ulMatch) {
            flushParagraph();
            if (inOl) {
                html.push("</ol>");
                inOl = false;
            }
            if (!inUl) {
                html.push("<ul>");
                inUl = true;
            }
            html.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
            continue;
        }

        // Ordered list
        const olMatch = line.match(/^\d+\.\s+(.+)$/);
        if (olMatch) {
            flushParagraph();
            if (inUl) {
                html.push("</ul>");
                inUl = false;
            }
            if (!inOl) {
                html.push("<ol>");
                inOl = true;
            }
            html.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
            continue;
        }

        closeLists();
        paraBuffer.push(line);
    }

    if (inCodeBlock && codeBuffer.length) {
        html.push(
            `<div class="code-block"><div class="code-block-header"><span>${escapeHtml(codeLang || "code")}</span><button type="button" class="code-copy-btn" data-copy-code>Copy</button></div><pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre></div>`
        );
    }
    flushParagraph();
    closeLists();
    closeBlockquote();

    return { html: html.join("\n"), toc };
}

function parseTags(rawTags) {
    if (!rawTags) return [];
    const list = Array.isArray(rawTags) ? rawTags : String(rawTags).split(",");
    const unique = new Set();
    for (const tag of list) {
        const clean = String(tag || "")
            .trim()
            .toLowerCase()
            .replace(/^#+/, "")
            .replace(/[^a-z0-9\s-]/g, "")
            .replace(/\s+/g, "-")
            .slice(0, 24);
        if (clean) unique.add(clean);
        if (unique.size >= 6) break;
    }
    return Array.from(unique);
}

function safeCoverImage(coverImageURL) {
    if (!coverImageURL || typeof coverImageURL !== "string" || !coverImageURL.trim()) {
        return null;
    }
    return coverImageURL.trim();
}

function safeAvatar(url) {
    if (!url || typeof url !== "string" || !url.trim()) {
        return "/images/default.png";
    }
    return url.trim();
}

module.exports = {
    CATEGORIES,
    escapeHtml,
    calculateReadingTime,
    generateExcerpt,
    formatDate,
    timeAgo,
    renderMarkdown,
    parseTags,
    safeCoverImage,
    safeAvatar,
};

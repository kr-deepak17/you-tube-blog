(function () {
  "use strict";

  const root = document.documentElement;

  /* ----------------------------------------------------------
     Toast Notification Helper
  ---------------------------------------------------------- */
  function getToastContainer() {
    let el = document.querySelector(".toast-container");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast-container";
      document.body.appendChild(el);
    }
    return el;
  }

  window.showToast = function (message) {
    const container = getToastContainer();
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span class="toast-dot"></span><span></span>`;
    toast.querySelector("span:last-child").textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "all 0.2s ease";
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  };

  /* ----------------------------------------------------------
     Sticky Header Scroll handled by Floating Pill module below
  ---------------------------------------------------------- */

  /* ----------------------------------------------------------
     Live Theme Swatch & Typography Pairing Switcher
  ---------------------------------------------------------- */
  const applyAccent = (accent) => {
    const allowed = ["emerald", "cobalt", "coral", "ink"];
    const chosen = allowed.includes(accent) ? accent : "emerald";
    root.setAttribute("data-accent", chosen);
    document.querySelectorAll("[data-set-accent]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-set-accent") === chosen);
    });
  };

  const applyFontMode = (mode) => {
    const chosen = mode === "serif" ? "serif" : "sans";
    root.setAttribute("data-font-mode", chosen);
    document.querySelectorAll("[data-set-font]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-set-font") === chosen);
    });
  };

  try {
    applyAccent(localStorage.getItem("blogify_accent") || "emerald");
    applyFontMode(localStorage.getItem("blogify_font") || "sans");
  } catch (e) {}

  document.querySelectorAll("[data-set-accent]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-set-accent");
      applyAccent(val);
      try {
        localStorage.setItem("blogify_accent", val);
      } catch (e) {}
      window.showToast(`Accent set to ${val.charAt(0).toUpperCase() + val.slice(1)}`);
    });
  });

  document.querySelectorAll("[data-set-font]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-set-font");
      applyFontMode(val);
      try {
        localStorage.setItem("blogify_font", val);
      } catch (e) {}
      window.showToast(val === "serif" ? "Editorial serif mode" : "Geometric grotesk mode");
    });
  });

  /* ----------------------------------------------------------
     User Menu Dropdown & Mobile Drawer
  ---------------------------------------------------------- */
  const userMenu = document.querySelector(".user-menu");
  if (userMenu) {
    const trigger = userMenu.querySelector(".user-menu-btn");
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      userMenu.classList.toggle("open");
    });
    document.addEventListener("click", (e) => {
      if (!userMenu.contains(e.target)) userMenu.classList.remove("open");
    });
  }

  const mobileDrawer = document.getElementById("mobileDrawer");
  const mobileOpen = document.getElementById("mobileMenuOpen");
  const mobileClose = document.getElementById("mobileMenuClose");
  if (mobileDrawer && mobileOpen) {
    mobileOpen.addEventListener("click", () => mobileDrawer.classList.add("open"));
    if (mobileClose) {
      mobileClose.addEventListener("click", () => mobileDrawer.classList.remove("open"));
    }
    mobileDrawer.addEventListener("click", (e) => {
      if (e.target === mobileDrawer) mobileDrawer.classList.remove("open");
    });
  }

  /* ----------------------------------------------------------
     Global ⌘K Command Palette Search
  ---------------------------------------------------------- */
  const cmdModal = document.getElementById("cmdModal");
  const cmdInput = document.getElementById("cmdInput");
  const cmdResults = document.getElementById("cmdResults");
  let cmdTimer = null;

  function escapeText(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  async function runCmdSearch(query) {
    if (!cmdResults) return;
    cmdResults.innerHTML = `<div class="cmd-group-label">Searching…</div>`;
    try {
      const res = await fetch(`/blog/api/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      let html = "";

      if (data.blogs && data.blogs.length) {
        html += `<div class="cmd-group-label">Stories</div>`;
        for (const b of data.blogs) {
          const thumb = b.coverImageURL
            ? `<img class="cmd-thumb" src="${escapeText(b.coverImageURL)}" alt="">`
            : `<div class="cmd-thumb" style="display:grid;place-items:center;font-weight:800;font-size:.7rem;color:#6c7c7a;">${escapeText((b.category || "B").slice(0, 2).toUpperCase())}</div>`;
          html += `
            <a class="cmd-item" href="/blog/${encodeURIComponent(b._id)}">
              ${thumb}
              <div style="min-width:0;flex:1">
                <div style="font-weight:700;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeText(b.title)}</div>
                <div style="font-size:.78rem;color:#6c7c7a;">${escapeText(b.category)} · ${escapeText(b.authorName)} · ${b.readingTime} min read</div>
              </div>
            </a>`;
        }
      }

      if (data.authors && data.authors.length) {
        html += `<div class="cmd-group-label">Authors</div>`;
        for (const a of data.authors) {
          html += `
            <a class="cmd-item" href="/user/${encodeURIComponent(a._id)}">
              <img class="cmd-avatar" src="${escapeText(a.profileImageUrl)}" alt="">
              <div style="min-width:0;flex:1">
                <div style="font-weight:700;font-size:.92rem;">${escapeText(a.fullName)}</div>
                <div style="font-size:.78rem;color:#6c7c7a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeText(a.bio)}</div>
              </div>
            </a>`;
        }
      }

      if (!html) {
        html = `<div style="padding:28px;text-align:center;color:#6c7c7a;font-size:.92rem;">No stories or authors matched "<strong>${escapeText(query)}</strong>".</div>`;
      }
      cmdResults.innerHTML = html;
    } catch (e) {
      cmdResults.innerHTML = `<div style="padding:24px;text-align:center;color:#c92a2a;">Search failed. Please try again.</div>`;
    }
  }

  function openCmd() {
    if (!cmdModal) return;
    cmdModal.classList.add("open");
    if (cmdInput) {
      cmdInput.value = "";
      cmdInput.focus();
      runCmdSearch("");
    }
  }

  function closeCmd() {
    if (cmdModal) cmdModal.classList.remove("open");
  }

  document.querySelectorAll("[data-open-search]").forEach((btn) => {
    btn.addEventListener("click", openCmd);
  });

  if (cmdModal) {
    cmdModal.addEventListener("click", (e) => {
      if (e.target === cmdModal) closeCmd();
    });
  }

  if (cmdInput) {
    cmdInput.addEventListener("input", () => {
      clearTimeout(cmdTimer);
      cmdTimer = setTimeout(() => runCmdSearch(cmdInput.value.trim()), 180);
    });
    cmdInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && cmdInput.value.trim()) {
        window.location.href = `/?q=${encodeURIComponent(cmdInput.value.trim())}#feed`;
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (cmdModal && cmdModal.classList.contains("open")) {
        closeCmd();
      } else {
        openCmd();
      }
    } else if (e.key === "Escape") {
      closeCmd();
      const lightbox = document.getElementById("lightbox");
      if (lightbox) lightbox.classList.remove("open");
      const confirmModal = document.getElementById("confirmModal");
      if (confirmModal) confirmModal.classList.remove("open");
    }
  });

  /* ----------------------------------------------------------
     Like & Bookmark Toggles (Blog + Comment)
  ---------------------------------------------------------- */
  document.querySelectorAll("[data-like-blog]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-like-blog");
      try {
        const res = await fetch(`/blog/api/${id}/like`, { method: "POST" });
        if (res.status === 401) {
          window.location.href = `/user/signin?next=${encodeURIComponent(window.location.pathname)}`;
          return;
        }
        const data = await res.json();
        if (res.ok) {
          document.querySelectorAll(`[data-like-blog="${id}"]`).forEach((b) => {
            b.classList.toggle("liked", data.liked);
          });
          document.querySelectorAll(`[data-like-count="${id}"]`).forEach((c) => {
            c.textContent = data.likesCount;
          });
          window.showToast(data.liked ? "Story appreciated" : "Like removed");
        }
      } catch (e) {
        window.showToast("Could not update like");
      }
    });
  });

  document.querySelectorAll("[data-bookmark-blog]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute("data-bookmark-blog");
      try {
        const res = await fetch(`/blog/api/${id}/bookmark`, { method: "POST" });
        if (res.status === 401) {
          window.location.href = `/user/signin?next=${encodeURIComponent(window.location.pathname)}`;
          return;
        }
        const data = await res.json();
        if (res.ok) {
          document.querySelectorAll(`[data-bookmark-blog="${id}"]`).forEach((b) => {
            b.classList.toggle("active", data.bookmarked);
            b.setAttribute("aria-label", data.bookmarked ? "Remove bookmark" : "Save story");
          });
          window.showToast(data.bookmarked ? "Saved to bookmarks" : "Removed from bookmarks");
        }
      } catch (e) {
        window.showToast("Could not update bookmark");
      }
    });
  });

  document.querySelectorAll("[data-like-comment]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-like-comment");
      try {
        const res = await fetch(`/blog/api/comment/${id}/like`, { method: "POST" });
        if (res.status === 401) {
          window.location.href = `/user/signin?next=${encodeURIComponent(window.location.pathname)}`;
          return;
        }
        const data = await res.json();
        if (res.ok) {
          btn.classList.toggle("liked", data.liked);
          const countEl = btn.querySelector("span");
          if (countEl) countEl.textContent = data.likesCount;
        }
      } catch (e) {}
    });
  });

  /* ----------------------------------------------------------
     Copy Link & Share & Code Block Copy
  ---------------------------------------------------------- */
  document.querySelectorAll("[data-copy-link]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        window.showToast("Story link copied");
      } catch (e) {
        window.showToast("Copy failed — use address bar");
      }
    });
  });

  document.querySelectorAll("[data-copy-code]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.closest(".code-block")?.querySelector("code")?.textContent || "";
      try {
        await navigator.clipboard.writeText(code);
        btn.textContent = "Copied!";
        setTimeout(() => {
          btn.textContent = "Copy";
        }, 1600);
      } catch (e) {}
    });
  });

  /* ----------------------------------------------------------
     Article Reading Progress Bar, TOC Scrollspy, Font Scale, Focus
  ---------------------------------------------------------- */
  const progressBar = document.querySelector(".reading-progress");
  const prose = document.querySelector(".article-prose");
  if (progressBar && prose) {
    const updateProgress = () => {
      const rect = prose.getBoundingClientRect();
      const total = prose.offsetHeight - window.innerHeight * 0.6;
      const done = Math.min(Math.max(-rect.top + window.innerHeight * 0.2, 0), Math.max(total, 1));
      const pct = total <= 0 ? 100 : (done / total) * 100;
      progressBar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    updateProgress();
  }

  const tocLinks = Array.from(document.querySelectorAll(".toc-link"));
  if (tocLinks.length > 0) {
    const headings = tocLinks
      .map((l) => document.getElementById(l.getAttribute("href").slice(1)))
      .filter(Boolean);
    const onScrollToc = () => {
      let current = headings[0]?.id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= 140) current = h.id;
      }
      tocLinks.forEach((l) => {
        l.classList.toggle("active", l.getAttribute("href") === `#${current}`);
      });
    };
    window.addEventListener("scroll", onScrollToc, { passive: true });
    onScrollToc();
  }

  let fontScale = 1;
  document.querySelectorAll("[data-font-inc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      fontScale = Math.min(1.28, +(fontScale + 0.08).toFixed(2));
      root.style.setProperty("--reader-font-scale", String(fontScale));
      window.showToast(`Text size ${Math.round(fontScale * 100)}%`);
    });
  });
  document.querySelectorAll("[data-font-dec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      fontScale = Math.max(0.86, +(fontScale - 0.08).toFixed(2));
      root.style.setProperty("--reader-font-scale", String(fontScale));
      window.showToast(`Text size ${Math.round(fontScale * 100)}%`);
    });
  });

  document.querySelectorAll("[data-toggle-focus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const active = document.body.classList.toggle("focus-mode");
      btn.classList.toggle("active", active);
      window.showToast(active ? "Focus mode on" : "Focus mode off");
    });
  });

  /* Lightbox for article cover image */
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = lightbox ? lightbox.querySelector("img") : null;
  document.querySelectorAll("[data-zoom-img]").forEach((img) => {
    img.addEventListener("click", () => {
      if (!lightbox || !lightboxImg) return;
      lightboxImg.src = img.src;
      lightbox.classList.add("open");
    });
  });
  if (lightbox) {
    lightbox.addEventListener("click", () => lightbox.classList.remove("open"));
  }

  /* Reply form toggles */
  document.querySelectorAll("[data-reply-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-reply-toggle");
      const form = document.getElementById(targetId);
      if (form) {
        form.classList.toggle("open");
        if (form.classList.contains("open")) {
          form.querySelector("input[name='content']")?.focus();
        }
      }
    });
  });

  /* Password Show / Hide toggle */
  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = btn.previousElementSibling;
      if (!input) return;
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.textContent = isHidden ? "Hide" : "Show";
    });
  });

  /* Custom Delete Confirmation Modal */
  const confirmModal = document.getElementById("confirmModal");
  const confirmTitle = document.getElementById("confirmTitle");
  const confirmMessage = document.getElementById("confirmMessage");
  const confirmCancel = document.getElementById("confirmCancel");
  const confirmSubmit = document.getElementById("confirmSubmit");
  let pendingForm = null;

  document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      if (!confirmModal) return;
      e.preventDefault();
      pendingForm = form;
      if (confirmTitle) {
        confirmTitle.textContent = form.getAttribute("data-confirm-title") || "Confirm deletion";
      }
      if (confirmMessage) {
        confirmMessage.textContent =
          form.getAttribute("data-confirm") || "This action cannot be undone.";
      }
      confirmModal.classList.add("open");
    });
  });

  if (confirmCancel && confirmModal) {
    confirmCancel.addEventListener("click", () => {
      confirmModal.classList.remove("open");
      pendingForm = null;
    });
    confirmModal.addEventListener("click", (e) => {
      if (e.target === confirmModal) {
        confirmModal.classList.remove("open");
        pendingForm = null;
      }
    });
  }
  if (confirmSubmit) {
    confirmSubmit.addEventListener("click", () => {
      if (pendingForm) {
        const f = pendingForm;
        pendingForm = null;
        confirmModal.classList.remove("open");
        f.submit();
      }
    });
  }

  /* ----------------------------------------------------------
     Writing Studio (Markdown Toolbar, Live Preview, Dropzone, Tags, Draft Autosave)
  ---------------------------------------------------------- */
  const editorForm = document.getElementById("storyEditorForm");
  if (editorForm) {
    const bodyInput = document.getElementById("editorBody");
    const previewEl = document.getElementById("editorPreview");
    const panes = document.getElementById("mdPanes");
    const wordCountEl = document.getElementById("wordCount");
    const readTimeEl = document.getElementById("readTimeEst");
    const autosaveEl = document.getElementById("autosaveStatus");
    const titleInput = document.getElementById("editorTitle");
    const isEditing = editorForm.getAttribute("data-editing") === "true";
    const draftKey = "blogify_draft_v1";

    // Client-side safe Markdown preview
    function miniMarkdown(raw) {
      const esc = (s) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const lines = (raw || "").replace(/\r\n/g, "\n").split("\n");
      let out = [];
      let inCode = false;
      let buf = [];
      const inline = (t) =>
        esc(t)
          .replace(/`([^`]+)`/g, "<code>$1</code>")
          .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
          .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
          .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

      for (const line of lines) {
        if (/^```/.test(line.trim())) {
          if (!inCode) {
            inCode = true;
            buf = [];
          } else {
            out.push(`<div class="code-block"><pre><code>${esc(buf.join("\n"))}</code></pre></div>`);
            inCode = false;
          }
          continue;
        }
        if (inCode) {
          buf.push(line);
          continue;
        }
        const tr = line.trim();
        if (!tr) continue;
        const h = tr.match(/^(#{1,4})\s+(.+)/);
        if (h) {
          const lvl = Math.min(4, Math.max(2, h[1].length));
          out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`);
        } else if (tr.startsWith("> ")) {
          out.push(`<blockquote><p>${inline(tr.slice(2))}</p></blockquote>`);
        } else if (/^[-*]\s+/.test(tr)) {
          out.push(`<ul><li>${inline(tr.replace(/^[-*]\s+/, ""))}</li></ul>`);
        } else if (/^(---|___|\*\*\*)$/.test(tr)) {
          out.push("<hr>");
        } else {
          out.push(`<p>${inline(line)}</p>`);
        }
      }
      return out.join("") || '<p style="color:#6c7c7a;">Your formatted story preview will appear here…</p>';
    }

    const updateMetricsAndPreview = () => {
      const txt = bodyInput.value || "";
      const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
      const mins = Math.max(1, Math.ceil(words / 210));
      if (wordCountEl) wordCountEl.textContent = `${words} word${words === 1 ? "" : "s"}`;
      if (readTimeEl) readTimeEl.textContent = `${mins} min read`;
      if (previewEl) previewEl.innerHTML = miniMarkdown(txt);
    };

    if (bodyInput) {
      bodyInput.addEventListener("input", () => {
        updateMetricsAndPreview();
        if (!isEditing) {
          try {
            localStorage.setItem(
              draftKey,
              JSON.stringify({
                title: titleInput?.value || "",
                body: bodyInput.value,
                updated: Date.now(),
              })
            );
            if (autosaveEl) autosaveEl.textContent = "Draft saved locally";
          } catch (e) {}
        }
      });
      updateMetricsAndPreview();
    }

    // Restore local draft prompt (only for new story)
    if (!isEditing && titleInput && bodyInput && !titleInput.value && !bodyInput.value) {
      try {
        const saved = JSON.parse(localStorage.getItem(draftKey) || "null");
        if (saved && (saved.title || saved.body)) {
          const restoreBtn = document.getElementById("restoreDraftBtn");
          if (restoreBtn) {
            restoreBtn.style.display = "inline-flex";
            restoreBtn.addEventListener("click", () => {
              titleInput.value = saved.title || "";
              bodyInput.value = saved.body || "";
              updateMetricsAndPreview();
              restoreBtn.style.display = "none";
              window.showToast("Local draft restored");
            });
          }
        }
      } catch (e) {}
    }

    editorForm.addEventListener("submit", () => {
      if (!isEditing) {
        try {
          localStorage.removeItem(draftKey);
        } catch (e) {}
      }
    });

    // Mode tabs (Write / Split / Preview)
    document.querySelectorAll("[data-editor-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-editor-mode");
        document.querySelectorAll("[data-editor-mode]").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        if (panes) {
          panes.classList.remove("mode-write", "mode-split", "mode-preview");
          panes.classList.add(`mode-${mode}`);
        }
        updateMetricsAndPreview();
      });
    });

    // Formatting toolbar insertion
    document.querySelectorAll("[data-md-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!bodyInput) return;
        const type = btn.getAttribute("data-md-insert");
        const start = bodyInput.selectionStart;
        const end = bodyInput.selectionEnd;
        const selected = bodyInput.value.slice(start, end);
        let replacement = selected;
        switch (type) {
          case "h2":
            replacement = `\n## ${selected || "Section heading"}\n`;
            break;
          case "h3":
            replacement = `\n### ${selected || "Subheading"}\n`;
            break;
          case "bold":
            replacement = `**${selected || "bold text"}**`;
            break;
          case "italic":
            replacement = `*${selected || "italic text"}*`;
            break;
          case "quote":
            replacement = `\n> ${selected || "A memorable quote or callout."}\n`;
            break;
          case "code":
            replacement = `\`${selected || "code"}\``;
            break;
          case "codeblock":
            replacement = `\n\`\`\`js\n${selected || "// Your code here"}\n\`\`\`\n`;
            break;
          case "list":
            replacement = `\n- ${selected || "List item"}\n- Another item\n`;
            break;
          case "link":
            replacement = `[${selected || "Link text"}](https://example.com)`;
            break;
          case "hr":
            replacement = `\n---\n`;
            break;
        }
        bodyInput.setRangeText(replacement, start, end, "end");
        bodyInput.focus();
        updateMetricsAndPreview();
      });
    });

    // Drag & Drop Cover Uploader
    const dropzone = document.getElementById("coverDropzone");
    const fileInput = document.getElementById("coverImageInput");
    const previewImg = document.getElementById("coverPreviewImg");
    const removeCoverBtn = document.getElementById("removeCoverBtn");
    const removeCoverField = document.getElementById("removeCoverField");

    if (dropzone && fileInput) {
      const showFilePreview = (file) => {
        if (!file || !file.type.startsWith("image/")) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          previewImg.src = ev.target.result;
          dropzone.classList.add("has-preview");
          if (removeCoverField) removeCoverField.value = "0";
        };
        reader.readAsDataURL(file);
      };

      dropzone.addEventListener("click", (e) => {
        if (e.target.closest("#removeCoverBtn")) return;
        fileInput.click();
      });

      fileInput.addEventListener("change", () => {
        if (fileInput.files && fileInput.files[0]) {
          showFilePreview(fileInput.files[0]);
        }
      });

      ["dragenter", "dragover"].forEach((evName) => {
        dropzone.addEventListener(evName, (e) => {
          e.preventDefault();
          dropzone.classList.add("dragover");
        });
      });
      ["dragleave", "drop"].forEach((evName) => {
        dropzone.addEventListener(evName, (e) => {
          e.preventDefault();
          dropzone.classList.remove("dragover");
        });
      });
      dropzone.addEventListener("drop", (e) => {
        const dt = e.dataTransfer;
        if (dt && dt.files && dt.files[0]) {
          fileInput.files = dt.files;
          showFilePreview(dt.files[0]);
        }
      });

      if (removeCoverBtn) {
        removeCoverBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          fileInput.value = "";
          previewImg.src = "";
          dropzone.classList.remove("has-preview");
          if (removeCoverField) removeCoverField.value = "1";
        });
      }
    }

    // Tag chip input
    const tagBox = document.getElementById("tagInputBox");
    const tagEntry = document.getElementById("tagEntry");
    const tagHidden = document.getElementById("tagsHidden");
    if (tagBox && tagEntry && tagHidden) {
      let tags = tagHidden.value
        ? tagHidden.value.split(",").map((t) => t.trim()).filter(Boolean)
        : [];

      const renderTags = () => {
        tagBox.querySelectorAll(".tag-chip-edit").forEach((el) => el.remove());
        tags.forEach((tag, idx) => {
          const chip = document.createElement("span");
          chip.className = "tag-chip-edit";
          chip.innerHTML = `<span>#${escapeText(tag)}</span><button type="button" aria-label="Remove tag">&times;</button>`;
          chip.querySelector("button").addEventListener("click", () => {
            tags.splice(idx, 1);
            renderTags();
          });
          tagBox.insertBefore(chip, tagEntry);
        });
        tagHidden.value = tags.join(",");
      };

      const addTag = (raw) => {
        const clean = raw
          .trim()
          .toLowerCase()
          .replace(/^#+/, "")
          .replace(/[^a-z0-9\s-]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 24);
        if (clean && !tags.includes(clean) && tags.length < 6) {
          tags.push(clean);
          renderTags();
        }
      };

      tagEntry.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === ",") {
          e.preventDefault();
          addTag(tagEntry.value);
          tagEntry.value = "";
        } else if (e.key === "Backspace" && !tagEntry.value && tags.length) {
          tags.pop();
          renderTags();
        }
      });

      tagEntry.addEventListener("blur", () => {
        if (tagEntry.value.trim()) {
          addTag(tagEntry.value);
          tagEntry.value = "";
        }
      });

      renderTags();
    }

    // Save as Draft vs Publish button
    const statusField = document.getElementById("statusField");
    document.querySelectorAll("[data-submit-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (statusField) statusField.value = btn.getAttribute("data-submit-status");
      });
    });
  }

  /* Avatar live preview on settings page */
  const avatarInput = document.getElementById("avatarFileInput");
  const avatarPreview = document.getElementById("avatarLivePreview");
  if (avatarInput && avatarPreview) {
    avatarInput.addEventListener("change", () => {
      const f = avatarInput.files && avatarInput.files[0];
      if (!f || !f.type.startsWith("image/")) return;
      const r = new FileReader();
      r.onload = (ev) => {
        avatarPreview.src = ev.target.result;
      };
      r.readAsDataURL(f);
    });
  }
})();

/* ============================================================
   SMOOTH 60FPS 3D PERSPECTIVE, SCROLL FAN-OUT & MAGNETIC UI
   ============================================================ */
(function () {
  "use strict";

  const reducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch =
    window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  const lerp = (a, b, t) => a + (b - a) * t;

  /* 1. Wrap article cover image in 3D stage if present */
  const articleCover = document.querySelector(".article-cover-wrap");
  if (articleCover && !articleCover.parentElement.classList.contains("article-cover-stage")) {
    const stage = document.createElement("div");
    stage.className = "article-cover-stage";
    articleCover.parentNode.insertBefore(stage, articleCover);
    stage.appendChild(articleCover);
  }

  /* 2. Inject glare layers into tilt cards automatically */
  const tiltTargets = document.querySelectorAll(".blog-card, .lead-card, .author-card");
  tiltTargets.forEach((card) => {
    if (!card.querySelector(".card-glare")) {
      const glare = document.createElement("div");
      glare.className = "card-glare";
      card.appendChild(glare);
    }
  });

  if (reducedMotion) return;

  /* 3. Staggered 3D Scroll Reveals */
  const revealCandidates = document.querySelectorAll(
    ".blog-card, .lead-card, .author-card, .stat-card, .editorial-cta, .empty-state, .profile-banner"
  );
  if ("IntersectionObserver" in window && revealCandidates.length) {
    revealCandidates.forEach((el, idx) => {
      el.classList.add("reveal-3d");
      el.style.transitionDelay = `${Math.min((idx % 3) * 70, 180)}ms`;
    });
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
    );
    revealCandidates.forEach((el) => io.observe(el));
  }

  /* 4. Hero 3D Deck: Scroll-driven fan-out + Lerped Mouse Parallax + Ambient Breathing */
  const deckWrapper = document.getElementById("storyDeckWrapper");
  const leftCard = document.querySelector('[data-deck-card="left"]');
  const centerCard = document.querySelector('[data-deck-card="center"]');
  const rightCard = document.querySelector('[data-deck-card="right"]');
  const styleBar = document.querySelector(".floating-style-bar");
  const orb1 = document.getElementById("heroOrb1");
  const orb2 = document.getElementById("heroOrb2");

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollProgress = 0;
  let targetScrollProgress = 0;

  const updateScrollTargets = () => {
    if (deckWrapper) {
      const rect = deckWrapper.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const raw = (vh * 0.45 - rect.top) / Math.max(rect.height + 160, 1);
      targetScrollProgress = Math.max(-0.35, Math.min(1.15, raw));
    }
    if (articleCover) {
      const r = articleCover.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9)));
      const rot = (1 - p) * 6;
      const sc = 0.965 + p * 0.035;
      articleCover.style.transform = `translate3d(0, ${(1 - p) * 18}px, 0) rotateX(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    }
  };

  window.addEventListener("scroll", updateScrollTargets, { passive: true });
  updateScrollTargets();

  if (!isTouch) {
    window.addEventListener(
      "pointermove",
      (e) => {
        const w = window.innerWidth || 1200;
        const h = window.innerHeight || 800;
        pointer.tx = (e.clientX / w) * 2 - 1;
        pointer.ty = (e.clientY / h) * 2 - 1;
      },
      { passive: true }
    );

    document.querySelectorAll("[data-deck-card]").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * 100;
        const py = ((e.clientY - rect.top) / rect.height) * 100;
        card.style.setProperty("--mx", `${px}%`);
        card.style.setProperty("--my", `${py}%`);
      });
    });
  }

  let startTime = performance.now();
  function animateHero(now) {
    const t = (now - startTime) * 0.001;
    pointer.x = lerp(pointer.x, pointer.tx, 0.065);
    pointer.y = lerp(pointer.y, pointer.ty, 0.065);
    scrollProgress = lerp(scrollProgress, targetScrollProgress, 0.085);

    const idleX = Math.sin(t * 0.65) * 0.25;
    const idleY = Math.cos(t * 0.5) * 0.2;
    const px = pointer.x + idleX * 0.45;
    const py = pointer.y + idleY * 0.45;
    const sp = Math.max(0, scrollProgress);

    if (window.innerWidth > 960) {
      if (leftCard) {
        const x = -sp * 56 + px * -18;
        const y = 22 + sp * 24 + Math.sin(t * 0.8 + 1) * 5 + py * -10;
        const z = -sp * 80;
        const ry = 10 + sp * 10 + px * 8;
        const rx = -py * 6;
        const rz = -3.2 - sp * 4.2;
        leftCard.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
      }

      if (centerCard) {
        const x = px * 12;
        const y = -10 - sp * 18 + Math.sin(t * 0.75) * 6 + py * 8;
        const z = 42 - sp * 20;
        const ry = px * 9.5;
        const rx = -py * 7.5 + sp * 4;
        const sc = 1 + Math.max(0, 0.04 - sp * 0.06);
        centerCard.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      if (rightCard) {
        const x = sp * 56 + px * -18;
        const y = 22 + sp * 24 + Math.sin(t * 0.8 + 2.2) * 5 + py * -10;
        const z = -sp * 80;
        const ry = -10 - sp * 10 + px * 8;
        const rx = -py * 6;
        const rz = 3.2 + sp * 4.2;
        rightCard.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
      }

      if (styleBar) {
        styleBar.style.transform = `translate3d(${(px * 8).toFixed(1)}px, ${(py * 6 - sp * 14).toFixed(1)}px, 60px)`;
      }
    } else if (centerCard) {
      centerCard.style.transform = "";
      if (leftCard) leftCard.style.transform = "";
      if (rightCard) rightCard.style.transform = "";
      if (styleBar) styleBar.style.transform = "";
    }

    if (orb1) {
      orb1.style.transform = `translate3d(${(px * -34).toFixed(1)}px, ${(py * -22 + sp * 60).toFixed(1)}px, 0)`;
    }
    if (orb2) {
      orb2.style.transform = `translate3d(${(px * 28).toFixed(1)}px, ${(py * 18 - sp * 45).toFixed(1)}px, 0)`;
    }

    if (deckWrapper || orb1 || orb2) {
      requestAnimationFrame(animateHero);
    }
  }

  if (deckWrapper || orb1 || orb2) {
    requestAnimationFrame(animateHero);
  }

  /* 5. Smooth 3D Hover Tilt on Story Grid Cards */
  if (!isTouch) {
    tiltTargets.forEach((card) => {
      let rafId = null;
      const state = { rx: 0, ry: 0, trx: 0, try: 0, ty: 0, tty: 0 };

      const tick = () => {
        state.rx = lerp(state.rx, state.trx, 0.14);
        state.ry = lerp(state.ry, state.try, 0.14);
        state.ty = lerp(state.ty, state.tty, 0.14);
        card.style.transform = `perspective(1050px) translate3d(0, ${state.ty.toFixed(2)}px, 0) rotateX(${state.rx.toFixed(2)}deg) rotateY(${state.ry.toFixed(2)}deg)`;
        if (
          Math.abs(state.rx - state.trx) > 0.04 ||
          Math.abs(state.ry - state.try) > 0.04 ||
          Math.abs(state.ty - state.tty) > 0.06
        ) {
          rafId = requestAnimationFrame(tick);
        } else {
          rafId = null;
          if (state.trx === 0 && state.try === 0 && state.tty === 0) {
            card.style.transform = "";
          }
        }
      };

      const start = () => {
        if (!rafId) rafId = requestAnimationFrame(tick);
      };

      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        const maxDeg = card.classList.contains("lead-card") ? 3.5 : 5.5;
        state.try = (x - 0.5) * maxDeg * 2;
        state.trx = (0.5 - y) * maxDeg * 2;
        state.tty = -5;
        start();
      });

      card.addEventListener("pointerleave", () => {
        state.trx = 0;
        state.try = 0;
        state.tty = 0;
        start();
      });
    });

    /* 6. Magnetic Tactile Pull on Primary CTA Buttons */
    document.querySelectorAll(".btn-magnetic").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.22;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.28;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "";
      });
    });
  }
})();

/* ============================================================
   SLIDING PILL NAVBAR INDICATOR + SCROLLSPY
   ============================================================ */
(function () {
  "use strict";

  const group = document.getElementById("navPillGroup");
  const slider = document.getElementById("navPillSlider");
  const header = document.getElementById("siteHeader");
  if (!group || !slider) return;

  const links = Array.from(group.querySelectorAll(".nav-pill-link"));
  if (!links.length) return;

  // Highlight "Saved" when on /studio?tab=saved
  const params = new URLSearchParams(window.location.search);
  if (window.location.pathname === "/studio" && params.get("tab") === "saved") {
    links.forEach((l) => l.classList.remove("active"));
    const savedLink = group.querySelector('[data-nav-key="saved"]');
    if (savedLink) savedLink.classList.add("active");
  }

  group.classList.add("has-slider");

  const getActiveLink = () =>
    group.querySelector(".nav-pill-link.active") || links[0];

  const moveSliderTo = (el, instant) => {
    if (!el) return;
    const groupRect = group.getBoundingClientRect();
    const linkRect = el.getBoundingClientRect();
    const scaleX = group.offsetWidth ? groupRect.width / group.offsetWidth : 1;
    const padLeft = parseFloat(getComputedStyle(group).paddingLeft) || 5;
    const x = (linkRect.left - groupRect.left) / scaleX - padLeft;
    const w = linkRect.width / scaleX;

    if (instant) {
      slider.style.transition = "none";
    }
    slider.style.width = `${w.toFixed(1)}px`;
    slider.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    slider.classList.add("ready");

    if (instant) {
      // Force reflow then restore spring transition
      void slider.offsetWidth;
      slider.style.transition = "";
    }
  };

  // Initial placement once fonts/layout settle
  requestAnimationFrame(() => moveSliderTo(getActiveLink(), true));
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => moveSliderTo(getActiveLink(), true));
  }
  window.addEventListener("resize", () => moveSliderTo(getActiveLink(), true));

  // Hover preview smoothly slides pill capsule
  links.forEach((link) => {
    link.addEventListener("mouseenter", () => moveSliderTo(link, false));
    link.addEventListener("click", () => {
      links.forEach((l) => l.classList.remove("active"));
      link.classList.add("active");
      moveSliderTo(link, false);
    });
  });

  group.addEventListener("mouseleave", () => moveSliderTo(getActiveLink(), false));

  // Scrollspy on homepage: smoothly slides pill between "Discover" & "Stories"
  const feedSection = document.getElementById("feed");
  const discoverLink = group.querySelector('[data-nav-key="discover"]');
  const storiesLink = group.querySelector('[data-nav-key="stories"]');
  if (feedSection && discoverLink && storiesLink && window.location.pathname === "/") {
    let lastKey = "discover";
    const onScrollSpy = () => {
      const top = feedSection.getBoundingClientRect().top;
      const nextKey = top <= window.innerHeight * 0.42 ? "stories" : "discover";
      if (nextKey !== lastKey) {
        lastKey = nextKey;
        links.forEach((l) => l.classList.remove("active"));
        const target = nextKey === "stories" ? storiesLink : discoverLink;
        target.classList.add("active");
        moveSliderTo(target, false);
      }
    };
    window.addEventListener("scroll", onScrollSpy, { passive: true });
    onScrollSpy();
  }

  // Ensure scrolled class flips cleanly at 42px
  if (header) {
    const syncHeader = () => {
      const isScrolled = window.scrollY > 42;
      header.classList.toggle("scrolled", isScrolled);
      setTimeout(() => moveSliderTo(getActiveLink(), false), 60);
    };
    window.addEventListener("scroll", syncHeader, { passive: true });
    syncHeader();
  }
})();

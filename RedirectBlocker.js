/**
 * RedirectBlocker.js
 * A comprehensive script to block unauthorized redirects in HTML5 emails.
 * Developed by Email 5.
 *
 * Covers:
 *  HTML elements:
 *    - <meta http-equiv="refresh"> — removed from DOM
 *    - <a href="javascript:…"> — href removed, element disabled
 *    - <a target="_top"> / <a target="_parent"> — iframe breakout prevented
 *    - <form target="_top"> / <form target="_parent"> — iframe breakout prevented
 *    - Inline on* event handler attributes that could trigger redirects
 *
 *  JavaScript interception:
 *    - window.location.assign() — wrapped on Location prototype
 *    - window.location.replace() — wrapped on Location prototype
 *    - window.open() — wrapped to block javascript:, data:, and file: schemes
 *
 *  Runtime protection:
 *    - MutationObserver watches new nodes and attribute changes
 *    - Audit log exposed on window.RedirectBlocker.blocked
 *    - Parent frame notified via configurable postMessage origin
 */

(function () {
    "use strict";

    // -------------------------------------------------------------------------
    // Configuration
    // -------------------------------------------------------------------------

    const CONFIG = {
        parentOrigin: "*",   // Set to the email client's origin in production (e.g. "https://mail.example.com")
    };

    // iframe-breaking target values on <a> and <form>
    const BLOCKED_TARGETS = new Set(["_top", "_parent"]);

    // Inline event handler attributes that could be used to trigger redirects
    const REDIRECT_EVENT_ATTRS = [
        "onload", "onclick", "onmouseover", "onfocus", "onblur",
        "onsubmit", "onreset", "onchange", "oninput",
    ];

    // -------------------------------------------------------------------------
    // Public API / audit log
    // -------------------------------------------------------------------------

    window.RedirectBlocker = {
        blocked: [],        // { type, value, element } — readable by parent frame
        _log(type, value, element) {
            const entry = { type, value, element };
            this.blocked.push(entry);
            console.log(`[RedirectBlocker] Blocked ${type}: ${value}`);
            try {
                window.parent.postMessage({ redirectBlocker: true, type, value }, CONFIG.parentOrigin);
            } catch (_) {}
        },
    };

    // -------------------------------------------------------------------------
    // JavaScript API interception
    // -------------------------------------------------------------------------

    /**
     * window.location.assign() and window.location.replace() live on the
     * Location prototype — overriding them there works reliably across browsers,
     * unlike trying to redefine properties directly on window.location.
     */
    try {
        const _originalAssign = Location.prototype.assign;
        Location.prototype.assign = function (url) {
            window.RedirectBlocker._log("location.assign blocked", url, null);
        };

        const _originalReplace = Location.prototype.replace;
        Location.prototype.replace = function (url) {
            window.RedirectBlocker._log("location.replace blocked", url, null);
        };
    } catch (_) {
        // Location prototype override not available — silently continue
    }

    /**
     * Wrap window.open to block calls using unsafe URL schemes only.
     * Legitimate URLs are passed through — broad URL blocking is the
     * sandbox's responsibility, not this script's.
     */
    const _originalOpen = window.open.bind(window);
    window.open = function (url, ...rest) {
        if (url) {
            const u = url.trim().toLowerCase();
            if (u.startsWith("javascript:") || u.startsWith("data:") || u.startsWith("file:")) {
                window.RedirectBlocker._log("window.open blocked", url, null);
                return null;
            }
        }
        return _originalOpen(url, ...rest);
    };

    // -------------------------------------------------------------------------
    // <meta http-equiv="refresh">
    // -------------------------------------------------------------------------

    function processMetaRefresh(meta) {
        if ((meta.getAttribute("http-equiv") || "").toLowerCase() === "refresh") {
            window.RedirectBlocker._log("<meta http-equiv=refresh>", meta.getAttribute("content") || "", meta);
            meta.remove();
        }
    }

    // -------------------------------------------------------------------------
    // <a> element processing
    // -------------------------------------------------------------------------

    function processAnchor(a) {
        // Block unsafe href schemes
        const href = a.getAttribute("href");
        if (href) {
            const h = href.trim().toLowerCase();
            if (h.startsWith("javascript:") || h.startsWith("data:") || h.startsWith("file:")) {
                window.RedirectBlocker._log("<a href> unsafe scheme", href, a);
                a.removeAttribute("href");
                a.setAttribute("aria-disabled", "true");
            }
        }

        // Block iframe-breaking targets
        const target = a.getAttribute("target");
        if (target && BLOCKED_TARGETS.has(target.toLowerCase())) {
            window.RedirectBlocker._log("<a target> iframe breakout", target, a);
            a.removeAttribute("target");
        }
    }

    // -------------------------------------------------------------------------
    // <form> element processing
    // -------------------------------------------------------------------------

    function processForm(form) {
        // Block iframe-breaking targets
        const target = form.getAttribute("target");
        if (target && BLOCKED_TARGETS.has(target.toLowerCase())) {
            window.RedirectBlocker._log("<form target> iframe breakout", target, form);
            form.removeAttribute("target");
        }
    }

    // -------------------------------------------------------------------------
    // Inline on* event handler attributes
    // Note: this covers declarative attribute-based handlers only.
    // Listeners added via addEventListener() are not visible to this script
    // and would require a sandbox-level EventBlocker to intercept.
    // -------------------------------------------------------------------------

    function processEventHandlers(el) {
        REDIRECT_EVENT_ATTRS.forEach(attr => {
            if (el.hasAttribute(attr)) {
                window.RedirectBlocker._log(`inline ${attr} handler`, el.getAttribute(attr), el);
                el.removeAttribute(attr);
            }
        });
    }

    // -------------------------------------------------------------------------
    // Full subtree scan
    // -------------------------------------------------------------------------

    function processSubtree(root) {
        const q = (root && root.querySelectorAll) ? root : document;

        q.querySelectorAll("meta").forEach(processMetaRefresh);
        q.querySelectorAll("a").forEach(processAnchor);
        q.querySelectorAll("form").forEach(processForm);

        // Strip redirect-capable event handler attributes from all elements
        const attrSelector = REDIRECT_EVENT_ATTRS.map(a => `[${a}]`).join(",");
        q.querySelectorAll(attrSelector).forEach(processEventHandlers);
    }

    // -------------------------------------------------------------------------
    // Initial pass — run immediately, then again on DOMContentLoaded
    // -------------------------------------------------------------------------

    if (document.body) {
        processSubtree(document);
    }

    document.addEventListener("DOMContentLoaded", () => processSubtree(document));

    // -------------------------------------------------------------------------
    // MutationObserver — catch dynamically added or modified content
    // -------------------------------------------------------------------------

    const observer = new MutationObserver(mutations => {
        mutations.forEach(mutation => {

            // New nodes
            if (mutation.type === "childList") {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType !== Node.ELEMENT_NODE) return;

                    switch (node.tagName.toUpperCase()) {
                        case "META": processMetaRefresh(node); break;
                        case "A":    processAnchor(node);      break;
                        case "FORM": processForm(node);        break;
                        default:     processSubtree(node);
                    }
                    // Always check for inline event handlers on new nodes
                    processEventHandlers(node);
                });
            }

            // Attribute mutations on existing nodes
            if (mutation.type === "attributes") {
                const el   = mutation.target;
                const attr = mutation.attributeName;
                const tag  = el.tagName.toUpperCase();

                if (tag === "META" && (attr === "content" || attr === "http-equiv")) {
                    processMetaRefresh(el);
                }
                if (tag === "A" && (attr === "href" || attr === "target")) {
                    processAnchor(el);
                }
                if (tag === "FORM" && attr === "target") {
                    processForm(el);
                }
                if (REDIRECT_EVENT_ATTRS.includes(attr)) {
                    processEventHandlers(el);
                }
            }
        });
    });

    function startObserver() {
        observer.observe(document.documentElement, {
            childList:      true,
            subtree:        true,
            attributes:     true,
            attributeFilter: [
                "href", "target", "content", "http-equiv",
                ...REDIRECT_EVENT_ATTRS,
            ],
        });
    }

    if (document.body) {
        startObserver();
    } else {
        document.addEventListener("DOMContentLoaded", startObserver);
    }

    console.log("[RedirectBlocker] Active.");

})();

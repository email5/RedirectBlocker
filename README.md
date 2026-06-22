# RedirectBlocker.js

**RedirectBlocker.js** is a lightweight client-side enforcement script for HTML5 emails. It blocks unauthorized redirects, iframe breakout attempts, unsafe navigation schemes, and redirect-capable inline event handlers.

HTML5 emails can attempt to redirect users through several vectors, including `<meta http-equiv="refresh">`, `javascript:` links, iframe-breaking targets, inline event handlers, and JavaScript navigation APIs. RedirectBlocker.js helps email clients neutralize these redirect paths at runtime.

Developed by **Email 5** as part of the **Open Email Standards** security layer.

---

## Features

### HTML Redirect Protection

- Removes `<meta http-equiv="refresh">`
- Blocks unsafe link schemes:
  - `javascript:`
  - `data:`
  - `file:`
- Prevents iframe breakout attempts from:
  - `<a target="_top">`
  - `<a target="_parent">`
  - `<form target="_top">`
  - `<form target="_parent">`

### JavaScript Navigation Protection

- Wraps `window.location.assign()`
- Wraps `window.location.replace()`
- Wraps `window.open()` to block unsafe navigation schemes

### Inline Event Handler Protection

- Removes redirect-capable inline event handlers, including:
  - `onload`
  - `onclick`
  - `onmouseover`
  - `onfocus`
  - `onblur`
  - `onsubmit`
  - `onreset`
  - `onchange`
  - `oninput`

Note: RedirectBlocker.js removes declarative inline handlers only. Event listeners added through `addEventListener()` are not visible to this script and should be handled by the sandbox or a dedicated EventBlocker layer.

### Runtime Protection

- Uses `MutationObserver` to monitor DOM changes
- Handles dynamically added or modified elements
- Maintains an audit log at `window.RedirectBlocker.blocked`
- Optional `postMessage` integration with parent frame

---

## Requirements and Compatibility

RedirectBlocker.js requires a JavaScript-enabled rendering environment with support for:

- `MutationObserver`
- `querySelectorAll`
- standard DOM APIs
- `Location.prototype` wrapping where supported

It is intended for controlled HTML5 email rendering environments, especially sandboxed iframe-based clients. It is not designed for legacy email clients that strip JavaScript or render only traditional `text/html` email.

---

## Configuration

Edit the `CONFIG` object inside the script:

```javascript
const CONFIG = {
  parentOrigin: "*"
};
```

### Options

| Option | Description |
| --- | --- |
| `parentOrigin` | Target origin for `postMessage` notifications. Use a specific origin in production. |

---

## Usage

Include the script inside the controlled email rendering context:

```html
<script src="RedirectBlocker.js"></script>
```

### Example: iframe-based rendering

```html
<iframe
  sandbox="allow-scripts"
  srcdoc='
    <!doctype html>
    <html>
      <head>
        <script src="RedirectBlocker.js"></script>
      </head>
      <body>
        <meta http-equiv="refresh" content="0;url=https://example.com">
        <a href="javascript:location.href=&quot;https://example.com&quot;">Open</a>
      </body>
    </html>
  '>
</iframe>
```

In production, the email client should inject RedirectBlocker.js into the sandboxed rendering environment before or during email rendering.

---

## How It Works

RedirectBlocker.js performs an initial scan of the email document, then continues monitoring runtime changes.

It detects redirect and navigation vectors, removes unsafe attributes or elements, wraps selected navigation APIs, and logs blocked attempts for client-side auditing.

Blocked events are stored in:

```javascript
window.RedirectBlocker.blocked
```

Each entry contains:

```javascript
{
  type: "blocked-vector-type",
  value: "blocked-value",
  element: HTMLElement
}
```

---

## Security Notes

RedirectBlocker.js is a runtime protection layer. It should be used alongside server-side or pre-render sanitization.

Recommended complementary protections include:

- HTML validation
- URL sanitization
- sandboxed iframe rendering
- restrictions on inline JavaScript
- strict handling of links, forms, downloads, and external resources

Broad navigation isolation should be enforced by the email client's sandbox. RedirectBlocker.js focuses on common redirect vectors inside the rendered email document.

---

## Part of Open Email Standards

RedirectBlocker.js is part of the Email 5 client-side enforcement layer, alongside:

- ImageBlocker.js
- DownloadBlocker.js
- SecureLink.js

---

## Version

Current release: `v1.0`

---

## Contributing

Contributions are welcome.

To contribute:

1. Fork the repository.
2. Create a new branch.
3. Submit a pull request with a clear description of the change.

---

## License

This project is licensed under the **MIT License**.

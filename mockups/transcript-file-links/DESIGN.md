# Transcript file links
- Revision: 1. Status: approved. User: “approved. implement”.
- Click a transcript file link to open Files and select the text file. Line targets scroll to and highlight the requested line; repeated links navigate again.
- Existing Files layout, comments and drafts remain unchanged in production; this focused mockup omits review controls and backend behavior.
- Links without line targets open the file without a highlighted line. Missing files and unsupported PDFs/images show errors without launching an OS app.
- Server resolves paths against the originating session project and enforces containment; no client filesystem access or default-app fallback.
- HTTP/HTTPS links retain browser behavior. Initial scope is UTF-8 text only.
- Narrow preview stacks transcript above Files to permit reviewing both; production retains existing responsive shell behavior.
- Fake source and local state only. Agentation uses local annotations. No browser automation or screenshots performed.

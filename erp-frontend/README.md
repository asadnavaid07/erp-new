# ARG ERP Frontend Handoff

CRM now has operational backend saving in this project. Run the Python backend
as well as Vite; see `docs/CRM_IMPLEMENTATION.md` for commands and
`docs/CRM_COMPARISON.md` for the selection and merge decisions. The preview
description below still applies to other sample-data modules.


An isolated React frontend preview for ARG ERP. It uses illustrative, browser-local data and does not connect to or write to the real ERPNext backend.

## Start the preview

On Windows, double-click `RUN-ERP-ARG.bat`. The first run installs the project dependencies, then starts the preview and opens it in your browser. To run manually from this folder:

```powershell
npm ci
npm run dev -- --open
```

Every fresh page load opens the light-theme login screen. Use these preview credentials:

- Email: `ahmed@gmail.com`
- Password: `ahmed123`

After sign-in, the sidebar starts collapsed; click the menu button to expand it. Logging out returns to the login screen. The sign-in is a frontend demo only and does not authenticate against a live account.

## Preview capabilities

The handoff includes themed ERP dashboards, navigation, local sample records, search and list filters, detail views, mock report controls, CSV export, account preferences, notifications, and sample workflow interactions. A dedicated **ARG Projects** section provides a portfolio dashboard, project register, and summary report; add ARG project records from its Project register. See `docs/IMPLEMENTATION_STATUS.md` and `docs/SCREEN_INVENTORY.md` for details and coverage notes.

For future backend integration context, see `docs/BACKEND_INTEGRATION.md`.

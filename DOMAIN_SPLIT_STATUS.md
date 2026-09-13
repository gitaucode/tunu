# TUNU domain split

Marketing: https://jointunu.com
App: https://app.jointunu.com

Current migration status:
- Both custom domains are attached to the existing Worker.
- Better Auth is configured to use the app domain.
- Google OAuth works on the app domain.
- Marketing auth CTAs and app auth "Back to home" links should use explicit cross-domain URLs.
- Dedicated `tunu-marketing` and `tunu-app` Worker configs are prepared for the final physical split after cross-domain navigation is verified.

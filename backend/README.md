# Lune Backend (Placeholder)

Lightweight backend planned for:

- Encrypted Spotify OAuth session & refresh token storage
- Cross-device sync for saved French words (`My words`)
- User preferences and cached lyrics/translations

The frontend in [`../web/`](../web/) is layered so swapping browser storage and direct OAuth to backend endpoints will only touch `web/src/api/` and `web/src/repositories/`.

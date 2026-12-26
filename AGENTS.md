# Project architecture

- Temporary demo mode uses `src/lib/demo.ts` for in-memory accounts and sample data; active UI must not import the generated Supabase client or call its endpoints, because live services are paused at the owner's request.
- Demo changes are intentionally session-only, with explicit notices for simulated checkout and paused email/AI services; do not treat this as production authentication or payment handling.

# Discipline Secrets · Midnight

The user-supplied Midnight design specification is implemented in `src/midnight.css`, loaded after the existing responsive stylesheet in `src/main.tsx`.

- Reference tokens cover surfaces, brand, finance colors, typography, spacing, radii and motion.
- The semantic Tailwind color tokens map to Midnight for all existing pages and states.
- Cards use a restrained navy gradient, 19px corners and subtle shadows. Controls use 10–11px corners and visible keyboard focus.
- Desktop uses a 238px sidebar, 81px minimum header and 36px main gutters; mobile retains its drawer and compact tables.
- Dashboard broker metrics use four columns on desktop. KPI numbers use 29px maximum with responsive sizing.
- Forms use 48px fields, with compact table-editing controls. Buy and sell use darker surfaces for white-text contrast.
- Existing tab, routing, account, membership, journal, sample-data and order logic is unchanged.
- Financial charts use the semantic palette; third-party TradingView iframe internals remain provider-controlled.
- Motion respects reduced-motion preferences. Existing Mind Reset timings remain unchanged.

This applies the shared visual system to existing functional screens. Reference images are design guidance, not replacement screenshots or new financial data.

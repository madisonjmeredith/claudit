# Laravel, for the accessibility audit

What only this audit needs. The shared Laravel file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Reading the probe

Livewire and Alpine handlers land in `byVia` as `attribute`, and Inertia with React as `react`. Vue handlers are
invisible to the probe; say so in the notes rather than clearing 2.1.1.

## Probe settings

There's rarely third-party markup, so `IGNORE` and `POPUPS` usually need nothing.

## Keyboard pass

- Every dropdown and modal, whether Headless UI, Alpine, or hand-rolled: focus moves in, Escape closes, focus returns.
- Form submission with errors: does focus move to the first error or a summary, and are the errors announced.
- Inertia page visits: after a client-side navigation, where does focus land, and does anything announce the new page. Focus left on the clicked link with nothing announced is a finding.

## Static review

- Pathspec: `resources/js resources/views resources/css lang`, plus `app/View` for Blade components and `app/Livewire` for Livewire. Add `routes` for the page inventory.
- Platform notes for the subagent: how validation errors render (Inertia's `errors` prop, Blade's `@error`); flash messages and toasts, and whether they're live regions; UI gated on authorization (`@can`, role checks); empty states; modals the live pass never opened.

'use client';
// #132 public service S7 — TikTok's required post settings (spec D7; EARS
// SVC-20..SVC-22; TikTok Content Sharing Guidelines, 2026-11-30):
//   - privacy: a dropdown with NO default, built only from the options
//     TikTok returned for this creator (before the audit: "Only me" only,
//     with a plain explanation); Branded content disables "Only me";
//   - Allow comment / Duet / Stitch: unchecked, greyed out when TikTok says
//     the creator turned them off;
//   - commercial content: off by default; when on, "Your brand" / "Branded
//     content" with TikTok's label sentence;
//   - an AI-generated label, off by default.
// Controlled: the parent keeps `value` and passes `state` from composeState().
import { PRIVACY_LABELS, TEXT } from '@/lib/svc/svc-compose.mjs';

function Check({ id, checked, disabled, onChange, label, help, disabledNote }) {
  return (
    <label htmlFor={id} className={`flex items-start gap-2 py-1 ${disabled ? 'opacity-50' : ''}`}>
      <input id={id} type="checkbox" className="mt-1" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="t-13 text-ink">
        {label}
        {help ? <span className="block t-12 text-faint">{help}</span> : null}
        {disabled && disabledNote ? <span className="block t-12 text-faint">{disabledNote}</span> : null}
      </span>
    </label>
  );
}

export default function TikTokOptions({ value, onChange, info, state, audited }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const offInApp = 'Turned off in your TikTok app settings.';
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label htmlFor="tt-privacy" className="block t-13 font-semibold text-ink mb-1">Who can see this video</label>
        <select
          id="tt-privacy"
          className="input h-10 w-full max-w-sm"
          value={value.privacyLevel}
          onChange={(e) => set({ privacyLevel: e.target.value })}
          required
        >
          <option value="" disabled>Choose…</option>
          {info.privacyOptions.map((p) => (
            <option key={p} value={p} disabled={Boolean(state.privacyDisabled[p])} title={state.privacyDisabled[p] || undefined}>
              {PRIVACY_LABELS[p] || p}{state.privacyDisabled[p] ? ' (not available with Branded content)' : ''}
            </option>
          ))}
        </select>
        {state.privacyDisabled.SELF_ONLY ? <p className="t-12 text-faint mt-1">{state.privacyDisabled.SELF_ONLY}</p> : null}
        {!audited ? <p className="t-12 text-faint mt-1 leading-relaxed">{TEXT.unaudited}</p> : null}
      </div>

      <fieldset>
        <legend className="t-13 font-semibold text-ink mb-1">Let viewers</legend>
        <Check id="tt-comment" checked={value.allowComment && !info.commentDisabled} disabled={info.commentDisabled} onChange={(v) => set({ allowComment: v })} label="Allow comment" disabledNote={offInApp} />
        <Check id="tt-duet" checked={value.allowDuet && !info.duetDisabled} disabled={info.duetDisabled} onChange={(v) => set({ allowDuet: v })} label="Allow Duet" disabledNote={offInApp} />
        <Check id="tt-stitch" checked={value.allowStitch && !info.stitchDisabled} disabled={info.stitchDisabled} onChange={(v) => set({ allowStitch: v })} label="Allow Stitch" disabledNote={offInApp} />
      </fieldset>

      <fieldset>
        <legend className="sr-only">Commercial content</legend>
        <label htmlFor="tt-commercial" className="flex items-start gap-2">
          <input
            id="tt-commercial"
            type="checkbox"
            role="switch"
            aria-checked={value.commercial}
            className="mt-1"
            checked={value.commercial}
            onChange={(e) => set(e.target.checked ? { commercial: true } : { commercial: false, yourBrand: false, brandedContent: false })}
          />
          <span className="t-13 text-ink font-semibold">
            {TEXT.commercialToggle}
            <span className="block t-12 text-faint font-normal">{TEXT.commercialHelp}</span>
          </span>
        </label>
        {value.commercial ? (
          <div className="ml-6 mt-2">
            <Check id="tt-yourbrand" checked={value.yourBrand} onChange={(v) => set({ yourBrand: v })} label={TEXT.yourBrand} help={TEXT.yourBrandHelp} />
            <Check id="tt-branded" checked={value.brandedContent} onChange={(v) => set({ brandedContent: v })} label={TEXT.brandedContent} help={TEXT.brandedContentHelp} />
            {state.label ? <p className="t-12 text-ink mt-1" role="status">{state.label}</p> : <p className="t-12 text-faint mt-1">{TEXT.noneSelected}</p>}
          </div>
        ) : null}
      </fieldset>

      <Check id="tt-aigc" checked={value.isAigc} onChange={(v) => set({ isAigc: v })} label={TEXT.aigc} help={TEXT.aigcHelp} />
    </div>
  );
}

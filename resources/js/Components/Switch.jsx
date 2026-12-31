/** A large on/off switch with its words beside it. */
export default function Switch({ label, checked, onChange, disabled, ...props }) {
    return <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 font-semibold">
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} {...props} />
        <span aria-hidden="true" className="relative h-7.5 w-13 shrink-0 rounded-full bg-edge transition-colors after:absolute after:top-1 after:left-1 after:size-5.5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-5.5 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand peer-disabled:opacity-50" />
    </label>;
}

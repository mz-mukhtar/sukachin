/** A large on/off switch with its words beside it. */
export default function Switch({ label, checked, onChange, disabled, ...props }) {
    return <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 text-lg font-bold">
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} {...props} />
        <span aria-hidden="true" className="relative h-8 w-14 shrink-0 rounded-full bg-stone-400 after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-6 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-700 peer-disabled:opacity-50" />
    </label>;
}

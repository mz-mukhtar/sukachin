import { useState } from 'react';
import { inputClass } from './ui';
import { useTranslation } from '../hooks/useTranslation';

/** A password box with a button to see what was typed. */
export default function PasswordField({ name, label, value, onChange, error, ...props }) {
    const { t } = useTranslation();
    const [shown, setShown] = useState(false);

    return <div><label htmlFor={name} className="mb-1.5 block text-[0.9375rem] font-semibold">{t(label)}</label>
        <div className="relative">
            <input id={name} name={name} type={shown ? 'text' : 'password'} value={value} onChange={event => onChange(event.target.value)} aria-invalid={!!error} className={inputClass + ' pr-20'} {...props} />
            <button type="button" aria-pressed={shown} className="absolute inset-y-0.5 right-0.5 min-w-16 rounded-control px-3 text-[0.9375rem] font-semibold text-brand hover:bg-soft" onClick={() => setShown(!shown)}>{t(shown ? 'authui.hide' : 'authui.show')}</button>
        </div>
        {error && <p role="alert" className="mt-1.5 text-sm font-medium text-berbere">{t(error.startsWith('authui.') ? error : 'authui.invalid_input')}</p>}
    </div>;
}

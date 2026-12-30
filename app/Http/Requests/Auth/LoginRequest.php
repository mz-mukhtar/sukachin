<?php

namespace App\Http\Requests\Auth;

/** The one box takes a phone number or an email address. It keeps the field name `email`. */
class LoginRequest extends RecoveryRequest
{
    protected $redirectRoute = 'login';

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['email' => ['required', 'string', 'max:254'], 'password' => ['required', 'string', 'max:512'], 'own_phone' => ['sometimes', 'boolean']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['email.*' => 'authui.invalid_credentials', 'password.*' => 'authui.invalid_credentials'];
    }
}

<?php

namespace App\Http\Requests;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Services\ShopAdministration;
use App\Services\ShopBilling;
use App\Support\AccessSwitches;
use App\Support\Capabilities;
use App\Support\Cities;
use App\Support\MapLocation;
use App\Support\OpeningHours;
use App\Support\TenantContext;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AdministrationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        foreach (['email', 'owner_email'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => strtolower(trim($this->input($field)))]);
            }
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $name = ['required', 'string', 'max:150'];
        $email = ['required', 'email:filter', 'max:254'];
        $plan = ['required', 'integer', Rule::in($this->routeIs('platform.shops.store', 'platform.shops.plan', 'platform.shops.pay') ? SubscriptionPlan::offered()->modelKeys() : [])];
        $password = ['current_password' => ['required', 'string', 'current_password:web']];
        $ends = ['nullable', 'date', 'after:now'];
        $rules = match ($this->route()->getName()) {
            'platform.shops.store' => ['operation_key' => ['required', 'uuid'], 'name' => $name, 'address' => ['nullable', 'string', 'max:500'], 'slug' => ['nullable', 'string', 'max:100', 'regex:/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/'], 'owner_name' => $name, 'owner_email' => $email, 'plan_id' => $plan, 'ends_at' => $ends, 'free_month' => ['sometimes', 'boolean'], 'phone' => ['required_if_accepted:free_month', 'nullable', 'string', 'max:40'], ...$password],
            'platform.requests.open' => ['operation_key' => ['required', 'uuid'], 'owner_email' => $email, ...$password],
            'platform.shops.pay' => ['operation_key' => ['required', 'uuid'], 'plan_id' => $plan, 'months' => ['required', Rule::in(array_keys(ShopBilling::LENGTHS))], 'amount' => ['required', 'string', 'regex:/\A\d{1,6}(\.\d{1,2})?\z/'],
                'method' => ['required', Rule::in(['cash', 'telebirr', 'bank'])], 'note' => ['nullable', 'string', 'max:200'], 'confirm_first_end' => ['sometimes', 'boolean'], ...$password],
            // The identity box has to be ticked: the address is how this account is recovered.
            'platform.shops.owner-email' => ['owner_id' => ['required', 'integer'], 'email' => $email, 'identity_checked' => ['accepted'], ...$password],
            'platform.shops.plan' => ['plan_id' => $plan, 'ends_at' => $ends, ...$password],
            'platform.shops.status' => ['status' => ['required', Rule::in(['active', 'suspended'])], ...$password],
            'platform.shops.invitation', 'shop.staff.invitation' => ['action' => ['required', Rule::in(['resend', 'cancel'])], ...$password],
            // Adding a person is a name, an email and a job. Changing what an existing person can do asks for the password.
            'shop.staff.store' => ['name' => $name, 'email' => $email, 'role' => ['required', Rule::in(ShopAdministration::STAFF_ROLES)], ...$this->switchRules()],
            'shop.staff.update' => ['email' => ['sometimes', ...$email], 'name' => $name, 'phone' => ['nullable', 'string', 'max:40'], 'role' => ['required', Rule::in(['owner', ...ShopAdministration::STAFF_ROLES])], 'is_active' => ['required', 'boolean'], 'denied' => ['sometimes', 'array', 'list', 'max:60'], 'denied.*' => ['string', Rule::in(array_filter(array_keys(Capabilities::ROLES), fn (string $key): bool => ! str_starts_with($key, 'platform.')))], ...$this->switchRules(), ...$password],
            'shop.settings.update' => ['name' => $name, 'description' => ['nullable', 'string', 'max:2000'], 'email' => ['nullable', 'email:filter', 'max:254'], 'phone' => ['nullable', 'string', 'max:40'], 'address' => ['nullable', 'string', 'max:500'], 'city' => ['sometimes', 'nullable', Rule::in(array_keys(Cities::NAMES))], 'area' => ['sometimes', 'nullable', 'string', 'max:80'], 'map_location' => ['sometimes', 'nullable', 'string', 'max:2000', fn (string $attribute, mixed $value, Closure $fail) => is_string($value) && MapLocation::read($value) === null ? $fail('buy.map_invalid') : null], 'working_hours' => ['nullable', 'array', 'max:7'], 'working_hours.*' => ['nullable', 'string', 'max:100'], 'confirm_public_contact' => ['sometimes', 'boolean'], 'publish_working_hours' => ['sometimes', 'boolean'], 'is_public_in_directory' => ['sometimes', 'boolean'], ...$this->hoursRules(), ...$this->shopTypeAndTaxRules()],
            default => [],
        };
        foreach (['tenant_id', 'is_platform_admin', 'permissions_json', 'tax_mode', 'tax_rate', 'password', 'session_version'] as $key) {
            $rules[$key] ??= ['prohibited'];
        }
        if ($this->routeIs('shop.*')) {
            foreach (['plan_id', 'status', 'assignment_ends_at'] as $key) {
                $rules[$key] = ['prohibited'];
            }
        }

        return $rules;
    }

    /** @return array<string, mixed> */
    private function switchRules(): array
    {
        return ['switches' => ['sometimes', 'array:'.implode(',', array_keys(AccessSwitches::SWITCHES))], 'switches.*' => ['required', Rule::in(['on', 'off', 'partly'])]];
    }

    /** @return array<string, mixed> a day sent as null is a closed day */
    private function hoursRules(): array
    {
        return ['from' => ['sometimes', 'in:page'], 'open_times' => ['sometimes', 'array:'.implode(',', OpeningHours::DAYS)], 'open_times.*' => ['nullable', 'array:from,to'],
            'open_times.*.from' => ['required_with:open_times.*', 'nullable', 'date_format:H:i'], 'open_times.*.to' => ['required_with:open_times.*', 'nullable', 'date_format:H:i']];
    }

    /** @return array<string, mixed> */
    private function shopTypeAndTaxRules(): array
    {
        if (! $this->routeIs('shop.settings.update')) {
            return [];
        }
        $tenant = Tenant::query()->findOrFail(app(TenantContext::class)->requireId());

        return ['category' => ['sometimes', 'nullable', 'string', Rule::in([...ShopAdministration::SHOP_TYPES, $tenant->category])],
            'tax_mode' => ['sometimes', 'required', Rule::in(ShopAdministration::taxModes($tenant))], 'tax_inclusive' => ['sometimes', 'required', 'boolean']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['plan_id.in' => 'adminui.plan_required', 'map_location.*' => 'buy.map_invalid', '*' => 'adminui.invalid_input', 'current_password.*' => 'adminui.password_required'];
    }

    protected function getRedirectUrl(): string
    {
        return $this->routeIs('platform.*')
            ? match (true) {
                $this->route('tenant') !== null => route('platform.shops.show', $this->route('tenant')),
                $this->route('shopRequest') !== null => route('platform.requests.show', $this->route('shopRequest')),
                default => route('platform.shops.create'),
            }
        : match (true) {
            $this->routeIs('shop.settings.*') => route($this->input('from') === 'page' ? 'shop.page' : 'shop.settings'),
            $this->routeIs('shop.staff.store') => route('shop.staff.create'),
            $this->routeIs('shop.staff.update', 'shop.staff.invitation') && $this->route('staff') !== null => route('shop.staff.show', $this->route('staff')),
            default => route('shop.staff.index'),
        };
    }
}

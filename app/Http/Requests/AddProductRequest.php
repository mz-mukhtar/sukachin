<?php

namespace App\Http\Requests;

use App\Services\ProductMedia;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;

/** The one-screen "Add a product": only the name, the price and the photo must be given. */
class AddProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('catalog.manage');
    }

    protected function prepareForValidation(): void
    {
        foreach (['sku', 'barcode'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => strtoupper(trim($this->input($field)))]);
            }
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $product = CatalogRequest::rulesFor('product');

        return Arr::only($product, ['tenant_id', 'id', 'archived_at', 'name', 'selling_price', 'barcode', 'category_id', 'category_key', 'category_name', 'description', 'warn_below', 'is_published_publicly',
            'specifications', 'specifications.*', 'specifications.*.key', 'specifications.*.value']) + [
                'operation_key' => ['required', 'uuid'],
                // Without the image tool no photo could be saved, so none is asked for and the screen says why.
                'image' => [app(ProductMedia::class)->available() ? 'required' : 'prohibited', 'file', 'max:2048'],
                'sku' => ['nullable', 'string', 'regex:/\A[A-Za-z0-9._-]{1,64}\z/'],
                'unit' => ['nullable', 'in:pcs,kg'],
                'quantity' => ['nullable', 'string', 'max:20'],
                'unit_cost' => ['nullable', 'string', 'max:22'],
            ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.*' => 'catalogui.name_help', 'selling_price.*' => 'catalogui.price_help', 'image.required' => 'catalogui.photo_needed', 'image.*' => 'catalogui.image_invalid',
            'sku.*' => 'catalogui.code_help', 'barcode.*' => 'catalogui.code_help', 'warn_below.*' => 'catalogui.warn_below_help',
            'specifications.*.key.*' => 'catalogui.spec_key_help', 'specifications.*.value.*' => 'catalogui.spec_value_help',
        ];
    }
}

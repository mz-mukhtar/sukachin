<?php

namespace App\Http\Controllers;

use App\Services\PublicDirectoryQuery;
use App\Support\Cities;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

class HomeController extends Controller
{
    /**
     * Public live-inventory showcase — no cart, no delivery.
     */
    public function index(Request $request, PublicDirectoryQuery $directory): Response
    {
        $request->validate(['q' => ['nullable', 'string', 'max:100'], 'category' => ['nullable', 'string', 'max:100'], 'section' => ['nullable', 'string', 'max:260'], 'city' => ['nullable', 'string', 'max:40'], 'area' => ['nullable', 'string', 'max:80'], 'page' => ['nullable', 'integer', 'between:1,10000']]);
        // A filter that makes no sense is left out, so an old or mistyped address still shows the shops.
        $price = fn (string $value): string => preg_match('/\A[0-9]{1,8}(\.[0-9]{1,2})?\z/', $value) ? $value : '';
        $sort = (string) $request->string('sort');
        $city = (string) $request->string('city');
        $filters = [
            'q' => trim($request->string('q')), 'category' => trim($request->string('category')), 'section' => trim($request->string('section')), 'city' => isset(Cities::NAMES[$city]) ? $city : '', 'area' => trim($request->string('area')),
            'min' => $price(trim($request->string('min'))), 'max' => $price(trim($request->string('max'))),
            'stock' => $request->boolean('stock') ? '1' : '', 'sort' => in_array($sort, ['price_asc', 'price_desc'], true) ? $sort : '',
        ];

        return Inertia::render('Welcome', $directory->home($filters));
    }

    public function profile(Request $request, PublicDirectoryQuery $directory, int $shop, ?int $item = null): Response|HttpResponse
    {
        $request->validate(['q' => ['nullable', 'string', 'max:100'], 'page' => ['nullable', 'integer', 'between:1,10000']]);
        $data = $directory->profile($shop, $item, trim($request->string('q')));
        if ($data === null) {
            return Inertia::render('Directory/Unavailable')->toResponse($request)->setStatusCode(404);
        }

        if ($item === null) {
            return Inertia::render('Directory/Catalog', $data);
        }
        $sharing = $directory->sharing($shop, $data['product']);

        // Telegram and Facebook read the page without running it, so the title, price and photo are written into the HTML.
        return Inertia::render('Directory/Catalog', $data + ['sharing' => $sharing])->withViewData(['preview' => $this->preview($data, $sharing)]);
    }

    /**
     * @param  array{shop: array<string, mixed>, product: array<string, mixed>}  $data
     * @param  array{link: string, pictures: list<string>}  $sharing
     * @return array{title: string, description: string, url: string, amount: string, image: ?string}
     */
    private function preview(array $data, array $sharing): array
    {
        [$whole, $cents] = array_pad(explode('.', (string) $data['product']['price']), 2, '00');
        $price = $data['product']['price'] === null ? null
            : preg_replace('/\B(?=(\d{3})+$)/', ',', $whole).($cents === '00' ? '' : '.'.$cents).' ETB'.($data['product']['unit'] === 'kg' ? ' / kg' : '');
        $picture = $sharing['pictures'][0] ?? null;

        return ['title' => implode(' · ', array_filter([$data['product']['name'], $price])),
            'description' => implode(' · ', array_filter([$data['shop']['name'], $data['shop']['address']])),
            'url' => $sharing['link'], 'amount' => (string) $data['product']['price'],
            // A path on this site is completed with the same origin as the shared link.
            'image' => $picture !== null && str_starts_with($picture, '/') ? Str::before($sharing['link'], '/shops/').$picture : $picture];
    }
}

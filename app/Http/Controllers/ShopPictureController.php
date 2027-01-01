<?php

namespace App\Http\Controllers;

use App\Models\Tenant;
use App\Services\PublicDirectoryQuery;
use App\Services\ShopPicture;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ShopPictureController extends Controller
{
    /** For the shop's own people, whether or not buyers can see the shop. */
    public function show(TenantContext $context): StreamedResponse
    {
        Gate::authorize('shop.view');

        return $this->image(Tenant::query()->findOrFail($context->requireId()), 'private, max-age=31536000, immutable');
    }

    public function publicImage(int $id, PublicDirectoryQuery $directory): StreamedResponse
    {
        abort_unless($directory->showsShop($id), 404);

        return $this->image(Tenant::query()->findOrFail($id), 'public, max-age=86400');
    }

    public function store(Request $request, TenantContext $context, ShopPicture $pictures): RedirectResponse
    {
        $tenant = Tenant::query()->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);
        $request->validate(['image' => ['required', 'file', 'max:2048']], ['image.*' => 'catalogui.image_invalid']);
        $pictures->replace($request->user(), $tenant, $request->file('image'));

        return redirect()->route('shop.page')->with('status', 'adminui.saved');
    }

    public function destroy(Request $request, TenantContext $context, ShopPicture $pictures): RedirectResponse
    {
        $tenant = Tenant::query()->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);
        $pictures->remove($request->user(), $tenant);

        return redirect()->route('shop.page')->with('status', 'adminui.saved');
    }

    private function image(Tenant $tenant, string $cache): StreamedResponse
    {
        abort_unless(ShopPicture::owned($tenant->logo, (int) $tenant->id) && Storage::disk('local')->exists($tenant->logo), 404);

        return Storage::disk('local')->response($tenant->logo, 'shop.jpg', ['Content-Type' => 'image/jpeg', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => $cache, 'Content-Security-Policy' => "default-src 'none'"], 'inline');
    }
}
